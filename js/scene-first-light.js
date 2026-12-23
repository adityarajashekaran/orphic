/* ORPHIC scene — FIRST LIGHT · every song a galaxy
 * One galaxy: a golden heart, spiral arms, and a voice. Every sound leaves the heart and
 * crosses the disc, and passes you on its way out.
 *
 *   HOW FAR THE LIGHT REACHES OUT ALONG THE ARMS IS THE ENERGY OF THE SONG. In a hush only
 *     the heart is alight, and the rest are embers; as it builds the light spreads, until a
 *     full passage is ablaze to the rim. It comes and goes over seconds, never at once.
 *   Over that, each sound does one thing only:
 *     BASS    a slow swell that you ride over
 *     KICK    a ring that rolls out from the heart
 *     SNARE   a ring that breaks into spray
 *     NOTES   single lights running out along the arms, with dark between them
 *     VOICE   the jet. Some galaxies fire a beam of light straight up out of the heart, with
 *             bright knots travelling along it. Here each phrase is a knot, and the beam
 *             bends with the melody, so the last few words stand written in the sky
 *   The disc has the cool colours, the heart and its voice the warm ones. The instruments
 *   are told apart by how they move, not by colour.
 *
 *   The VIEW follows the song and never a single sound: low and near in a verse, high in a
 *   full passage. HOLDING BACK draws the arms in a little, like a breath; THE DROP lets it
 *   go. And every so often it draws back to SHOW THE WHOLE GALAXY: drums and notes have been
 *   leaving stars behind them all along, and from out there they show their own colours.
 *
 * It never needs to know where a song ends. The next one grows from the heart and pushes
 * this one outwards, and the last few minutes are kept. Skips, pauses and mixes just work.
 *
 * Nothing is simulated: where a star is follows from when it was born, and from the sound
 * of the last few seconds. World: the disc is z = 0, its rim at radius 1.
 */
(function () {
  'use strict';
  const M = window.ORPHIC;
  const DIM = 704, COUNT = DIM * DIM;          // stars the song has left behind, oldest replaced first
  const SEA = 230000, LANES = 108000, RIBBON = 64000; // and those that are always there, in the dark
  const WAVES = 6;                             // rings under way
  const KEEP = 240;                            // s of music the disc holds
  const COLS = 256, RATE = 60, ROWS = 15;      // the last seconds of sound: bass, tune, voice, then 12 notes
  const HILLS = [[0.026, 5.1, 2.3, 0.0], [0.020, -3.1, 6.7, 1.3]]; // the lie of the sea
  const KICK = 1, SNARE = 2, NOTE = 3, NOVA = 5;

  const GLSL_SPACE = `
  const float RISE = 12.0, WIND = 4.4;         // s; radians from heart to rim
  uniform float uNow, uReach, uSpin, uWave[${WAVES * 4}], uKey, uHead, uOut, uFall, uTime, uDrift, uAlight, uCalm, uBeat;
  uniform vec3 uEye, uAhead, uRight, uUp;
  uniform float uZoom, uAspect;
  uniform sampler2D uSound;
  // log time: the last few seconds have a third of the disc, and minutes share the rest
  float radius(float age) { return 0.035 + 0.965 * log(1.0 + age / RISE) / uReach; }
  float heard(float row, float late) { // the sound as it was that many seconds ago
    return textureLod(uSound, vec2((uHead - min(late * ${RATE.toFixed(1)}, ${(COLS - 6).toFixed(1)})) / ${COLS.toFixed(1)}, (row + 0.5) / ${ROWS.toFixed(1)}), 0.0).r;
  }
  // the rings passing here: x light, y height, z how high a snare's spray is thrown
  vec3 rings(float r) {
    vec3 o = vec3(0.0);
    for (int i = 0; i < ${WAVES}; i++) {
      float power = uWave[i * 4 + 1], d = r - uWave[i * 4], t = -d / uWave[i * 4 + 3];
      if (power < 0.01) continue;
      float front = power * exp(-d * d * (d > 0.0 ? 1500.0 : 190.0)); // crisp ahead, soft behind
      o.x += front;
      if (uWave[i * 4 + 2] > 0.5) { float y = t / 0.80; if (y > 0.0) o.z += power * 4.0 * y * max(1.0 - y, 0.0); }
      else o.y += front;
    }
    return o;
  }
  float hill(vec2 q) { return ${HILLS.map(h => `${h[0].toFixed(3)} * sin(q.x * ${h[1].toFixed(2)} + q.y * ${h[2].toFixed(2)} + ${h[3].toFixed(2)})`).join(' + ')}; }
  float bass(float r) { return heard(0.0, r / 0.42); }
  float surface(vec2 q, float r, vec3 ring) {
    return (hill(q) + (bass(r) - 0.30) * 0.190) * smoothstep(0.03, 0.28, r) + ring.y * 0.060 * smoothstep(0.04, 0.20, r);
  }
  vec2 turned(vec2 p) { float c = cos(uSpin), s = sin(uSpin); return mat2(c, s, -s, c) * p; }
  vec2 silk(vec2 p, vec2 g, float r) { // slow swirls that gather the stars into threads
    vec2 q = p * 2.6 + 7.0;
    vec2 swirl = vec2(fbm(q + vec2(uDrift, 0.0)), fbm(q + vec2(5.2, 1.3 - uDrift))) - 0.48;
    vec2 fine = vec2(vnoise(p * 17.0 + 3.0), vnoise(p * 17.0 + 31.0)) - 0.5;
    return (swirl * 0.34 + fine * 0.030) * smoothstep(0.05, 0.75, r) + (g - 0.5) * 0.012 * (0.3 + r);
  }
  float breath() { return 1.0 - 0.15 * max(uFall, 0.0) + 0.30 * max(-uFall, 0.0); } // held in, or let go
  // how brightly the galaxy itself burns at r: the light spreads outwards with the song's energy
  float alight(float r) { return smoothstep(uAlight + 0.10, uAlight - 0.34, r) * (1.0 - 0.42 * uBeat); } // (a beat makes room for itself)
  float tri(float h) { return abs(fract(h) * 2.0 - 1.0); }
  vec3 cool(float h) { vec3 c = hsv(0.52 + 0.33 * tri(h), 0.78, 1.0); return c * c; }          // the sea: teal to magenta
  vec3 gold(float r) { return mix(vec3(1.0, 0.80, 0.52), vec3(1.0, 0.50, 0.26), smoothstep(0.02, 0.22, r)); } // old stars
  vec3 warm(float h) { return mix(hsv(fract(0.97 + 0.12 * tri(h)), 0.62, 1.0), vec3(1.0, 0.90, 0.78), 0.35); } // the voice: rose to gold
  vec4 seen(vec3 p) {
    vec3 v = p - uEye;
    return vec4(dot(v, uRight) * uZoom / uAspect, dot(v, uUp) * uZoom, 0.0, dot(v, uAhead));
  }
  `;
  const GLSL_POINT = `
  uniform float uPx;
  out vec3 vCol;
  void put(vec3 p, vec3 col, float grain, float giant) {
    vec4 v = seen(p);
    if (v.w < 0.012) return;
    float size = uPx * (0.62 + 0.7 * grain * grain + 1.7 * giant) * clamp(0.66 / v.w, 0.85, 9.0);
    float blur = uPx * 16.0 * smoothstep(0.17, 0.015, v.w) * (1.0 - uOut), wide = min(size + blur, 42.0 * uPx);
    gl_Position = v; gl_PointSize = max(wide, 1.0);
    vCol = col * pow(size / max(wide, 1.0), 1.6) * (1.0 + 1.5 * giant) * smoothstep(0.012, 0.07, v.w);
  }
  `;
  const POINT_FRAG = `#version 300 es
  precision highp float;
  in vec3 vCol; out vec4 fragColor;
  void main() {
    vec2 d = gl_PointCoord - 0.5;
    float r2 = dot(d, d) * 4.0;
    fragColor = vec4(vCol * exp(-r2 * 3.2) * (1.0 - smoothstep(0.7, 1.0, r2)), 1.0);
  }`;

  // the sea, the lanes the notes run along, and the ribbon: always there, lit only by sound
  const SEA_VERT = `#version 300 es
  precision highp float;
  ${M.GLSL_LIB}
  ${GLSL_SPACE}
  ${GLSL_POINT}
  void main() {
    int id = gl_VertexID;
    vec2 h = hash22(vec2(float(id % 4096), float(id / 4096)) + 0.5), g = hash22(vec2(float(id / 4096), float(id % 4096)) * 1.7 + 9.0);
    gl_Position = vec4(2.0, 2.0, 0.0, 1.0); gl_PointSize = 1.0; vCol = vec3(0.0);
    float inside = 1.0 - uOut;

    if (id >= ${SEA + LANES}) { // THE VOICE: a jet out of the heart, straight up. (Another goes down, unseen from here)
      float z = 1.25 * h.x, late = z / 0.72, sung = heard(2.0, late);
      if (sung < 0.01) return;
      float tune = 0.4 * heard(1.0, late) + 0.3 * (heard(1.0, late + 0.06) + heard(1.0, max(late - 0.06, 0.0)));
      float a = g.x * 6.28318, w = sqrt(-2.0 * log(max(h.y, 1e-3))) * 0.5; // a dense core in a thin sheath
      float wide = 0.005 + 0.036 * z + 0.026 * sung * smoothstep(0.0, 0.2, z);
      vec3 p = vec3((tune - 0.42) * 0.62 * smoothstep(0.02, 0.50, z) + cos(a) * w * wide, sin(a) * w * wide, z);
      float below = id % 4 == 0 ? 1.0 : 0.0;     // from inside, the disc hides that one
      p.z *= 1.0 - 2.0 * below;
      float knot = sung * sung * (0.45 + 0.55 * smoothstep(0.9, 0.0, w));
      put(p, mix(warm(uKey), vec3(1.0, 0.96, 0.90), 0.45 * exp(-w * w * 4.0)) * knot * 2.1 * (1.0 - below * inside) * smoothstep(1.25, 0.70, z), g.y, step(0.993, g.y));
      return;
    }

    float r, th, lane = -1.0, bulge = 0.0, arm = 0.0;
    if (id < ${SEA}) { // two great arms, two lesser ones, a thin disc between, and the old heart
      vec2 e = hash22(vec2(float(id % 977), float(id / 977)) * 2.3 + 41.0);
      float pick = e.x, off = (g.x + g.y + fract(g.x * 53.0) - 1.5) / 1.5;
      if (pick < 0.13) { bulge = 1.0; r = 0.010 + 0.17 * h.x * h.x; th = e.y * 6.28318; }
      else if (pick < 0.80) {
        arm = 1.0; r = 0.06 + 1.04 * pow(h.x, 0.72);
        float which = floor(e.y * 2.0) * 2.0 + (pick < 0.60 ? 0.0 : 1.0);
        th = which * 1.5708 + WIND * r + off * (pick < 0.60 ? 0.40 : 0.30);
      } else { r = 0.05 + 1.05 * pow(h.x, 0.60); th = e.y * 6.28318; }
    } else { // the notes run along the arms, three to each
      lane = float(id % 12); r = 0.05 + 1.05 * h.x;
      th = (floor(lane / 3.0) + (mod(lane, 3.0) - 1.0) * 0.17) * 1.5708 + WIND * r + (g.y - 0.5) * (h.y - 0.5) * 0.24;
    }
    float home = r;
    r *= breath();
    vec2 p = vec2(cos(th), sin(th)) * r;
    p += silk(p, g, r) * (lane < 0.0 ? 1.0 : 0.45);
    vec2 q = p; p = turned(p); r = length(p);
    vec3 ring = rings(r);
    float z = surface(q, r, ring) + (h.x + g.y - 1.0) * (0.004 + 0.012 * r) + bulge * (fract(g.x * 91.0) - 0.5) * 0.11 * exp(-r * 14.0), lit, white = 0.0;
    float ember = 0.75 + 0.25 * sin(uTime * (0.7 + 1.6 * g.y) + h.y * 40.0) * uCalm; // in a hush they glimmer, each in its own time
    if (lane < 0.0) {
      float thrown = g.x > 0.70 ? ring.z * g.y * g.y * smoothstep(0.08, 0.34, r) : 0.0; // SNARE: spray, and it shines while it flies
      z += thrown * 0.22;
      float crest = clamp((bass(r) - 0.32) * 1.7, 0.0, 1.0); // BASS: the crests catch a little light
      lit = (0.050 + alight(home) * (0.20 + 0.40 * arm)) * ember * mix(1.0, 1.5, uCalm) + 0.50 * crest * crest + 2.7 * ring.x + 2.4 * thrown + 0.42 * bulge;
      white = clamp(0.45 * ring.x + 0.8 * thrown, 0.0, 0.7);
    } else {                                    // NOTES
      float run = heard(3.0 + mod(lane * 7.0, 12.0), home / 0.62);
      lit = 0.040 + 2.9 * run * run + 0.5 * ring.x; white = 0.65 * run;
      z += 0.016 * run;
    }
    lit *= mix(1.0, 0.75, uOut) * (0.25 + 0.75 * smoothstep(0.04, 0.22, r) + 0.15 * bulge);
    put(vec3(p, z), mix(mix(cool(uKey + 0.16 * r), gold(r), max(bulge, 0.8 * smoothstep(0.24, 0.05, r))), vec3(0.93, 0.96, 1.0), white) * lit, h.y, step(0.992, g.x) * step(lane, -0.5));
  }`;

  // what the song leaves behind. From inside it is dark matter that the rings light up; from
  // outside it is the galaxy
  const LEFT_VERT = `#version 300 es
  precision highp float;
  ${M.GLSL_LIB}
  ${GLSL_SPACE}
  ${GLSL_POINT}
  uniform sampler2D uStars;
  uniform float uOldest;
  void main() {
    ivec2 at = ivec2(gl_VertexID % ${DIM}, gl_VertexID / ${DIM});
    vec4 s = texelFetch(uStars, at, 0);         // when, angle, chord, kind + power
    float age = uNow - s.x;
    gl_Position = vec4(2.0, 2.0, 0.0, 1.0); gl_PointSize = 1.0; vCol = vec3(0.0);
    if (s.x < 0.0 || age < 0.0) return;
    vec2 h = hash22(vec2(at) + 0.5), g = hash22(vec2(at) * 1.7 + 9.0);
    float kind = floor(s.w), power = fract(s.w), home = radius(age);
    float r = home * breath(), th = s.y + WIND * home;
    vec2 p = vec2(cos(th), sin(th)) * r;
    p += silk(p, g, r);
    vec2 q = p; p = turned(p); r = length(p);
    vec3 ring = rings(r);
    float z = surface(q, r, ring) + (h.x + h.y - 1.0) * (0.004 + 0.014 * r);

    // born blue white, cooling through violet and rose to gold and ember, tinted by its chord
    float old = clamp((home - 0.04) / 0.96, 0.0, 1.0);
    vec3 own = mix(vec3(0.70, 0.88, 1.0), vec3(0.16, 0.42, 1.0), smoothstep(0.03, 0.22, old));
    own = mix(own, vec3(0.62, 0.20, 1.0), smoothstep(0.20, 0.42, old));
    own = mix(own, vec3(1.0, 0.24, 0.40), smoothstep(0.40, 0.66, old));
    own = mix(own, vec3(1.0, 0.56, 0.16), smoothstep(0.62, 0.90, old));
    own = mix(own, cool(s.z), 0.25);
    float lit = (0.16 + 0.70 * power) * (0.13 + 0.87 / (1.0 + age / 22.0)) * mix(0.16, 1.0, smoothstep(0.03, 0.16, r));
    if (kind == ${NOVA.toFixed(1)}) lit *= mix(0.30, 1.35, smoothstep(0.05, 0.35, r));
    lit *= smoothstep(uOldest, uOldest * 0.86, age);
    lit *= mix(0.22 + 0.85 * alight(home) + 2.6 * ring.x, 2.0 + 2.2 * ring.x, uOut);
    put(vec3(p, z), mix(mix(cool(uKey + 0.16 * r), own, uOut), vec3(1.0), 0.35 * min(ring.x, 1.0)) * lit, h.y, step(0.990, g.y));
  }`;

  // the glow in the water, and the heart: soft, so drawn small
  const GLOW_FRAG = M.FRAG_HEADER + M.GLSL_LIB + GLSL_SPACE + `
  uniform float uHeart, uLevel, uGrown, uFloor;
  void main() {
    vec2 s = (vUV * 2.0 - 1.0) * vec2(uAspect, 1.0) / uZoom;
    vec3 ray = normalize(uAhead + uRight * s.x + uUp * s.y), col = vec3(0.0);
    float t = (uFloor - uEye.z) / ray.z;
    if (t > 0.0) {
      vec2 p = (uEye + ray * t).xy / breath();
      float close = smoothstep(0.02, 0.22, t) * smoothstep(0.0, 0.05, abs(ray.z)), r = length(p);
      float c0 = cos(uSpin), s0 = sin(uSpin);
      vec2 q = mat2(c0, -s0, s0, c0) * p;       // as it lay before the disc turned
      float th = atan(q.y, q.x) - WIND * r;     // unwound, so the clouds lie along the arms
      vec2 along = vec2(cos(th), sin(th)) * (0.7 + 1.1 * r);
      float n = fbm(along * 2.1 + 3.0), m = fbm(q * 4.6 + n * 1.8 + uDrift);
      float cloud = smoothstep(0.30, 0.86, n * 0.62 + m * 0.62), edge = smoothstep(1.25, 0.55, r) * close;
      float crest = clamp((bass(r) - 0.32) * 1.7, 0.0, 1.0);
      // inside: nothing but the sound passing. Outside: the clouds show
      float curl = th + 0.10 * (n - 0.5), arms = 0.62 * pow(0.5 + 0.5 * cos(curl * 2.0), 3.0) + 0.38 * pow(0.5 + 0.5 * cos(curl * 4.0), 4.0);
      arms *= 1.0 - 0.75 * smoothstep(0.35, 0.95, cos((curl + 0.34) * 2.0)) * smoothstep(0.10, 0.25, r); // dust, along their inner edge
      vec3 sea = mix(cool(uKey + 0.16 * r), gold(r), smoothstep(0.26, 0.04, r)) * (0.35 + 0.65 * cloud);
      col += sea * edge * (0.006 + 0.30 * alight(r) * arms + 0.15 * crest * crest + 0.95 * rings(r).x + 0.30 * exp(-r * 9.0) * (0.4 + 0.6 * uLevel)) * (1.0 - uOut);
      vec3 tint = mix(vec3(0.10, 0.28, 0.95), vec3(0.62, 0.12, 0.80), smoothstep(0.08, 0.50, r));
      tint = mix(tint, vec3(0.95, 0.30, 0.14), smoothstep(0.45, 0.95, r));
      col += mix(tint, cool(uKey), 0.3) * edge * uGrown * uOut * (cloud * (0.12 + 0.55 * arms) + 0.16 * exp(-r * 2.2) + 0.7 * rings(r).x);
    }
    vec4 h = seen(vec3(0.0));
    if (h.w > 0.0) {
      vec2 d = (vUV * 2.0 - 1.0 - h.xy / h.w) * vec2(uAspect, 1.0) * h.w / uZoom;
      float r = length(d);
      col += mix(gold(0.02), vec3(1.0, 0.95, 0.90), 0.55) * (exp(-r * r * 3200.0) * 2.0 + exp(-r * 24.0) * 0.70 + exp(-r * 7.0) * 0.12) * uHeart;
    }
    fragColor = vec4(col, 1.0);
  }`;

  const FAR_VERT = `#version 300 es
  precision highp float;
  ${M.GLSL_LIB}
  ${GLSL_SPACE}
  uniform float uPx;
  out vec3 vCol;
  void main() { // the night behind it all: faint, still, and the same for every sound
    vec2 h = hash22(vec2(float(gl_VertexID), 5.1)), g = hash22(vec2(float(gl_VertexID), 77.7));
    float z = h.x * 2.0 - 1.0, a = h.y * 6.28318, r = sqrt(1.0 - z * z);
    vec4 v = seen(uEye + vec3(cos(a) * r, sin(a) * r, z) * 40.0);
    gl_Position = v.w > 0.0 ? v : vec4(2.0, 2.0, 0.0, 1.0);
    gl_PointSize = max(1.0, uPx * (0.8 + g.x));
    vCol = vec3(0.80, 0.86, 1.0) * (0.05 + 0.55 * g.x * g.x * g.x * g.x);
  }`;
  const COPY_FRAG = M.FRAG_HEADER + `
  uniform sampler2D uSrc;
  void main() { fragColor = texture(uSrc, vUV); }`;
  const SHOW_FRAG = M.FRAG_HEADER + M.GLSL_LIB + `
  uniform sampler2D uSrc, uBloom;
  void main() {
    vec3 col = texture(uSrc, vUV).rgb + texture(uBloom, vUV).rgb * 0.75;
    float d = length(vUV - 0.5);
    fragColor = vec4(aces(col * (1.0 - d * d * 0.5)), 1.0);
  }`;

  const ease = (dt, t) => 1 - Math.exp(-dt / t), mix = (a, b, x) => a + (b - a) * x;
  const clamp01 = x => Math.min(1, Math.max(0, x)), smooth = x => x * x * (3 - 2 * x);
  const bell = () => (Math.random() + Math.random() + Math.random() - 1.5) / 0.75; // about -1..1
  /** x follows its target as a heavy thing would: it gathers speed, and arrives without a stop */
  const heavy = (x, v = 0) => ({ x, v, go(to, t, dt) { const w = 2 / t; this.v += ((to - this.x) * w * w - 2 * w * this.v) * dt; return (this.x += this.v * dt); } });

  M.registerScene({
    name: 'first light · every song a galaxy',
    modes: ['music', 'ambient'],
    create(glc) {
      const gl = glc.gl;
      const pSea = glc.program(POINT_FRAG, SEA_VERT), pLeft = glc.program(POINT_FRAG, LEFT_VERT), pGlow = glc.program(GLOW_FRAG);
      const pFar = glc.program(POINT_FRAG, FAR_VERT), pCopy = glc.program(COPY_FRAG), pShow = glc.program(SHOW_FRAG);
      const bloom = M.makeBloom(glc, { div: 4, passes: 3 });
      const vao = gl.createVertexArray();
      let main = null, glow = null;

      function texture(w, h, inside, format, data, filter, wrap) {
        const tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, inside, w, h, 0, format, gl.FLOAT, data);
        for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter],
          [gl.TEXTURE_WRAP_S, wrap], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
        return tex;
      }
      const stars = new Float32Array(COUNT * 4).fill(-1), sound = new Float32Array(COLS * ROWS);
      const starTex = texture(DIM, DIM, gl.RGBA32F, gl.RGBA, stars, gl.NEAREST, gl.CLAMP_TO_EDGE);
      const soundTex = texture(COLS, ROWS, gl.R32F, gl.RED, sound, gl.getExtension('OES_texture_float_linear') ? gl.LINEAR : gl.NEAREST, gl.REPEAT);
      let head = 0, fresh = 0;                  // the next star, and how many are not uploaded yet
      let col = 0, due = 0;

      const hits = M.makeHits({ snare: 0.20, kick: 0.22 }), tension = M.makeTension();
      const waves = [], waveData = new Float32Array(WAVES * 4), owed = new Float32Array(12);
      const lane = new Float32Array(12), since = new Float32Array(12).fill(1), row = new Float32Array(ROWS);
      let now = 0, still = 0, clock = 0;        // the song's own clock stops in silence
      let reach = Math.log(1 + 40 / 12), spin = 0, drift = 0, key = 0.6, seaKey = 0.6, tune = 0.5, sung = 0, bass = 0;
      let kicks = 0, snares = 0, heart = 0.3, level = 0, energy = 0, grown = 0, crowd = 0, above = 0;
      let lift = 0.3, tight = 0, reachOut = 0.2, calm = 1, pulse = 0;

      function born(angle, kind, power, early) {
        const i = head * 4;
        stars[i] = Math.max(0, now - early);
        stars[i + 1] = angle;
        stars[i + 2] = key + (Math.random() - 0.5) * 0.05;
        stars[i + 3] = kind + Math.min(0.99, Math.max(0.02, power));
        head = (head + 1) % COUNT; fresh++;
      }
      /** how thickly to sow: a long song has to share the same number of stars */
      const sow = n => 3.6 * n / (1 + Math.min(now, KEEP) / 60);
      function stream(slot, rate, dt, each) { // so many a second, whatever the frame rate
        owed[slot] += sow(rate) * dt;
        for (; owed[slot] >= 1; owed[slot]--) each();
      }
      function launch(power, spray, speed) {
        if (waves.length === WAVES) waves.shift();
        waves.push({ r: 0.03, power, spray, speed });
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
        tune += ((at / sum - lo) / (hi - lo) - tune) * ease(dt, 0.15);
      }

      const trail = () => { const x = Math.random(); return x < 0.35 ? x * 0.12 : Math.pow(Math.random(), 1.6) * 1.1; };

      function listen(dt, ba) {
        const on = 1 - ba.quiet, beat = hits.now, QUARTER = Math.PI / 2;
        const mid = (ba.energy[3] + ba.energy[4] + ba.energy[5]) / 3; // how much there is where voices live
        // drums: one ring each. (And stars for the arms, kicks on one pair and snares the other)
        if (ba.lowTransient >= 0.4) {
          const p = ba.lowTransient, arm = (kicks++ % 2) * 2 * QUARTER;
          launch(mix(0.55, 1, beat.hit), 0, 1.15);
          for (let i = sow(560 * p); i > 0; i--) born(arm + bell() * 0.17, KICK, 0.30 + 0.6 * Math.random() * p, trail());
        } else if (beat.nudge) launch(0.28, 0, 1.05);
        if (ba.snareTransient) {
          const p = ba.snareTransient, arm = QUARTER + (snares++ % 2) * 2 * QUARTER;
          launch(p, 1, 1.45);
          for (let i = sow(520 * p); i > 0; i--) born(arm + bell() * 0.14, SNARE, 0.30 + 0.6 * Math.random() * p, trail());
        }
        // notes: only the clearest one or two of a moment, so that each can be followed
        let first = -1, second = -1;
        // (they must be pitched, which drums are not, and sound above the bass, which has its swell)
        const tonal = clamp01(((ba.tonal[2] + ba.tonal[3] + ba.tonal[4] + ba.tonal[5]) / 4 - 0.09) / 0.12) * clamp01((mid - 0.22) / 0.16);
        const struck = Math.max(ba.onset[3], ba.onset[4], ba.onset[5]);
        above = Math.max(above * Math.exp(-dt / 0.05), struck);
        for (let k = 0; k < 12; k++) {
          since[k] += dt;
          const hit = Math.max(ba.noteOnset[k], struck > 0.35 ? 0.8 * struck * Math.pow(ba.chroma[k], 3) : 0);
          if (hit * tonal * clamp01(above * 6) < 0.16 || since[k] < 0.09) continue;
          if (first < 0 || ba.chroma[k] > ba.chroma[first]) { second = first; first = k; }
          else if (second < 0 || ba.chroma[k] > ba.chroma[second]) second = k;
        }
        crowd *= Math.exp(-dt / 1.2);
        if (first >= 0) crowd += (1 - crowd) * 0.22;
        for (let k = 0; k < 12; k++) {
          const held = Math.pow(Math.max(0, (ba.chroma[k] - 0.55) / 0.45), 2) * tonal * ba.level * on;
          if (since[k] > 0.05) lane[k] *= Math.exp(-dt / 0.11);
          if (k === first || k === second) { lane[k] = k === first ? 1 : 0.62; since[k] = 0; }
          lane[k] = Math.max(lane[k], 0.42 * held * (1 - 0.85 * crowd)); // a held note glows, when little else is struck
          stream(k, 230 * held, dt, () => born((Math.floor((k * 7 % 12) / 3) + ((k * 7 % 12) % 3 - 1) * 0.17) * Math.PI / 2 + bell() * 0.03, NOTE, 0.25 + 0.5 * held, Math.random() * dt));
        }
        // the voice: what is sung is tonal, where drums and most of a bass are not
        const pure = clamp01(((ba.tonal[3] + ba.tonal[4] + ba.tonal[5]) / 3 - 0.13) / 0.12) * clamp01((mid - 0.25) / 0.13);
        const voice = clamp01(((ba.env[3] + ba.env[4] + ba.env[5]) / 3 - 0.32) / 0.34) * pure * clamp01(ba.level * 1.6) * on;
        sung += (voice - sung) * ease(dt, voice > sung ? 0.05 : 0.14);
        bass += (ba.low * on - bass) * ease(dt, ba.low > bass ? 0.09 : 0.22);
        if (tension.drop) {
          for (let i = 11000 * tension.drop; i > 0; i--) born(Math.random() * 2 * Math.PI, NOVA, 0.4 + 0.55 * Math.random(), Math.random() * 0.22);
          launch(1.7 * tension.drop, 1, 0.85);
          heart = 2.4;
        }
      }

      /** the sound of the last seconds, written at a fixed rate whatever the refresh rate */
      function record(dt) {
        due += dt * RATE;
        row[0] = bass; row[1] = tune; row[2] = sung; row.set(lane, 3);
        for (let n = Math.min(COLS, Math.floor(due)); n > 0; n--) { col = (col + 1) % COLS; for (let r = 0; r < ROWS; r++) sound[r * COLS + col] = row[r]; }
        due -= Math.floor(due);
        for (let r = 0; r < ROWS; r++) sound[r * COLS + (col + 1) % COLS] = row[r];
      }

      const cam = { r: heavy(0.17), h: heavy(0.075), out: heavy(0), ground: heavy(0), turn: heavy(0.05), aside: heavy(0.28), bank: heavy(0), zoom: heavy(1.35) };
      let eye = [0, -1, 1], ahead = [0, 1, 0], right = [1, 0, 0], up = [0, 0, 1];
      let out = 0, zoom = 1.35, floor = 0, fall = 0, fallV = 0, seen = 0, glimpse = 0, full = 0;
      const hillAt = (x, y) => HILLS.reduce((z, h) => z + h[0] * Math.sin(x * h[1] + y * h[2] + h[3]), 0);

      function look(dt, ba) {
        // looking back: when it falls quiet, after a big passage, or failing that in some
        // calmer moment: not every song has one, and many are never heard to the end
        seen += dt; full = Math.max(full * Math.exp(-dt / 9), lift);
        if (glimpse > 0) glimpse -= dt;
        else if (now > 50 && tight < 0.4 && (seen > 70 && full > 0.72 && ba.lift < 0.45 || seen > 105 && ba.lift < 0.60 || seen > 150)) { glimpse = 9; seen = 0; }
        const back = still > 1.3 && now > 8 || glimpse > 0;
        out = clamp01(cam.out.go(back ? 1 : 0, back ? 3.6 : 3.0, dt));

        // gravity, and the burst that ends it
        const pull = smooth(clamp01((tight - 0.30) / 0.45)) * (1 - clamp01((still - 1.3) / 1.0));
        if (tension.drop) fallV = -9 * tension.drop;
        const w = pull > fall ? 1.3 : 4.2;
        fallV += ((pull - fall) * w * w - 2 * 0.55 * w * fallV) * dt;
        fall = Math.max(-0.6, Math.min(1, fall + fallV * dt));

        // low among the stars; higher and further out as the passage fills
        const high = smooth(clamp01((lift - 0.50) / 0.42)) * (1 - tight);
        const r = cam.r.go(mix(0.34, mix(mix(0.62, 0.50, calm), 0.92, high), smooth(grown)) - 0.10 * Math.min(0, fall), 2.6, dt);
        const h = cam.h.go(mix(mix(0.145, 0.095, calm), 0.38, high) + 0.10 * Math.max(0, -fall), 2.8, dt);
        const c = Math.cos(-spin), sn = Math.sin(-spin), low = sound[(col - Math.round(Math.min(4, r / 0.42) * RATE) + COLS * 4) % COLS];
        floor = hillAt(sn * r, -c * r) + (low - 0.30) * 0.190;   // the swell under you, right now
        const ground = cam.ground.go(floor * 0.85, 0.55, dt);
        const aside = cam.aside.go(mix(0.20, 0.12, high) + 0.08 * Math.sin(clock * 0.11), 3, dt);
        const bank = cam.bank.go(0.05 * Math.sin(clock * 0.17) + 0.5 * (cam.turn.x - 0.10), 1.6, dt);
        zoom = mix(cam.zoom.go(mix(1.30, 1.18, high), 3, dt), 1.75, smooth(out));

        const k = smooth(out), far = 1.86, tip = 1.16;
        const near = [0, -r, h + ground], away = [0.25 * Math.sin(clock * 0.05), -Math.cos(tip) * far, Math.sin(tip) * far];
        eye = near.map((x, i) => mix(x, away[i], k));
        const at = [mix(-aside, 0, k), 0, mix(mix(0.125, 0.07, high) + ground * 0.4, 0, k)], v = eye.map((e, i) => at[i] - e), len = Math.hypot(...v);
        ahead = v.map(x => x / len);
        const f = Math.hypot(ahead[0], ahead[1]) || 1e-4;
        const r0 = [ahead[1] / f, -ahead[0] / f, 0], u0 = [r0[1] * ahead[2], -r0[0] * ahead[2], r0[0] * ahead[1] - r0[1] * ahead[0]];
        const cb = Math.cos(bank * (1 - k)), sb = Math.sin(bank * (1 - k));
        right = r0.map((x, i) => x * cb + u0[i] * sb); up = u0.map((x, i) => x * cb - r0[i] * sb);
      }

      function set(prog) {
        return prog.use().f('uNow', now).f('uReach', reach).f('uSpin', spin).f('uKey', seaKey).fv('uWave', waveData).f('uHead', col + due + 0.5)
          .f('uOut', smooth(out)).f('uFall', fall).f('uTime', clock).f('uDrift', drift).f('uAlight', reachOut).f('uCalm', calm).f('uBeat', pulse)
          .v3('uEye', ...eye).v3('uAhead', ...ahead).v3('uRight', ...right).v3('uUp', ...up)
          .f('uZoom', zoom).f('uAspect', glc.width / glc.height).f('uPx', Math.max(1, glc.height / 900) * 1.45).tex('uSound', soundTex, 3);
      }

      return {
        resize(w, h) {
          const sw = Math.ceil(w / 3), sh = Math.ceil(h / 3);
          if (!main) { main = glc.target(w, h); glow = glc.target(sw, sh); } else { main.resize(w, h); glow.resize(sw, sh); }
          bloom.resize(w, h);
        },
        update(dt, audio) {
          dt = Math.min(dt, 0.05);
          const ba = audio.bands, run = 1 - ba.quiet;
          hits.update(dt, ba);
          tension.update(dt, ba, hits.now.hit);
          // real silence, heard at once
          const pcm = audio.engine.timeData;
          let loud = 0;
          if (pcm) for (let i = pcm.length - 1024; i < pcm.length; i += 4) loud = Math.max(loud, Math.abs(pcm[i]));
          still = loud < 0.0025 ? still + dt : 0;
          clock += dt; now += dt * run;                          // time stands still in silence
          reach += (Math.log(1 + Math.min(KEEP, Math.max(40, now)) / 12) - reach) * ease(dt, 1.0);
          grown += (clamp01(now / 16) - grown) * ease(dt, 1.5);

          key = M.chromaHue(ba.chroma, key, dt * ba.tone * 1.6);
          let step = key - seaKey;
          if (step > 0.5) step -= 1; else if (step < -0.5) step += 1;
          seaKey += step * ease(dt, 2.5);
          melody(dt, ba);
          level += (ba.level * run - level) * ease(dt, 0.12);
          energy += (ba.level * run - energy) * ease(dt, 2.5);
          tight += (tension.tight - tight) * ease(dt, tension.tight > tight ? 0.6 : 0.3);
          lift += (ba.lift - lift) * ease(dt, 1.5);
          // the energy of the passage: how loud, how full and how busy it is, over some seconds
          const vigour = clamp01(0.45 * ba.level + 0.35 * ba.lift + 0.20 * ba.busy) * (1 - 0.55 * tension.tight) * run;
          const spread = 0.16 + 1.10 * smooth(clamp01((vigour - 0.16) / 0.66));
          reachOut += (spread - reachOut) * ease(dt, spread > reachOut ? 1.8 : 4.5);
          calm += (1 - smooth(clamp01((reachOut - 0.25) / 0.55)) - calm) * ease(dt, 1.0);
          const beat = 0.24 + 0.35 * level + 1.05 * hits.beat;   // the heart beats, and a ring leaves it
          heart += (beat - heart) * ease(dt, beat > heart ? 0.025 : 0.15);
          pulse += (hits.beat - pulse) * ease(dt, hits.beat > pulse ? 0.03 : 0.12);
          drift += dt * (0.02 + 0.03 * energy);
          // the turning belongs to the passage, not to any one sound
          spin = (spin + dt * Math.max(0, cam.turn.go((0.030 + 0.10 * energy + 0.06 * lift) * (1 - 0.6 * tight) * run + 0.22 * Math.max(0, -fall), 1.4, dt))) % (2 * Math.PI);

          for (const w of waves) { w.r += w.speed * dt; w.power *= Math.exp(-dt / 0.9); }
          while (waves.length && waves[0].r > 2.6) waves.shift();
          listen(dt, ba);
          record(dt);
          waveData.fill(0);
          for (let i = 0; i < WAVES; i++) waveData[i * 4 + 3] = 1;
          waves.forEach((w, i) => waveData.set([w.r, w.power, w.spray, w.speed], i * 4));
          look(dt, ba);
        },
        render(target) {
          gl.activeTexture(gl.TEXTURE3);
          gl.bindTexture(gl.TEXTURE_2D, soundTex);
          gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, COLS, ROWS, gl.RED, gl.FLOAT, sound);
          if (fresh) { // only the rows with new stars in them
            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, starTex);
            const rows = Math.min(DIM, Math.ceil(fresh / DIM) + 1), last = Math.floor(((head - 1 + COUNT) % COUNT) / DIM);
            for (let i = 0; i < rows; i++) {
              const y = (last - i + DIM) % DIM;
              gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, DIM, 1, gl.RGBA, gl.FLOAT, stars, y * DIM * 4);
            }
            fresh = 0;
          }
          set(pGlow).f('uHeart', heart).f('uLevel', level).f('uGrown', grown).f('uFloor', floor * 0.6 * (1 - smooth(out)));
          glc.draw(pGlow, glow);
          pCopy.use().tex('uSrc', glow.tex, 0);
          glc.draw(pCopy, main);

          gl.enable(gl.BLEND);
          gl.blendFunc(gl.ONE, gl.ONE);
          gl.bindVertexArray(vao);
          set(pFar).bind();
          gl.drawArrays(gl.POINTS, 0, 3000);
          set(pSea).bind();
          gl.drawArrays(gl.POINTS, 0, SEA + LANES + RIBBON);
          const oldest = stars[(head * 4 + 4) % (COUNT * 4)];
          set(pLeft).f('uOldest', Math.min(KEEP * 1.25, oldest >= 0 ? now - oldest : 1e6)).tex('uStars', starTex, 0).bind();
          gl.drawArrays(gl.POINTS, 0, COUNT);
          gl.disable(gl.BLEND);

          bloom.render(main.tex, glc.width, glc.height, 0.60);
          pShow.use().tex('uSrc', main.tex, 0).tex('uBloom', bloom.tex, 1);
          glc.draw(pShow, target);
        },
        dispose() {
          for (const p of [pSea, pLeft, pGlow, pFar, pCopy, pShow]) p.dispose();
          if (main) { main.dispose(); glow.dispose(); }
          bloom.dispose();
          gl.deleteTexture(starTex);
          gl.deleteTexture(soundTex);
          gl.deleteVertexArray(vao);
        },
      };
    },
  });
})();
