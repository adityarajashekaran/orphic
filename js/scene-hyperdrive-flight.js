/* ORPHIC scene — HYPERDRIVE II · night flight
 * A flight down a neon tunnel, towards a light you never reach. The song is the ship.
 *
 *   YOU ARE THE SOURCE. What sounds now is right beside you, and races ahead down the
 *     tunnel as light. So near is now, far is a moment ago, and you fly on into the
 *     echo of what you just heard.
 *   EVERY SOUND HAS A PLACE, the same one always. The tunnel's sixteen rails make eight
 *     lanes, mirrored: bass is the road under you, voices and guitars run along the
 *     walls, air is overhead. Between the rails are panels of glass that light in turn.
 *   EVERY STRIKE IS ITS OWN PACKET of light, with dark on either side. The faster they
 *     come the shorter they get, and they take turns on the left and right walls, so a
 *     fast strum reads as strokes and not as a glow.
 *   A KICK is a surge: light leaves you and shoots forward. A SNARE is a gate that you
 *     pass through. One goes in, the other comes out, so they never look alike.
 *   THE VOICE IS YOUR WINGS: strands of light on either side of you, all the way to the
 *     light ahead. They rise and fall with the melody and swell with whoever sings. (They
 *     hear the range voices live in, not the voice itself.)
 *   HATS strike sparks overhead. CHORDS colour everything.
 *   A HELD NOTE is a string of light along the wall, for as long as it sounds. Everything
 *     else here shows change; this is what keeps a steady chord alive.
 *   SPEED is the pulse. The ship surges on a beat and eases off after it, crawls when the
 *     song thins out, and is fastest when it is fullest.
 *   A FULL PASSAGE opens the roof, until you are out among the stars.
 *   HOLDING BACK cuts the engines: you float in the dark with your wings and the light.
 *   THE DROP is the jump. Every star becomes a line, and you come out somewhere else.
 *
 * The view itself never jolts: beats push the ship forward, not the camera about.
 *
 * World: everything is placed by d, its distance ahead along a curving path. The camera
 * sits on the path at d = 0, looking along it.
 */
(function () {
  'use strict';
  const M = window.ORPHIC;
  const COLS = 256, NOTES = 60, ROWS = 21 + NOTES, RATE = 100;   // the history: columns a second
  const KICK = 16, MELODY = 17, VOICE = 18, STRINGS = 21; // rows: 8 bands on the left wall, 8 on the
  // right, these, 3 strands of voice, then a semitone each
  const PULSE = 21;                          // how fast light runs ahead, units a second
  const STARS = 5200, DEPTH = 96;            // the star field repeats after DEPTH units
  const WING = 180, TUBE = [170, 96], GATES = 6;

  const EDGE = [30, 90, 180, 350, 700, 1400, 3000, 6000, 12000]; // the engine's bands, Hz
  const LOWEST = 220;                        // the first string, Hz

  // the path: two slow bends sideways, two up and down. [size, turns per unit]
  const PATH = [[7.5, 0.062], [6.0, 0.027], [3.0, 0.053], [2.6, 0.022]];

  const GLSL_FLIGHT = `
  const float END = 30.0, PULSE = ${PULSE.toFixed(1)}, DEPTH = ${DEPTH.toFixed(1)};
  uniform float uPath[4], uS, uRadius, uZoom, uAspect, uRoll, uBeat, uTight, uJump, uOpen, uKey, uHead, uFast, uCrowd;
  uniform vec3 uShape; // corners of the old and new tunnel (0 = round), and how far between
  uniform sampler2D uHist;
  // sideways drift of the path d ahead, seen from a ship pointing along it
  vec2 bend(float d) {
    vec4 size = vec4(${PATH.map(p => p[0].toFixed(2)).join(', ')}), k = vec4(${PATH.map(p => p[1].toFixed(4)).join(', ')});
    vec4 at = vec4(uPath[0], uPath[1], uPath[2], uPath[3]);
    vec4 o = size * (sin(at + k * d) - sin(at) - cos(at) * k * d);
    return vec2(o.x + o.y, o.z + o.w);
  }
  vec4 project(vec2 off, float d) {
    vec2 p = bend(d) + off;
    float c = cos(uRoll), s = sin(uRoll);
    p = mat2(c, s, -s, c) * p;
    return vec4(p * uZoom / vec2(uAspect, 1.0), 0.0, d);
  }
  // what row r of the history held when the light now at d left the ship
  float heard(float row, float d) {
    float age = max(d - 1.0, 0.0) / PULSE * ${RATE.toFixed(1)};
    return textureLod(uHist, vec2((uHead - min(age, ${(COLS - 6).toFixed(1)})) / ${COLS.toFixed(1)}, (row + 0.5) / ${ROWS.toFixed(1)}), 0.0).r;
  }
  float corners(float th, float n) {
    if (n < 2.5) return 1.0;
    float w = 3.14159 / n;
    return mix(1.0, 0.94 * cos(w) / cos(mod(th + w, 2.0 * w) - w) * (1.0 + 0.10 * (6.0 - n) / 3.0), 0.8);
  }
  // the tunnel wall at angle th (0 = straight down), a flat road underneath
  float wall(float th, float d) {
    float r = uRadius * mix(corners(th, uShape.x), corners(th, uShape.y), uShape.z);
    float under = smoothstep(0.85, 0.0, abs(th));
    return r - under * uRadius * (0.05 + 0.20 * heard(0.0, d) * exp(-d * 0.05)); // the road rolls with the bass
  }
  vec3 neon(float h) { // ice, blue, violet, magenta, red, amber and back: never green
    vec3 c = hsv(fract(0.53 + 0.57 * abs(fract(h) * 2.0 - 1.0)), 0.86, 1.0);
    return c * c * 1.25 + 0.02;
  }
  vec3 laneColour(float b) { return neon(uKey + 0.052 * b); }
  `;

  // space, and the light at the end
  const SKY_FRAG = M.FRAG_HEADER + M.GLSL_LIB + GLSL_FLIGHT + `
  uniform float uGlow, uDrift, uCloud, uCloudKey;
  void main() {
    vec4 far = project(vec2(0.0), END);
    vec2 at = (vUV * 2.0 - 1.0) * vec2(uAspect, 1.0), light = far.xy / far.w * vec2(uAspect, 1.0), p = at - light;
    float r = length(p);
    vec3 sun = mix(neon(uKey + 0.5), vec3(1.0, 0.93, 0.86), 0.55);
    float core = exp(-r * r * 900.0) * 2.2 + exp(-r * 16.0) * 0.55;
    vec3 col = sun * core * uGlow;
    col += neon(uKey + 0.42) * exp(-r * 2.6) * (0.05 + 0.20 * uOpen + 0.5 * uJump) * uGlow;
    // clouds, only once the walls have opened. They are far away: they swing less than the
    // light does, and everything about them changes slowly
    if (uCloud > 0.01) {
      vec2 q = (at - light * 0.4) * 1.3 + vec2(uDrift, uDrift * 0.4);
      float n = fbm(q * 1.6 + 3.0), m = fbm(q * 3.1 - n * 1.4);
      float cloud = smoothstep(0.50, 0.98, n * 0.75 + m * 0.5);
      col += mix(neon(uCloudKey + 0.52), neon(uCloudKey + 0.70), m) * cloud * 0.34 * uCloud;
    }
    fragColor = vec4(col, 1.0);
  }`;

  const COPY_FRAG = M.FRAG_HEADER + `
  uniform sampler2D uSrc;
  void main() { fragColor = texture(uSrc, vUV); }`;

  const TUBE_VERT = `#version 300 es
  precision highp float;
  ${M.GLSL_LIB}
  ${GLSL_FLIGHT}
  out float vD, vTh, vR;
  void main() {
    int quad = gl_VertexID / 6, corner = gl_VertexID % 6;
    ivec2 at = ivec2(quad % ${TUBE[1]}, quad / ${TUBE[1]}) + ivec2(corner == 1 || corner == 2 || corner == 4, corner == 2 || corner == 4 || corner == 5);
    float th = (float(at.x) / ${TUBE[1].toFixed(1)} * 2.0 - 1.0) * 3.14159265;
    float d = 0.35 + 78.0 * pow(float(at.y) / ${TUBE[0].toFixed(1)}, 2.3);
    float r = wall(th, d);
    vD = d; vTh = th; vR = r;
    gl_Position = project(vec2(sin(th), -cos(th)) * r, d);
  }`;
  const TUBE_FRAG = `#version 300 es
  precision highp float;
  in float vD, vTh, vR;
  out vec4 fragColor;
  uniform float uPan[8];
  ${M.GLSL_LIB}
  ${GLSL_FLIGHT}
  const float PANE = 0.8;
  const float NOTE[9] = float[9](${EDGE.map(hz => (12 * Math.log2(hz / LOWEST)).toFixed(3)).join(', ')}); // rails, in semitones
  // a thin bright line that never shimmers: too thin to draw, it goes faint instead
  float line(float dist, float w, float px) { float s = max(w, px * 0.9); return exp(-dist * dist / (s * s)) * w / s; }
  void main() {
    float x = abs(vTh) / 3.14159265 * 8.0, b = min(floor(x), 7.0), lane = fract(x);
    float s = (vD + uS) / PANE, cell = floor(s), along = fract(s);
    float wide = vR * 3.14159265 / 8.0;                    // lane width
    float away = exp(-vD / 20.0) * smoothstep(0.45, 1.1, vD), haze = exp(-vD / 26.0) * smoothstep(END + 8.0, END - 8.0, vD);
    float side = 1.0 + uPan[int(b)] * sign(vTh) * 0.7;      // left and right, as in the mix

    float row = b + 8.0 * step(0.0, vTh);
    float now = heard(row, vD) * side;
    float mid = (cell + 0.5) * PANE - uS;                    // a panel lights as one
    float lit = heard(row, max(mid, 1.0)) * side;
    float kick = heard(${KICK.toFixed(1)}, vD), rest = 1.0 - 0.62 * uBeat; // a beat makes room for itself
    float dark = (1.0 - 0.93 * uTight) * (1.0 - 0.85 * uJump);

    vec3 hue = laneColour(b), edge = laneColour(x - 0.5);
    float px = fwidth(x) * wide, pz = fwidth(s) * PANE;
    float rail = line((0.5 - abs(lane - 0.5)) * wide, 0.016, px);
    float hoop = line((0.5 - abs(along - 0.5)) * PANE, 0.012, pz);
    float halo = exp(-(0.5 - abs(lane - 0.5)) * wide * 9.0);

    // rails and hoops carry the sound
    vec3 col = edge * (rail * (0.14 + 3.0 * now * now * rest + 2.4 * kick) + hoop * (0.10 + 0.9 * now * rest + 1.8 * kick)) * haze;
    col += edge * halo * (0.35 * now * now * rest + 0.30 * kick) * away;
    // glass between them, each pane a little different
    float inset = smoothstep(0.02, 0.10, 0.5 - abs(lane - 0.5)) * smoothstep(0.02, 0.10, 0.5 - abs(along - 0.5));
    float pane = 0.25 + 0.95 * hash12(vec2(mod(cell, 600.0), b + 8.0 * step(0.0, vTh)));
    col += hue * inset * pane * lit * lit * 0.62 * rest * away;
    // the crest of a stroke is near white, so it shows on the darkest glass
    float crest = smoothstep(0.42, 0.85, now);
    col += mix(hue, vec3(1.0, 0.96, 0.94), 0.40) * crest * (0.46 * (0.4 + 0.6 * inset) + 1.1 * rail + 0.8 * hoop) * rest * away;
    // a string for every semitone, at its own height on the wall
    float semis = NOTE[int(b) + 1] - NOTE[int(b)], n = NOTE[int(b)] + lane * semis, own = floor(n + 0.5);
    float strings = 0.0;
    if (own >= 0.0 && own < ${NOTES.toFixed(1)}) {
      float held = heard(${STRINGS.toFixed(1)} + own, vD) * side, off = (n - own) / semis * wide;
      float bead = 0.60 + 0.40 * cos(6.28318 * (floor(own * 3.0) * 0.37 + (vD + uS) / 2.4)); // fixed to the wall, so they fly past
      strings = held * bead * (line(off, 0.009, px) * 2.4 + exp(-off * off * 900.0) * 0.12) * held * haze;
    }
    // broad bands of light on the walls: what the eye reads the speed from
    float band = abs(fract((vD + uS) / 1.6 + 0.5) - 0.5) * 1.6;
    col += edge * exp(-band * band * 60.0) * ((0.10 + 0.10 * uFast) * (1.0 - 0.7 * uCrowd) + 0.55 * uBeat) * away;
    // the surge
    col += mix(hue, vec3(1.0, 0.95, 0.9), 0.35) * kick * kick * 0.85 * away * (1.0 - 0.45 * x / 8.0);
    col += edge * (rail * 1.6 + hoop * 1.2 + halo * 0.25) * uBeat * haze;
    float roof = smoothstep(2.6, 5.2, x);                   // what goes when the sky opens
    fragColor = vec4(col * dark * (1.0 - 0.94 * roof * uOpen) + mix(hue, vec3(1.0), 0.35) * strings * dark, 1.0);
  }`;

  // stars, and the sparks that hats strike: streaks from where each is to where it was
  const STAR_VERT = `#version 300 es
  precision highp float;
  ${M.GLSL_LIB}
  ${GLSL_FLIGHT}
  uniform float uStreak, uPx, uHat[2], uStep[2], uRain[2], uAir;
  out vec3 vCol; out vec2 vAt;
  void main() {
    int id = gl_VertexID / 6, corner = gl_VertexID % 6;
    vec2 q = vec2(corner == 1 || corner == 2 || corner == 4, corner == 2 || corner == 4 || corner == 5);
    vec2 h = hash22(vec2(float(id), 3.7)), g = hash22(vec2(float(id), 91.3));
    bool spark = id % 4 == 0, inside = id % 4 == 1;
    float d = mod(h.x * DEPTH - uS, DEPTH);
    float th = spark ? 3.14159 + (g.x - 0.5) * 3.4 : g.x * 6.28318;
    float r = spark ? uRadius * (0.55 + 0.38 * g.y) : uRadius * 1.15 + 24.0 * pow(g.y, 1.4);
    if (inside) r = uRadius * (0.62 + 0.34 * g.y);
    vec2 off = vec2(sin(th), -cos(th)) * r;
    float len = (spark ? 0.22 : 0.14) + uStreak * (spark ? 0.6 : 1.0);
    vec4 a = project(off, max(d, 0.4)), b = project(off, max(d, 0.4) + len);
    vec2 pa = a.xy / a.w * vec2(uAspect, 1.0), pb = b.xy / b.w * vec2(uAspect, 1.0);
    vec2 dir = pa - pb; dir = length(dir) > 1e-5 ? normalize(dir) : vec2(1.0, 0.0);
    float near = clamp(7.0 / max(d, 0.6), 0.55, 3.0), wide = uPx * near * (0.7 + 0.8 * h.y) * (spark ? 1.5 : 1.0);
    vec2 p = mix(pb, pa, q.x) + dir * (q.x - 0.5) * wide * 2.0 + vec2(-dir.y, dir.x) * (q.y - 0.5) * 2.0 * wide;
    gl_Position = d < 0.42 ? vec4(2.0, 2.0, 0.0, 1.0) : vec4(p / vec2(uAspect, 1.0), 0.0, 1.0);
    vAt = q * 2.0 - 1.0;
    float fade = smoothstep(DEPTH, DEPTH * 0.7, d) * smoothstep(0.4, 1.4, d);
    if (spark) { // each hit strikes a different handful
      int high = id % 8 == 0 ? 1 : 0;
      float chosen = step(fract(h.y * 17.0 + uStep[high] * 0.618), 0.30) * uHat[high] * 6.5;
      chosen = max(chosen, step(fract(h.x * 31.0), 0.75 * uRain[high]) * (0.8 + 1.6 * uRain[high])); // steady air is steady rain
      vCol = mix(laneColour(6.0 + float(high)), vec3(1.0), 0.45) * chosen * smoothstep(34.0, 4.0, d) * (1.0 - uTight);
    } else {
      float sky = 0.12 + 1.9 * uOpen + 2.2 * uJump;
      vCol = mix(vec3(0.80, 0.88, 1.0), neon(uKey + h.y), 0.35 + 0.35 * uJump) * sky * (0.35 + 0.9 * h.y * h.y) * (0.7 + 0.6 * uAir);
      if (inside) vCol = mix(vec3(0.85, 0.92, 1.0), laneColour(g.x * 8.0), 0.4) * (0.15 + 1.2 * uFast) * (1.0 - 0.6 * uCrowd) * (0.3 + 0.8 * h.y) * (1.0 - 0.6 * uTight);
      vCol *= 1.0 - 0.55 * uTight;
    }
    vCol *= fade;
  }`;
  const STAR_FRAG = `#version 300 es
  precision highp float;
  in vec3 vCol; in vec2 vAt; out vec4 fragColor;
  void main() {
    float across = exp(-vAt.y * vAt.y * 3.5), along = smoothstep(-1.0, 0.7, vAt.x) * smoothstep(1.0, 0.85, vAt.x);
    fragColor = vec4(vCol * across * along, 1.0);
  }`;

  const WING_VERT = `#version 300 es
  precision highp float;
  ${M.GLSL_LIB}
  ${GLSL_FLIGHT}
  uniform float uPx, uTime, uFlow;
  out vec3 vCol; out float vAcross;
  float flowing(float row, float d) { // the history with its corners rounded off
    return 0.3 * heard(row, d) + 0.22 * (heard(row, d + 0.6) + heard(row, max(d - 0.6, 0.0))) + 0.13 * (heard(row, d + 1.3) + heard(row, max(d - 1.3, 0.0)));
  }
  vec3 place(float d, float n) { // where strand n is, and how loud
    float k = mod(n, 3.0), side = n < 2.5 ? -1.0 : 1.0;
    float lvl = flowing(${VOICE.toFixed(1)} + k, d), y = flowing(${MELODY.toFixed(1)}, d);
    float turn = k * 2.0944 + d * 0.55 - uFlow;
    float apart = 0.025 + 0.15 * lvl;
    vec2 p = vec2(uRadius * 0.60, -0.48 + 0.95 * y);
    p += vec2(cos(turn) * 0.8, sin(turn)) * apart;
    p.y += sin(d * 3.4 - uTime * 9.0 + k) * 0.028 * lvl;    // it trembles like a string
    return vec3(p * vec2(side, 1.0) * mix(1.0, 0.15, smoothstep(6.0, END, d)), lvl);
  }
  void main() {
    int id = gl_VertexID / 6, corner = gl_VertexID % 6;
    float k = float(id / ${WING}), side = (corner == 2 || corner == 4 || corner == 5) ? 1.0 : -1.0;
    int i = id % ${WING} + ((corner == 1 || corner == 2 || corner == 4) ? 1 : 0);
    float d = 0.45 + (END - 0.45) * pow(float(i) / ${WING.toFixed(1)}, 2.1), e = d * 1.02 + 0.02;
    vec3 a = place(d, k), b = place(e, k);
    vec4 pa = project(a.xy, d), pb = project(b.xy, e);
    vec2 sa = pa.xy / pa.w * vec2(uAspect, 1.0), sb = pb.xy / pb.w * vec2(uAspect, 1.0), dir = sb - sa;
    dir = length(dir) > 1e-6 ? normalize(dir) : vec2(0.0, 1.0);
    float lvl = a.z, want = (0.008 + 0.026 * lvl) * uZoom / d, wide = max(want, uPx * 1.1);
    gl_Position = vec4((sa + vec2(-dir.y, dir.x) * side * wide * 1.6) / vec2(uAspect, 1.0), 0.0, 1.0);
    vAcross = side * 1.6;
    vec3 warm = mix(neon(uKey + 0.5), vec3(1.0, 0.90, 0.78), 0.45);
    vCol = mix(warm, laneColour(3.0 + k), 0.30) * (0.16 + 0.30 * uTight + 2.9 * lvl * lvl) * mix(1.0, want / wide, 0.6);
    vCol *= smoothstep(0.45, 0.9, d) * (1.0 - 0.4 * uBeat) * (0.35 + 0.65 * exp(-d / 26.0)) * (1.0 - 0.7 * uJump);
  }`;
  const GLOW_FRAG = `#version 300 es
  precision highp float;
  in vec3 vCol; in float vAcross; out vec4 fragColor;
  void main() { fragColor = vec4(vCol * exp(-vAcross * vAcross * 2.6), 1.0); }`;

  const GATE_VERT = `#version 300 es
  precision highp float;
  ${M.GLSL_LIB}
  ${GLSL_FLIGHT}
  uniform float uGate[${GATES * 2}]; // distance ahead and strength of each
  out vec3 vCol; out float vAcross;
  void main() {
    int corner = gl_VertexID % 6, i = gl_VertexID / 6 + ((corner == 1 || corner == 2 || corner == 4) ? 1 : 0);
    float side = (corner == 2 || corner == 4 || corner == 5) ? 1.0 : -1.0;
    float d = uGate[gl_InstanceID * 2], power = uGate[gl_InstanceID * 2 + 1];
    float th = (float(i) / 144.0 * 2.0 - 1.0) * 3.14159265, r = wall(th, 40.0) * (0.96 + side * 0.040);
    gl_Position = d < 0.3 || power < 0.01 ? vec4(2.0, 2.0, 0.0, 1.0) : project(vec2(sin(th), -cos(th)) * r, d);
    vAcross = side * 1.7;
    vCol = mix(neon(uKey + 0.30), vec3(1.0, 0.97, 0.94), 0.35) * power * 1.9 * smoothstep(0.3, 0.9, d);
  }`;

  const SHOW_FRAG = M.FRAG_HEADER + M.GLSL_LIB + `
  uniform sampler2D uSrc, uBloom;
  void main() {
    vec3 col = texture(uSrc, vUV).rgb + texture(uBloom, vUV).rgb * 0.85;
    float d = length(vUV - 0.5);
    col *= 1.0 - d * d * 0.45;
    fragColor = vec4(aces(col), 1.0);
  }`;

  const ease = (dt, t) => 1 - Math.exp(-dt / t), mix = (a, b, x) => a + (b - a) * x;
  const clamp01 = x => Math.min(1, Math.max(0, x));

  M.registerScene({
    name: 'hyperdrive II · night flight',
    modes: ['music'],
    create(glc) {
      const gl = glc.gl;
      const pSky = glc.program(SKY_FRAG), pCopy = glc.program(COPY_FRAG), pTube = glc.program(TUBE_FRAG, TUBE_VERT), pStar = glc.program(STAR_FRAG, STAR_VERT);
      const pWing = glc.program(GLOW_FRAG, WING_VERT), pGate = glc.program(GLOW_FRAG, GATE_VERT), pShow = glc.program(SHOW_FRAG);
      const bloom = M.makeBloom(glc, { div: 4, passes: 3 });
      const vao = gl.createVertexArray();
      let main = null, sky = null; // the sky is all soft, so it is drawn small

      // the last two and a half seconds of sound, a row each for the 8 bands, the kick and the melody
      const hist = new Float32Array(COLS * ROWS), histTex = gl.createTexture();
      const smooth = gl.getExtension('OES_texture_float_linear') ? gl.LINEAR : gl.NEAREST;
      gl.bindTexture(gl.TEXTURE_2D, histTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, COLS, ROWS, 0, gl.RED, gl.FLOAT, hist);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, smooth);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, smooth);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      let head = 0, due = 0;

      const hits = M.makeHits({ snare: 0.20, kick: 0.16 }), tension = M.makeTension();
      const live = new Float32Array(ROWS), pan = new Float32Array(8), path = new Float32Array(4);
      const gates = [], gateData = new Float32Array(GATES * 2);
      const hat = new Float32Array(2), hatStep = new Float32Array(2);
      const SHAPES = [0, 6, 4, 0, 3];                    // round, hexagon, square, round, triangle
      let place = 0, from = 0, to = 0, morph = 1;
      let s = 0, speed = 1, open = 0.2, tight = 0, jump = 0, jumpTo = 0, lean = 0, leanTo = 0, roll = 0;
      let key = 0.1, keyTo = 0.1, world = 0, worldTo = 0, flow = 0, quiet = 1, kick = 0;
      live[MELODY] = 0.5;
      const AUDIBLE = [0.12, 0.12, 0.11, 0.11, 0.09, 0.08, 0.07, 0.055]; // of energy
      const packet = new Float32Array(16), rest = new Float32Array(8), struck = new Float32Array(8);
      const crowd = new Float32Array(8), since = new Float32Array(8).fill(1), fade = new Float32Array(8).fill(0.12);
      const usual = new Float32Array(8).fill(0.5), hold = new Float32Array(8), lit = new Float32Array(8);
      let crowded = 0, sinceAny = 1, wall = 2, nextWall = 0, pluck = 0;
      const rain = new Float32Array(2), dB = new Float32Array(NOTES);
      let push = 0, pushTo = 0, fast = 0;
      let drift = 0, cloud = 0, cloudKey = 0.1; // the far sky, always slower than the music

      /** Which semitones are sounding: those that stand clear of their neighbours. That stays
       *  true for as long as a note is held, where every other measure settles to average. */
      function strings(dt, engine, busy, on) {
        const spec = engine.freqData, bin = engine.binHz;
        const at = semi => {
          const x = LOWEST * Math.pow(2, semi / 12) / bin, i = Math.floor(x);
          return i + 1 < spec.length ? (spec[i] + (spec[i + 1] - spec[i]) * (x - i)) * 70 / 255 : 0;
        };
        const room = (1 - 0.45 * clamp01((busy - 0.25) / 0.45)) * mix(1, 0.22 + 0.95 * pluck, clamp01(crowded * 1.6)); // strummed, they flash and die
        let top = 0;
        for (let n = 0; n < NOTES; n++) top = Math.max(top, dB[n] = at(n) + n * 0.25); // (treble is quieter by nature)
        for (let n = 0; n < NOTES; n++) {
          const around = (at(n - 2.5) + at(n - 1.6) + at(n + 1.6) + at(n + 2.5)) / 4 + n * 0.25;
          const peak = dB[n] >= (dB[n - 1] || 0) && dB[n] >= (dB[n + 1] || 0); // not its neighbours' spill
          const want = !peak ? 0 : clamp01((dB[n] - around - 6) / 9) * clamp01((dB[n] - top + 24) / 14) * clamp01((dB[n] - 12) / 12) * on * room;
          const r = STRINGS + n;
          live[r] += (want - live[r]) * ease(dt, want > live[r] ? 0.020 : mix(0.12, 0.06, clamp01(crowded * 1.6)));
        }
      }

      /** Where the tune is, 0 low .. 1 high: the strongest peak between 180 Hz and 1.4 kHz. */
      function melody(dt, ba) {
        const lo = 146, hi = 313;
        let sum = 0, at = 0, best = 0;
        for (let c = lo; c < hi; c++) best = Math.max(best, ba.white[c]);
        if (best < 150) return;
        for (let c = lo; c < hi; c++) {
          const w = Math.pow(Math.max(0, ba.white[c] - 128) / (best - 128), 5);
          sum += w; at += w * c;
        }
        live[MELODY] += ((at / sum - lo) / (hi - lo) - live[MELODY]) * ease(dt, 0.10);
      }

      /** Packets of light, one for each thing struck. */
      function strike(dt, ba) {
        for (let i = 0; i < 16; i++) { // full for a moment, then it fades, slower while the note still rings
          const b = i % 8;
          if (lit[b] >= hold[b]) packet[i] *= Math.exp(-dt / (fade[b] * (0.75 + 0.6 * ba.env[b])));
        }
        for (let b = 0; b < 8; b++) { since[b] += dt; lit[b] += dt; crowd[b] *= Math.exp(-dt / 1.2); }
        sinceAny += dt;
        pluck *= Math.exp(-dt / 0.11);
        crowded += (Math.max(...crowd.subarray(2)) - crowded) * ease(dt, 0.5);
        let best = 0;
        for (let b = 0; b < 8; b++) {
          struck[b] = ba.energy[b] > AUDIBLE[b] ? ba.onset[b] : 0;
          if (b > 1) best = Math.max(best, struck[b]);
        }
        if (best) {
          nextWall = 1 - nextWall;
          wall = sinceAny < 0.42 ? nextWall : 2;                         // 0 left, 1 right, 2 both
          pluck = Math.max(pluck, 0.5 + 0.5 * best);
          sinceAny = 0;
        }
        for (let b = 0; b < 8; b++) {
          if (!struck[b]) continue;
          const lead = b < 2 ? 1 : Math.pow(struck[b] / best, 1.5);  // the loudest band leads
          const power = (0.70 + 0.30 * struck[b]) * (0.35 + 0.65 * lead);
          crowd[b] += (1 - crowd[b]) * clamp01((0.9 - since[b]) / 0.6) * 0.45;
          // as long as the usual gap in this lane allows. (Not the gap just before: a quick
          // flick would cut short whatever came after it.)
          if (since[b] > 0.09) usual[b] += (Math.min(since[b], 0.8) - usual[b]) * 0.35;
          fade[b] = Math.max(0.060, Math.min(0.24, usual[b] * 0.36));
          hold[b] = Math.min(0.055, usual[b] * 0.14);
          since[b] = 0;
          const left = b < 2 || wall !== 1 ? 1 : 0.12, right = b < 2 || wall !== 0 ? 1 : 0.12;
          for (let k = b - 1; k <= b + 1; k++) {                     // and spills into the lanes beside it
            if (k < 0 || k > 7 || (b < 2) !== (k < 2)) continue;
            const spill = k === b ? 1 : 0.62;
            if (k !== b && !struck[k]) { fade[k] = fade[b]; hold[k] = hold[b]; }
            lit[k] = 0;
            packet[k] = Math.max(packet[k], power * left * spill);
            packet[k + 8] = Math.max(packet[k + 8], power * right * spill);
          }
        }
      }

      function hear(dt, ba) {
        const on = 1 - ba.quiet;
        strike(dt, ba);
        for (let b = 0; b < 8; b++) {
          const x = clamp01((ba.env[b] - 0.28) / 0.62), level = x * x * (3 - 2 * x);
          // between strikes a lane shows its level, less and less as strikes crowd together
          const there = 0.50 * clamp01((ba.energy[b] - 0.05) / 0.22);
          const calm = Math.max(there, level) * (1 - 0.88 * Math.max(crowd[b], 0.8 * crowded)) * on;
          rest[b] += (calm - rest[b]) * ease(dt, calm > rest[b] ? 0.03 : 0.10);
          live[b] = Math.max(rest[b], packet[b] * on);
          live[b + 8] = Math.max(rest[b], packet[b + 8] * on);
          pan[b] += (ba.pan[b] - pan[b]) * ease(dt, 0.25);
          if (b > 2 && b < 6) {
            const sung = Math.min(1, Math.max(there, level) * (1 - 0.50 * crowded) + 0.30 * hits.band[b]) * on, r = VOICE + b - 3;
            live[r] += (sung - live[r]) * ease(dt, sung > live[r] ? 0.030 : 0.20);
          }
        }
        melody(dt, ba);
        const beat = hits.now;
        kick = Math.max(kick * Math.exp(-dt / 0.13), ba.lowTransient >= 0.4 ? ba.lowTransient : beat.nudge * 0.6);
        live[KICK] += (kick - live[KICK]) * ease(dt, kick > live[KICK] ? 0.016 : 0.05);
        if (ba.snareTransient) {
          if (gates.length === GATES) gates.shift();
          gates.push({ d: 2.9, power: ba.snareTransient });
        }
        for (let i = 0; i < 2; i++) {
          const hit = hits.band[6 + i];
          if (hit > hat[i] + 0.12) hatStep[i] = (hatStep[i] + 1) % 1000;
          hat[i] = hit;
          rain[i] += (clamp01((ba.energy[6 + i] - 0.05) / 0.30) * on - rain[i]) * ease(dt, 0.12);
        }
        leanTo = Math.max(leanTo * Math.exp(-dt / 0.22), beat.hit);
        lean += (leanTo - lean) * ease(dt, 0.04);
      }

      /** the history is written at a fixed rate, so any refresh rate draws the same tunnel */
      function record(dt) {
        due += dt * RATE;
        const n = Math.min(COLS, Math.floor(due));
        for (let i = 0; i < n; i++) {
          head = (head + 1) % COLS;
          for (let r = 0; r < ROWS; r++) hist[r * COLS + head] = live[r];
        }
        due -= Math.floor(due);
        // the column being read next must not show what was heard 2.5 s ago
        for (let r = 0; r < ROWS; r++) hist[r * COLS + (head + 1) % COLS] = live[r];
      }

      function fly(dt, ba) {
        quiet += (ba.quiet - quiet) * ease(dt, 0.6);
        tight += (tension.tight - tight) * ease(dt, tension.tight > tight ? 0.45 : 0.16);
        const wide = clamp01((ba.lift - 0.40) / 0.40) * (1 - quiet);
        open += (wide - open) * ease(dt, wide > open ? 1.1 : 2.2);
        if (tension.drop) {
          jumpTo = 0.6 + 0.4 * tension.drop;
          from = SHAPES[place]; // the tunnel we leave
          place = (place + 1) % SHAPES.length;
          to = SHAPES[place]; morph = 0;
          worldTo += 0.31;
        }
        jumpTo *= Math.exp(-dt / 0.85);
        jump += (jumpTo - jump) * ease(dt, 0.09);
        if (morph < 1) morph = Math.min(1, morph + dt / 0.7);
        world += (worldTo - world) * ease(dt, 0.25);

        // how fast it feels: loudness at once, a push on every beat, and the biggest
        // passages fastest. (In widths of the tunnel, or a wider one would feel slower.)
        const drive = 0.55 * ba.level + 0.25 * ba.low + 0.20 * ba.mid;
        const cruise = (0.35 + 3.6 * Math.pow(drive, 1.3) + 1.3 * open) * (1 - 0.86 * tight) * (1 - 0.8 * quiet) + 0.18;
        speed += (cruise - speed) * ease(dt, cruise > speed ? 0.10 : 0.34);
        pushTo = Math.max(pushTo * Math.exp(-dt / 0.24), hits.now.hit, 0.5 * hits.now.nudge);
        push += (pushTo - push) * ease(dt, 0.035);
        const felt = speed * (1 + 0.80 * push) + 1.2 * push * (1 - tight);
        fast += (clamp01((felt - 1.0) / 4.5) - fast) * ease(dt, 0.12);
        const v = felt * mix(1.25, 2.1, open) * 1.6 + 62 * jump * jump;
        s += v * dt;
        for (const g of gates) { g.d -= (v + 1.5) * dt; g.power *= Math.exp(-dt / 0.55); }
        while (gates.length && gates[0].d < 0.3) gates.shift();

        let turn = 0;
        for (let i = 0; i < 4; i++) {
          path[i] = (s * PATH[i][1]) % (2 * Math.PI);
          if (i < 2) turn -= PATH[i][0] * PATH[i][1] * PATH[i][1] * Math.sin(path[i]);
        }
        roll += (Math.max(-0.42, Math.min(0.42, turn * 2.2 * Math.min(speed * 2.2, 11))) - roll) * ease(dt, 0.9);

        const was = keyTo;
        keyTo = M.chromaHue(ba.chroma, keyTo, dt * ba.tone * 1.6);
        let step = keyTo - was;
        if (step > 0.5) step -= 1; else if (step < -0.5) step += 1;
        key += step;
        drift += dt * (0.008 + 0.010 * fast);
        cloud += (open * (1 - 0.8 * tight) - cloud) * ease(dt, 2.2);
        cloudKey += (key - cloudKey) * ease(dt, 5);
        flow += dt * (0.5 + 2.2 * (live[VOICE] + live[VOICE + 1] + live[VOICE + 2]) / 3);
      }

      function set(prog) {
        return prog.use().fv('uPath', path).f('uS', s % (DEPTH * 5)).f('uRadius', mix(1.25, 2.1, open)).f('uZoom', mix(1.16 - 0.16 * fast, 0.74, jump))
          .f('uAspect', glc.width / glc.height).f('uRoll', roll).f('uBeat', lean).f('uTight', tight).f('uJump', Math.min(1, jump))
          .f('uOpen', open).f('uKey', (key + world) % 1).f('uFast', fast).f('uCrowd', crowded).f('uHead', head + due + 0.5).v3('uShape', from, to, morph * morph * (3 - 2 * morph))
          .tex('uHist', histTex, 0);
      }

      return {
        resize(w, h) {
          const sw = Math.ceil(w / 3), sh = Math.ceil(h / 3);
          if (!main) { main = glc.target(w, h); sky = glc.target(sw, sh); }
          else { main.resize(w, h); sky.resize(sw, sh); }
          bloom.resize(w, h);
        },
        update(dt, audio) {
          dt = Math.min(dt, 0.05);
          const ba = audio.bands;
          hits.update(dt, ba);
          tension.update(dt, ba, hits.now.hit);
          hear(dt, ba);
          strings(dt, audio.engine, ba.busy, 1 - ba.quiet);
          record(dt);
          fly(dt, ba);
        },
        render(out, audio, t) {
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, histTex);
          gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, COLS, ROWS, gl.RED, gl.FLOAT, hist);
          const px = 1.15 / Math.min(glc.height, 1400);

          set(pSky).f('uDrift', drift).f('uCloud', cloud).f('uCloudKey', cloudKey + world).f('uGlow', (0.55 + 0.45 * open + 0.35 * live[VOICE + 1] + 1.4 * jump) * (1 - 0.55 * quiet));
          glc.draw(pSky, sky);
          pCopy.use().tex('uSrc', sky.tex, 0);
          glc.draw(pCopy, main);

          gl.enable(gl.BLEND);
          gl.blendFunc(gl.ONE, gl.ONE);
          gl.bindVertexArray(vao);
          set(pStar).f('uStreak', 0.95 * fast + 16 * jump * jump).f('uPx', px).fv('uHat', hat).fv('uStep', hatStep).fv('uRain', rain).f('uAir', audio.bands.high).bind();
          gl.drawArrays(gl.TRIANGLES, 0, STARS * 6);
          set(pTube).fv('uPan', pan).bind();
          gl.drawArrays(gl.TRIANGLES, 0, TUBE[0] * TUBE[1] * 6);
          set(pWing).f('uPx', px).f('uTime', t).f('uFlow', flow).bind();
          gl.drawArrays(gl.TRIANGLES, 0, WING * 6 * 6);
          gateData.fill(0);
          gates.forEach((g, i) => { gateData[i * 2] = g.d; gateData[i * 2 + 1] = g.power; });
          set(pGate).fv('uGate', gateData).bind();
          if (gates.length) gl.drawArraysInstanced(gl.TRIANGLES, 0, 144 * 6, gates.length);
          gl.disable(gl.BLEND);

          bloom.render(main.tex, glc.width, glc.height, 0.55);
          pShow.use().tex('uSrc', main.tex, 0).tex('uBloom', bloom.tex, 1);
          glc.draw(pShow, out);
        },
        dispose() {
          for (const p of [pSky, pCopy, pTube, pStar, pWing, pGate, pShow]) p.dispose();
          if (main) { main.dispose(); sky.dispose(); }
          bloom.dispose();
          gl.deleteTexture(histTex);
          gl.deleteVertexArray(vao);
        },
      };
    },
  });
})();
