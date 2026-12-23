/* ORPHIC scene — CHLADNI RESONANCE · strings and powder
 * A dark metal plate, a third of a million grains, and the song playing it.
 *
 * A real Chladni plate throws sand off wherever it moves, until the grains lie
 * where it is still. Loud scatters, quiet perfects. The whole scene is that:
 *
 *   HARMONY draws the figure. Each pitch class owns one mode of the plate, and a
 *     chord is those modes interfering. When a chord comes back, so does its shape.
 *   EVERY SOUND HAS A PLACE, the same one always: bass at the heart, voice and guitars in
 *     the middle rings, hats at the rim. So you can watch any one thing you hear.
 *   LINES ARE STRINGS. A sound in its ring sets the lines there rippling, wide and slow
 *     for bass, fine and quick for treble, and they ring out as it dies away.
 *   POWDER IS THE VOICE. Faraday (1831): heavy sand gathers where a plate is still, but
 *     fine powder heaps where it moves most, and the heaps breathe with the sound. So
 *     the sand holds the harmony, and the powder rises and falls with whoever sings.
 *   A BEAT lifts all the powder at once, one soft heave, and everything else gives way.
 *   A KICK is a wave of leaping sand from the centre; a SNARE makes the lines ring;
 *     hats and air catch the light on single grains.
 *   HOLDING BACK: the camera sinks in, the sand draws into razor lines, light drains.
 *   THE DROP throws all of it up, where it hangs, and rains into a new kind of figure.
 *   A FULL PASSAGE lifts the camera until the whole figure shows, with finer detail.
 *   MEMORY: sand stains the plate where it rests. A figure that returns lights up its
 *     own stain, so by the end the plate carries the song.
 *
 * World: the plate is z = 0, sand is above it, x and y in plate units.
 */
(function () {
  'use strict';
  const M = window.ORPHIC;
  const DIM = 600;                   // DIM² grains
  const HALF_X = 1.75, HALF_Y = 1.75;  // the sanded part of the plate
  // one (n, m) per pitch class, C to B: higher notes, busier figures
  const MODES = [[1, 3], [2, 3], [1, 4], [2, 4], [3, 4], [1, 5], [2, 5], [3, 5], [1, 6], [2, 6], [4, 5], [3, 6]];
  const WAVES = 4, WAVE_SPEED = 3.2; // plate units a second

  // the eight bands as eight rings, heart to rim
  const GLSL_RINGS = `
  const float POWDER = 0.34; // the share of grains that are fine powder
  uniform float uLive[8];
  float ring(float r) {
    float x = clamp(r * 5.4 - 0.35, 0.0, 6.999);
    int b = int(x);
    return mix(uLive[b], uLive[b + 1], smoothstep(0.0, 1.0, fract(x)));
  }
  // a ring that sounds swells outward; a beat leans the whole plate gently at the viewer
  uniform float uLean, uBeat;
  vec2 swellOut(vec2 p) {
    float r = length(p);
    return p * (1.0 + uLean * exp(-r * r * 0.8) + 0.13 * ring(r) * smoothstep(0.0, 0.15, r));
  }
  vec2 swellIn(vec2 q) {
    vec2 p = q;
    for (int i = 0; i < 5; i++) {
      float r = length(p);
      p = q / (1.0 + uLean * exp(-r * r * 0.8) + 0.13 * ring(r) * smoothstep(0.0, 0.15, r));
    }
    return p;
  }`;

  const GLSL_PLATE = `
  const vec2 HALF = vec2(${HALF_X.toFixed(2)}, ${HALF_Y.toFixed(2)});
  uniform sampler2D uField;  // r: how far the plate swings here, gba: the colour of the notes here
  vec2 toField(vec2 p) { return p / HALF * 0.5 + 0.5; }
  float swing(vec2 p) { return texture(uField, toField(p)).r; }
  vec2 slope(vec2 p) {
    const vec2 e = vec2(0.006, 0.0);
    return vec2(swing(p + e.xy) - swing(p - e.xy), swing(p + e.yx) - swing(p - e.yx)) / (2.0 * e.x);
  }`;

  const GLSL_MODES = `
  uniform float uSign; // +1 or -1, the two families of figure
  const vec2 HALF = vec2(${HALF_X.toFixed(2)}, ${HALF_Y.toFixed(2)});
  const vec2 NM[12] = vec2[12](${MODES.map(([n, m]) => `vec2(${n}.0, ${m}.0)`).join(', ')});
  float mode(vec2 p, vec2 nm, float s) {
    vec2 a = cos(3.14159 * nm.x * p), b = cos(3.14159 * nm.y * p);
    return a.x * b.y + s * b.x * a.y;
  }
  // neighbours on the circle of fifths sound alike, so they look alike: jewel tones, never raw green
  vec3 noteColour(int k) {
    return pal(fract(float((k * 7) % 12) / 12.0 + 0.04), vec3(0.62, 0.48, 0.62), vec3(0.38, 0.32, 0.38), vec3(1.0), vec3(0.08, 0.48, 0.62));
  }`;

  const FIELD_FRAG = M.FRAG_HEADER + M.GLSL_COLOR + GLSL_MODES + `
  uniform float uAmp[12], uFine;
  void main() {
    vec2 p = (vUV - 0.5) * 2.0 * HALF * 0.60;
    float w = 0.0, power = 1e-4, total = 1e-4;
    vec3 tint = vec3(0.0);
    for (int k = 0; k < 12; k++) {
      if (uAmp[k] < 0.004) continue;
      float here = mode(p, NM[k], uSign);
      w += uAmp[k] * (here + uFine * mode(p, NM[k] * 2.0, uSign));
      power += uAmp[k] * uAmp[k];
      float much = uAmp[k] * (0.15 + here * here);
      tint += much * noteColour(k); total += much;
    }
    w /= sqrt(power);
    fragColor = vec4(w, tint / total);
  }`;

  const NOTES_FRAG = M.FRAG_HEADER + M.GLSL_COLOR + GLSL_MODES + `
  uniform float uNote[12], uString[8], uPhase[8];
  uniform vec3 uFlex; // bass, middle and treble, right now
  const float REACH[8] = float[8](0.34, 0.32, 0.28, 0.24, 0.19, 0.14, 0.10, 0.08);
  const float FOLDS[8] = float[8](4.0, 4.0, 8.0, 8.0, 12.0, 16.0, 20.0, 28.0);
  void main() {
    vec2 q = (vUV - 0.5) * 2.0 * HALF, p = q * 0.60;
    vec3 col = vec3(0.0);
    // how far the sound of this instant bends the figure: broad leaning..
    float bend = uFlex.x * mode(p, vec2(1.0, 2.0), uSign) + uFlex.y * mode(p, vec2(2.0, 5.0), uSign);
    // ..and every line a string, rippling in its own ring
    float r = length(q), th = atan(q.y, q.x), x = r * 5.4 - 0.35;
    for (int b = 0; b < 8; b++) {
      float at = x - float(b), folds = FOLDS[b] - (uSign < 0.0 ? 2.0 : 0.0); // keeps the figure's symmetry
      bend += exp(-at * at * 0.8) * uString[b] * REACH[b] * cos(folds * th) * cos(uPhase[b]);
    }
    bend *= smoothstep(0.02, 0.25, r) * 0.8 + 0.2;
    for (int k = 0; k < 12; k++) {
      if (uNote[k] < 0.01) continue;
      float w = mode(p, NM[k], uSign);
      vec3 c = noteColour(k);
      col += uNote[k] * w * w * w * w * 0.10 * c * c;
    }
    // (every mode peaks at the heart, but that place is the bass's)
    fragColor = vec4(col * smoothstep(0.12, 0.42, length(p)), bend);
  }`;

  const INIT_FRAG = M.FRAG_HEADER + M.GLSL_NOISE + `
  uniform float uSeed;
  void main() {
    vec2 h = hash22(gl_FragCoord.xy + uSeed);
    fragColor = vec4((h * 2.0 - 1.0) * vec2(${HALF_X.toFixed(2)}, ${HALF_Y.toFixed(2)}), 0.0, 0.0);
  }`;

  // a grain: x, y, height, speed upwards
  const SAND_FRAG = M.FRAG_HEADER + M.GLSL_NOISE + GLSL_PLATE + GLSL_RINGS + `
  uniform sampler2D uSand;
  uniform float uDt, uSeed, uSettle, uShake, uGravity, uJolt, uScatter, uThrow;
  uniform vec4 uWaves[${WAVES}]; // front last frame, front now, strength
  void main() {
    vec4 s = texelFetch(uSand, ivec2(gl_FragCoord.xy), 0);
    vec2 h = hash22(gl_FragCoord.xy + uSeed), h2 = hash22(gl_FragCoord.yx * 1.7 + uSeed + 31.0);
    float own = hash12(gl_FragCoord.xy * 0.37 + 5.0); // this grain's weight, for good
    vec2 p = s.xy;
    float w = swing(p);
    vec2 random = (h - 0.5) * 2.0;

    if (s.z <= 0.0) {
      // off the moving metal, towards the nearest still line
      vec2 g = slope(p);
      vec2 go = own < POWDER ? g * sign(w) * uSettle * 0.055 * (1.0 - smoothstep(0.35, 1.0, abs(w)))
                             : -g * w / (dot(g, g) + 0.35) * uSettle * (0.5 + own);
      float fast = length(go);
      p += go * min(1.0, 1.1 / max(fast, 1e-4)) * uDt;
      p += random * (own < POWDER ? 0.060 : uShake * (0.12 + abs(w))) * sqrt(uDt);
    } else {
      p += random * 0.05 * uDt * s.w;
    }

    // hits
    float up = 0.0, r = length(p) + (own - 0.5) * 0.10;
    for (int i = 0; i < ${WAVES}; i++)
      if (r >= uWaves[i].x && r < uWaves[i].y) up += uWaves[i].z * (0.35 + 0.75 * abs(w) + 0.5 * h2.x);
    float live = ring(length(p));
    if (s.z <= 0.0 && own > POWDER && h.x < live * live * 2.0 * uDt) up += (0.2 + 0.4 * live) * (0.4 + h2.y); // dancing
    up += uJolt * h2.x * h2.x;
    up += uThrow * (0.25 + 1.1 * h2.x * h2.x + 0.4 * abs(w));
    if (up > 0.0) {
      s.w = max(s.w, 0.0) + up * (0.7 + 0.6 * own);
      s.z = max(s.z, 1e-3);
      p += normalize(p + random * 0.2 + 1e-4) * uThrow * 0.03;
    }
    p += random * uScatter * h2.y;

    if (s.z > 0.0) {
      s.w -= uGravity * uDt;
      s.z += s.w * uDt;
      if (s.z <= 0.0) { s.w = -s.w * 0.22; s.z = s.w > 0.28 ? 1e-3 : 0.0; if (s.z <= 0.0) s.w = 0.0; }
    }

    // a thin steady fall of new grains keeps every line fed
    if (h2.y < 0.035 * uDt || any(greaterThan(abs(p), HALF))) {
      p = (hash22(gl_FragCoord.xy * 1.31 + uSeed * 2.0) * 2.0 - 1.0) * HALF;
      s.z = 0.10 + 0.2 * h.x; s.w = 0.0;
    }
    fragColor = vec4(p, s.z, s.w);
  }`;

  const MEMORY_FRAG = M.FRAG_HEADER + GLSL_PLATE + `
  uniform sampler2D uMemory;
  uniform float uFade, uStain;
  void main() {
    vec4 f = texture(uField, vUV);
    float line = exp(-f.r * f.r * 90.0);
    vec4 was = texture(uMemory, vUV) * uFade;
    fragColor = min(was + vec4(f.gba, 1.0) * line * uStain * (1.0 - was.a), vec4(1.0));
  }`;

  const GLSL_CAMERA = `
  uniform vec3 uEye, uRight, uUp, uAhead;
  uniform float uZoom, uAspect;`;

  const PLATE_FRAG = M.FRAG_HEADER + M.GLSL_LIB + GLSL_PLATE + GLSL_RINGS + GLSL_CAMERA + M.GLSL_PLATE_FLOOR + `
  uniform sampler2D uMemory, uNotes;
  uniform vec4 uWaves[${WAVES}];
  uniform float uLow, uBreath, uTight, uLift, uGlow, uGlowR, uSnare, uLight;
  void main() {
    vec2 s = (vUV * 2.0 - 1.0) * vec2(uAspect, 1.0) / uZoom;
    vec3 ray = normalize(uAhead + uRight * s.x + uUp * s.y);
    vec3 col = vec3(0.0);
    if (ray.z < -0.02) {
      vec2 p = swellIn(uEye.xy - ray.xy * uEye.z / ray.z);
      float live = ring(length(p));
      vec4 f = texture(uField, toField(clamp(p, -HALF, HALF)));
      vec4 now = texture(uNotes, toField(clamp(p, -HALF, HALF)));
      float w = f.r + now.a, pool = 1.0 - smoothstep(0.55, 1.72, length(p));
      vec3 mem = texture(uMemory, toField(clamp(p, -HALF, HALF))).rgb;

      // the metal really bends: a low light rakes across its swells
      vec2 grad = slope(p), g = grad * uBreath;
      vec3 n = normalize(vec3(-g, 1.0));
      vec3 to = normalize(uEye - vec3(p, 0.0));
      vec3 light = normalize(vec3(uLight * 1.4, 1.3, 0.55));
      float sheen = pow(max(dot(n, normalize(light + to)), 0.0), 9.0);
      float brush = 0.8 + 0.4 * vnoise(vec2(p.x * 9.0, p.y * 420.0));

      vec3 metal = mix(vec3(0.016, 0.019, 0.030), vec3(0.018, 0.020, 0.027), uTight) * brush;
      // swells glow from beneath in the colour of the notes that raise them
      float swell = smoothstep(0.15, 1.6, abs(w));
      float side = 0.5 + 0.5 * sign(w) * clamp(uBreath * 9.0, -1.0, 1.0);
      vec3 tone = mix(mix(f.gba, vec3(1.0, 0.46, 0.24), 0.7), f.gba, side);
      vec3 under = tone * tone * swell * mix(0.45, 1.0, side) * (0.03 + 0.18 * live * live * (1.0 - 0.6 * uBeat) + 0.42 * uBeat) * (0.6 + 0.8 * uLift) * (1.0 - 0.45 * uTight);
      vec3 stain = mem * mem * (0.10 + 0.10 * uLift) * (1.0 - 0.35 * uTight);
      col = metal + under + stain;
      col += floorLight(p, w) * 0.40 * (1.0 - 0.6 * uTight); // mids and highs, from below
      col += now.rgb * 0.45;
      // the sound itself, as a line of light: always this instant, never a memory
      float off = abs(w) / (length(grad) + 0.6);
      vec3 beam = mix(f.gba, vec3(0.92, 0.95, 1.0), 0.35 + 0.4 * uTight);
      col += beam * (exp(-off * off * 42000.0) * (0.05 + 0.60 * live + 0.5 * uBeat) + exp(-off * 40.0) * 0.16 * live * live);
      col += mix(vec3(0.75, 0.85, 1.0), f.gba, 0.4) * sheen * brush * (0.012 + 0.045 * uLow);
      float r = length(p), front = r - uGlowR;
      for (int i = 0; i < ${WAVES}; i++) { // each kick rides out under the sand it throws
        float at = (r - uWaves[i].y) * 5.5;
        col += (0.25 + f.gba) * f.gba * uWaves[i].z * 0.42 * exp(-at * at) * (0.35 + swell);
      }
      // so does the light of a drop
      col += mix(vec3(1.0, 0.62, 0.28), f.gba, 0.35) * uGlow * (0.22 * exp(-front * front * 14.0) + 0.10 * exp(-r * 1.4));
      col *= pool;
    }
    fragColor = vec4(col, 1.0);
  }`;

  const GRAIN_VERT = `#version 300 es
  precision highp float;
  ${M.GLSL_LIB}
  ${GLSL_PLATE}
  ${GLSL_RINGS}
  ${GLSL_CAMERA}
  ${M.GLSL_PLATE_FLOOR}
  uniform sampler2D uSand, uMemory, uNotes;
  uniform int uDim;
  uniform float uPx, uTime, uBreath, uTight, uLift, uSnare, uAir, uFocus, uBlur, uMirror, uShine, uGlow;
  out vec3 vCol;
  void main() {
    ivec2 at = ivec2(gl_VertexID % uDim, gl_VertexID / uDim);
    vec4 s = texelFetch(uSand, at, 0);
    vec2 h = hash22(vec2(at) * 0.731 + 3.0);
    vec4 f = textureLod(uField, toField(s.xy), 0.0);
    vec3 mem = textureLod(uMemory, toField(s.xy), 0.0).rgb;
    bool powder = hash12((vec2(at) + 0.5) * 0.37 + 5.0) < POWDER; // as in the simulation
    vec4 now = textureLod(uNotes, toField(s.xy), 0.0);
    float live = ring(length(s.xy)), belly = smoothstep(0.10, 1.3, abs(f.r));
    // sand rides its line as the line ripples, so it never lags behind the sound
    vec2 g = slope(s.xy), ride = -now.a * g / (dot(g, g) + 0.8);
    ride *= powder ? 0.0 : min(1.0, 0.17 / max(length(ride), 1e-4));
    // powder is lifted by the sound under it: louder, higher
    float lift = powder ? belly * (live * live * (1.0 - 0.6 * uBeat) * (0.02 + 0.26 * h.x * h.x) + uBeat * (0.05 + 0.40 * h.y * h.y)) : 0.0;
    float z = (s.z + lift + f.r * uBreath * 0.30) * uMirror;
    vec3 rel = vec3(swellOut(s.xy + ride), z) - uEye;
    float d = dot(rel, uAhead);
    gl_Position = vec4(dot(rel, uRight) * uZoom / uAspect, dot(rel, uUp) * uZoom, 0.0, d);

    float size = uPx * (0.75 + 0.7 * h.x) * clamp(1.7 / max(d, 0.2), 0.5, 2.6);
    float blur = abs(d - uFocus) / max(d, 0.25) * uBlur * uPx;
    float wide = min(size + blur, 13.0 * uPx);
    gl_PointSize = max(wide, 1.0);
    float spread = size / max(wide, 1.0);

    // pale sand, taking on the colour of the notes it lies between
    vec3 sand = vec3(1.0, 0.80, 0.54);
    vec3 col = mix(sand, f.gba * f.gba * 1.7, mix(0.60, 0.86, uLift) * (1.0 - 0.6 * uTight));
    col = mix(col, vec3(0.80, 0.90, 1.0), 0.45 * uTight);
    float rest = exp(-f.r * f.r * 26.0);
    float lit = 0.34 + 0.75 * rest;                    // settled grains lie together and shine
    lit *= 0.65 + 1.25 * live * (1.0 - 0.5 * uBeat) + (1.4 * uBeat + 1.2 * uSnare) * rest; // a ring shines while it sounds
    if (powder) { // the colour of the notes it lies on, as bright as they are loud
      col = f.gba * f.gba * 1.8;
      lit = 0.12 + 1.05 * live * live * (1.0 - 0.6 * uBeat) * (0.35 + belly) + 2.8 * uBeat * belly;
    }
                     // the lines ring
    lit += mem.r * 0.3 + mem.g * 0.3 + mem.b * 0.3;    // home again
    lit += powder ? 0.0 : min(s.z * 2.2, 1.6);                        // in the air they catch the light
    // hats and air: a different handful of grains flares each time
    float turn = fract(h.y + uTime * (0.11 + 0.17 * h.x));
    float flare = smoothstep(0.965, 1.0, turn) * uAir;
    col = mix(col, vec3(1.0, 0.97, 0.92), min(flare * 1.2, 0.85));
    lit += flare * 7.0;
    col += vec3(1.0, 0.45, 0.12) * uGlow * min(s.z * 2.0, 1.0) * 0.8;
    col += now.rgb * (powder ? 2.0 : 0.8) / max(lit, 0.4);
    float pool = 1.0 - smoothstep(0.75, 1.74, length(s.xy)); // the plate is round
    col += floorLight(s.xy, f.r + now.a) * (powder ? 0.25 : 0.7) * (1.0 - 0.6 * uTight) / max(lit, 0.5); // the floor lights the sand
    vCol = col * lit * pool * uShine * spread * spread * (uMirror < 0.0 ? 0.22 : 1.0) * smoothstep(0.08, 0.3, d);
  }`;

  const GRAIN_FRAG = `#version 300 es
  precision highp float;
  in vec3 vCol;
  out vec4 fragColor;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    fragColor = vec4(vCol * smoothstep(0.5, 0.18, d), 1.0);
  }`;

  const FADE_FRAG = M.FRAG_HEADER + `
  uniform sampler2D uTrail;
  uniform float uFade;
  void main() { fragColor = vec4(max(texture(uTrail, vUV).rgb * uFade - 0.0005, 0.0), 1.0); }`;

  const SHOW_FRAG = M.FRAG_HEADER + M.GLSL_LIB + `
  uniform sampler2D uPlate, uTrail, uHaze;
  uniform float uExposure, uTime;
  void main() {
    vec3 col = texture(uPlate, vUV).rgb + texture(uTrail, vUV).rgb + texture(uHaze, vUV).rgb * 0.9;
    vec2 q = vUV - 0.5;
    col *= 1.0 - dot(q, q) * 0.9;
    col = aces(col * uExposure);
    col += (hash12(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5) / 160.0; // no banding in the dark
    fragColor = vec4(col, 1.0);
  }`;

  const ease = (dt, t) => 1 - Math.exp(-dt / t);
  const mix = (a, b, x) => a + (b - a) * x;

  M.registerScene({
    name: 'chladni resonance · strings and powder',
    modes: ['music', 'speech'],
    create(glc) {
      const gl = glc.gl;
      const pNotes = glc.program(NOTES_FRAG), pField = glc.program(FIELD_FRAG), pInit = glc.program(INIT_FRAG), pSand = glc.program(SAND_FRAG);
      const pMemory = glc.program(MEMORY_FRAG), pPlate = glc.program(PLATE_FRAG), pFade = glc.program(FADE_FRAG);
      const pGrain = glc.program(GRAIN_FRAG, GRAIN_VERT), pShow = glc.program(SHOW_FRAG);
      const notes = glc.target(512, 512), field = glc.target(768, 768), memory = glc.pingpong(320, 320);
      const sand = glc.pingpong(DIM, DIM, { nearest: true, full: true });
      const bloom = M.makeBloom(glc, { div: 4, passes: 3 });
      const vao = gl.createVertexArray();
      let plate = null, trail = null;

      const hits = M.makeHits({ snare: 0.20, kick: 0.25 }), tension = M.makeTension(), floor = M.makePlateFloor();
      const amp = new Float32Array(12);
      const packed = new Float32Array(WAVES * 4);
      const waves = []; // { r, was, power }
      let sign = 1, signTo = 1, fine = 0, lift = 0.5, low = 0, tight = 0, air = 0, pan = 0, quiet = 0;
      let glow = 0, glowR = 9, hang = 0, breath = 0, yaw = 0.35, near = 0, high = 0.5;
      const live = new Float32Array(8), note = new Float32Array(12), flex = [0, 0, 0];
      const pluck = new Float32Array(8), string = new Float32Array(8), phase = new Float32Array(8);
      const RATE = [0.9, 1.1, 1.4, 1.7, 2.1, 2.6, 3.1, 3.6]; // ripples a second: seen, not blurred
      let lean = 0, leanTo = 0; // the beat, as weight and not as a jolt
      let jolt = 0, scatter = 0, thrown = 0, frameDt = 1 / 60;

      amp[0] = 1; amp[4] = 0.7; amp[7] = 0.6; // a C major chord, until the song says otherwise
      memory.a.clear(); memory.b.clear();
      pInit.use().f('uSeed', Math.random() * 100);
      glc.draw(pInit, sand.read);

      /** The chord sounding now becomes the figure. Drums carry no harmony, so while
       *  only they play the last figure stays: it must never flicker on noise. */
      function hearHarmony(dt, ba) {
        const clear = Math.min(1, Math.max(0, (ba.tone - 0.12) / 0.35)) * (1 - ba.quiet);
        let any = 0;
        for (let k = 0; k < 12; k++) any = Math.max(any, ba.chroma[k]);
        if (any < 0.2) return;
        for (let k = 0; k < 12; k++) {
          const want = Math.pow(Math.max(0, (ba.chroma[k] / any - 0.38) / 0.62), 1.7);
          amp[k] += (want - amp[k]) * ease(dt, want > amp[k] ? 0.30 : 0.70) * clear;
          amp[k] = Math.min(1.2, amp[k] + ba.noteOnset[k] * 0.22 * clear);
        }
      }

      /** What sounds right now, ring by ring and note by note. Quick enough to be plainly
       *  caused by the music, eased enough to flow. */
      function hearNow(dt, ba) {
        const on = 1 - ba.quiet;
        for (let b = 0; b < 8; b++) {
          const x = Math.min(1, Math.max(0, (ba.env[b] - 0.28) / 0.62));
          const want = Math.min(1, x * x * (3 - 2 * x) + 0.25 * hits.band[b]) * on;
          live[b] += (want - live[b]) * ease(dt, want > live[b] ? 0.045 : 0.28);
        }
        for (let b = 0; b < 8; b++) {
          pluck[b] = Math.max(pluck[b] * Math.exp(-dt / 0.45), hits.band[b]);
          const want = Math.min(1, pluck[b] * 0.85 + live[b] * 0.10) * on;
          string[b] += (want - string[b]) * ease(dt, want > string[b] ? 0.05 : 0.15);
          phase[b] += dt * 6.2832 * RATE[b];
        }
        const now = [(live[0] + live[1]) / 2, (live[2] + live[3] + live[4]) / 3, (live[5] + live[6] + live[7]) / 3];
        for (let i = 0; i < 3; i++) {
          const want = (now[i] - 0.2) * [0.42, 0.40, 0][i];
          flex[i] += (want - flex[i]) * ease(dt, want > flex[i] ? 0.10 : 0.40);
        }
        for (let k = 0; k < 12; k++) {
          const want = Math.min(1, 0.22 * ba.chroma[k] * ba.tone * ba.level + 0.85 * hits.note[k]) * on;
          note[k] += (want - note[k]) * ease(dt, want > note[k] ? 0.03 : 0.30);
        }
        leanTo *= Math.exp(-dt / 0.22);
        leanTo = Math.max(leanTo, hits.now.hit);
        lean += (leanTo - lean) * ease(dt, 0.040);
      }

      function hearHits(ba) {
        const beat = hits.now;
        jolt = scatter = thrown = 0;
        const launch = power => { if (waves.length === WAVES) waves.shift(); waves.push({ r: 0, was: 0, power }); };
        if (ba.lowTransient >= 0.4) { launch(1.5 * ba.lowTransient); jolt = 0.4 * ba.lowTransient; }
        else if (beat.nudge) launch(0.5 * beat.nudge + 0.2);
        if (ba.snareTransient) { jolt = Math.max(jolt, 0.75 * ba.snareTransient); scatter = 0.022 * ba.snareTransient; }
        if (tension.drop) {
          thrown = 2.3 * tension.drop; glow = tension.drop; glowR = 0; hang = 1;
          signTo = -signTo; // everything after the drop is a new kind of figure
        }
      }

      function feel(dt, ba) {
        quiet += (ba.quiet - quiet) * ease(dt, 0.4);
        tight += (tension.tight - tight) * ease(dt, tension.tight > tight ? 0.5 : 0.18);
        lift += (ba.lift - lift) * ease(dt, 1.2);
        low += (ba.low * (1 - ba.quiet) - low) * ease(dt, ba.low > low ? 0.04 : 0.22);
        air = Math.max(ba.high * 0.35 * (1 - ba.quiet), hits.band[6], hits.band[7]);
        fine += (0.42 * lift * (0.4 + ba.high) * (1 - tight) - fine) * ease(dt, 1.0);
        let side = 0, sum = 0.01;
        for (let b = 2; b < 8; b++) { side += ba.pan[b] * ba.energy[b]; sum += ba.energy[b]; }
        pan += (Math.max(-1, Math.min(1, 2 * side / sum)) - pan) * ease(dt, 0.6);
        glow *= Math.exp(-dt / 0.9); glowR += dt * 1.5;
        hang *= Math.exp(-dt / 0.55);
        breath = Math.sin(ba.flow[0] * 5.0) * (0.025 + 0.085 * low) * (1 - 0.8 * tight);
        sign += (signTo - sign) * ease(dt, 0.35);
        // the camera only ever glides
        near += (tight - near) * ease(dt, tight > near ? 1.1 : 0.7);
        high += (lift - high) * ease(dt, 2.6);
        yaw += dt * (0.012 + 0.030 * ba.level * (1 - tight));
      }

      function camera(prog) {
        const up = mix(mix(1.30, 1.72, high), 0.58, near), back = mix(mix(0.95, 0.62, high), 0.92, near);
        const eye = [Math.sin(yaw) * back, -Math.cos(yaw) * back, up];
        const len = Math.hypot(eye[0], eye[1], eye[2]);
        const a = eye.map(v => -v / len);                    // looking at the centre
        const flat = Math.hypot(a[0], a[1]) || 1e-4;
        const r = [a[1] / flat, -a[0] / flat, 0];
        const u = [r[1] * a[2] - r[2] * a[1], r[2] * a[0] - r[0] * a[2], r[0] * a[1] - r[1] * a[0]];
        prog.v3('uEye', ...eye).v3('uAhead', ...a).v3('uRight', ...r).v3('uUp', ...u)
            .fv('uLive', live).f('uLean', 0.17 * lean).f('uBeat', lean).f('uZoom', 1.75).f('uAspect', glc.width / glc.height);
        return len;
      }

      return {
        resize(w, h) {
          if (!plate) { plate = glc.target(w, h); trail = glc.pingpong(w, h); }
          else { plate.resize(w, h); trail.resize(w, h); }
          trail.a.clear(); trail.b.clear();
          bloom.resize(w, h);
        },
        update(dt, audio) {
          dt = frameDt = Math.min(dt, 0.05);
          const ba = audio.bands;
          hits.update(dt, ba);
          tension.update(dt, ba, hits.now.hit);
          floor.update(dt, ba, hits, tension.drop);
          hearHarmony(dt, ba);
          hearNow(dt, ba);
          hearHits(ba);
          feel(dt, ba);

          packed.fill(0);
          for (let i = waves.length - 1; i >= 0; i--) {
            const v = waves[i];
            v.was = v.r; v.r += WAVE_SPEED * dt;
            if (v.was > 2.4) { waves.splice(i, 1); continue; }
            packed[i * 4] = v.was; packed[i * 4 + 1] = v.r; packed[i * 4 + 2] = v.power * Math.exp(-v.was * 0.55);
          }
          pField.use().fv('uAmp', amp).f('uSign', sign).f('uFine', fine);
          glc.draw(pField, field);
          pNotes.use().fv('uNote', note).fv('uString', string).fv('uPhase', phase).f('uSign', sign).v3('uFlex', ...flex);
          glc.draw(pNotes, notes);

          const moving = 1 - quiet;
          pSand.use().f4v('uWaves', packed).fv('uLive', live).f('uDt', dt).f('uSeed', Math.random() * 311)
            .f('uSettle', mix(2.6 + 2.6 * ba.level, 4.0, tight) * (0.25 + 0.75 * moving))
            .f('uShake', (0.030 + 0.15 * ba.level * (0.5 + 0.8 * ba.busy)) * (1 - 0.93 * tight) * moving)
            .f('uGravity', mix(5.2, 1.15, hang)).f('uJolt', jolt).f('uScatter', scatter).f('uThrow', thrown)
            .tex('uSand', sand.read.tex, 0).tex('uField', field.tex, 1);
          glc.draw(pSand, sand.write); sand.swap();

          pMemory.use().f('uFade', Math.exp(-dt / 70)).f('uStain', dt / 9 * ba.level * moving)
            .tex('uField', field.tex, 0).tex('uMemory', memory.read.tex, 1);
          glc.draw(pMemory, memory.write); memory.swap();
        },
        render(out, audio, t) {
          if (!plate) return;
          pPlate.use();
          const dist = camera(pPlate);
          floor.uniforms(pPlate);
          pPlate.f('uLow', low).f('uBreath', breath).f('uTight', tight).f('uLift', lift).f('uLight', pan)
            .f('uGlow', glow).f('uGlowR', glowR).f('uSnare', hits.snare).f4v('uWaves', packed)
            .tex('uField', field.tex, 0).tex('uMemory', memory.read.tex, 1).tex('uNotes', notes.tex, 2);
          glc.draw(pPlate, plate);

          pFade.use().f('uFade', Math.exp(-frameDt / 0.022)).tex('uTrail', trail.read.tex, 0);
          glc.draw(pFade, trail.write);

          pGrain.use(); camera(pGrain);
          floor.uniforms(pGrain);
          pGrain.i('uDim', DIM).f('uPx', glc.height / 900 * 1.55).f('uTime', t)
            .f('uBreath', breath).f('uTight', tight).f('uLift', lift).f('uSnare', hits.snare).f('uAir', air)
            .f('uFocus', dist).f('uBlur', mix(1.2, 5.0, near)).f('uGlow', glow)
            .f('uShine', 0.27 * (1 - 0.6 * quiet))
            .tex('uSand', sand.read.tex, 0).tex('uField', field.tex, 1).tex('uMemory', memory.read.tex, 2).tex('uNotes', notes.tex, 3).bind();
          gl.bindFramebuffer(gl.FRAMEBUFFER, trail.write.fbo);
          gl.viewport(0, 0, trail.write.w, trail.write.h);
          gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
          gl.bindVertexArray(vao);
          pGrain.f('uMirror', 1); gl.drawArrays(gl.POINTS, 0, DIM * DIM);
          pGrain.f('uMirror', -1); gl.drawArrays(gl.POINTS, 0, DIM * DIM / 2); // in the lacquer
          gl.disable(gl.BLEND);
          trail.swap();

          const haze = bloom.render(trail.read.tex, glc.width, glc.height, 0.35);
          pShow.use().f('uTime', t)
            .f('uExposure', (0.95 + 0.35 * lift - 0.20 * tight + 0.5 * glow) * (1 - 0.45 * quiet) * (1 + 0.5 * audio.bands.wake))
            .tex('uPlate', plate.tex, 0).tex('uTrail', trail.read.tex, 1).tex('uHaze', haze, 2);
          glc.draw(pShow, out);
        },
        dispose() {
          for (const x of [notes, field, memory, sand, bloom, plate, trail]) if (x) x.dispose();
          gl.deleteVertexArray(vao);
          for (const p of [pNotes, pField, pInit, pSand, pMemory, pPlate, pFade, pGrain, pShow]) p.dispose();
        },
      };
    },
  });
})();
