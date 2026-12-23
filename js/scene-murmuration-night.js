/* ORPHIC scene — MURMURATION III · black water
 *
 * A flock at night over still water, lit only by itself. Birds are nearly invisible until
 * they turn; a turn shows the bright side of the wing. (Dunlin really do this: dark backs,
 * white bellies, and a flash that races through the flock as it banks.)
 *
 * THE RULE: the music never pushes a bird. It lights them, and it flies the leaders.
 * Birds follow their leader's path, each a little later than the one ahead, so whatever
 * a leader does travels down the body by itself:
 *   kick     a blaze from the front edge to the tail, and everyone surges along the path
 *   snare    the leader whips aside: the bend, and a pale flash from the tail, run through
 *   voice    the leader climbs and dips with the tune, and the ribbon keeps its shape
 *   notes    a bright thread down the body, each register in its own lane across it
 *   hats     sparks on single birds along the edges
 *   bass     slow swells of light, and rings on the water
 *   fullness one ribbon out over the water, or several streams circling over your head
 *   holding back, and the drop   it winds into a dark ball, then bursts into streams
 *   silence  it comes down until it nearly meets its own reflection
 */
(function () {
  'use strict';
  const M = window.ORPHIC;
  const BIRDS = 260000, STREAMS = 4;
  const PATH = 256;         // samples along a leader's recent path
  const HEARD = 256, ROWS = 10, TICK = 0.01; // the last 2.5 s of light: eight bands, kick, snare
  const EYE = 5;            // m above the water
  const RINGS = 5;

  const NOISE3 = `
  uvec3 mixed(uvec3 v) {
    v = v * 1664525u + 1013904223u;
    v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
    v ^= v >> 16u;
    v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
    return v;
  }
  vec3 cell(ivec3 p) { return vec3(mixed(uvec3(p + 4096)) >> 8u) / 16777215.0; }
  vec3 swirl(vec3 p) { // three smooth random fields at once, each -1..1
    vec3 i = floor(p), f = p - i, u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    ivec3 c = ivec3(i);
    vec3 a = mix(mix(cell(c), cell(c + ivec3(1, 0, 0)), u.x), mix(cell(c + ivec3(0, 1, 0)), cell(c + ivec3(1, 1, 0)), u.x), u.y);
    vec3 b = mix(mix(cell(c + ivec3(0, 0, 1)), cell(c + ivec3(1, 0, 1)), u.x), mix(cell(c + ivec3(0, 1, 1)), cell(c + ivec3(1, 1, 1)), u.x), u.y);
    return mix(a, b, u.z) * 2.0 - 1.0;
  }`;

  const BIRD_VERT = `#version 300 es
  precision highp float;
  precision highp int;
  precision highp sampler2D;
  uniform sampler2D uPath;          // one row per leader: where it was, newest first; w = its bank
  uniform sampler2D uHeard;         // one row per sound: how bright it was, newest first
  uniform vec3 uRight, uUp, uFwd, uEye;
  uniform float uBeat, uNote, uLane;
  uniform vec3 uInk[6];             // low, middle and high notes; the beat; its answer; the body at rest
  uniform float uAspect, uPx, uZoom, uRadius, uTurn, uTime, uLoose, uRest, uSwell, uSpark, uFlip, uGain, uRound;
  flat out vec4 vBird;
  flat out vec3 vLight;
  ${NOISE3}
  vec4 along(int k, float s) {
    float x = clamp(s, 0.0, 0.9999) * ${PATH - 1}.0; int i = int(x);
    return mix(texelFetch(uPath, ivec2(i, k), 0), texelFetch(uPath, ivec2(i + 1, k), 0), x - float(i));
  }
  float heard(int row, float ago) { // seconds ago
    float x = clamp(ago / ${TICK}, 0.0, ${HEARD - 2}.0); int i = int(x);
    return mix(texelFetch(uHeard, ivec2(i, row), 0).r, texelFetch(uHeard, ivec2(i + 1, row), 0).r, x - float(i));
  }
  void main() {
    uint id = uint(gl_VertexID);
    vec3 h = vec3(mixed(uvec3(id, id * 7u + 3u, 11u)) >> 8u) / 16777215.0, g = vec3(mixed(uvec3(id, 5u, id * 3u + 1u)) >> 8u) / 16777215.0;
    vec3 e = vec3(mixed(uvec3(id * 3u + 7u, id, 23u)) >> 8u) / 16777215.0;
    float pick = fract(float(id) * 0.61803); int k = pick < 0.12 ? 0 : pick < 0.32 ? 1 : pick < 0.62 ? 2 : 3; // (the wide rings need more)
    float girth = mix(1.0, 0.62 + 0.18 * float(k), uRound);

    // its place: how far behind the leader, and where across the body
    float s = mix(h.x, 0.5 * (h.x + h.y), 0.6);
    float full = pow(smoothstep(-0.03, 0.30, s), 0.7) * pow(1.0 - smoothstep(0.45, 1.05, s), 0.8);
    full *= 0.85 + 0.5 * swirl(vec3(s * 4.0 - uTurn * 0.25, 3.7 + float(k), uTurn * 0.09)).x;
    float r = sqrt(h.z), a = g.x * 6.28318;
    vec2 q = vec2(cos(a), sin(a)) * r;

    vec4 here = along(k, s), ahead = along(k, s - 0.02), behind = along(k, s + 0.02);
    vec3 dir = normalize(ahead.xyz - behind.xyz + vec3(1e-4, 0.0, 0.0));
    vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), dir)), top = cross(dir, side);
    float roll = here.w + 0.9 * sin(s * 5.0 - uTurn * 0.35 + float(k) * 1.7);  // the ribbon twists slowly
    vec3 across = side * cos(roll) + top * sin(roll), over = top * cos(roll) - side * sin(roll);
    vec3 p = here.xyz + uRadius * girth * full * (across * q.x * 1.35 + over * q.y * 0.42);

    // slow swirls fold it
    vec3 c = vec3(s * 3.6 - uTurn * 0.10 + float(k) * 5.0, q * 0.7);
    vec3 big = swirl(c + vec3(0.0, 0.0, uTurn * 0.15)), small = swirl(c * vec3(2.4, 2.1, 2.1) + vec3(9.0 - uTurn * 0.12, uTurn * 0.19, 4.0));
    p += uRadius * girth * uLoose * (big * vec3(0.95, 0.75, 0.95) + small * 0.24);
    p += (g + h.zxy + e - 1.5) * uRadius * girth * mix(0.10, 0.42, s * s);

    // ---- light: which birds are turning, and what they turned for ----
    float face = 0.5 + 0.5 * sin(6.0 * swirl(c * 1.3 + vec3(uTurn * 0.2, 7.0, 1.0)).y + 2.0 * roll); // bright side to you, or not
    float shy = 0.7 + 0.6 * g.z, lead = 0.05 * q.x;  // (no front is ruler straight)
    float front = clamp(s + lead + 0.06 * (e.x - 0.5), 0.0, 1.0), rear = clamp(1.0 - s + lead + 0.06 * (e.x - 0.5), 0.0, 1.0);
    float kick = heard(8, 0.40 * front * front) * (1.15 - 0.55 * front), snare = heard(9, 0.36 * rear * rear) * (1.15 - 0.55 * rear);
    // a lane each across the body, low to high. In a thin passage the lanes widen, so a lone note has birds to light
    vec3 tones = vec3(0.0);
    float l = (q.x * 0.5 + 0.5) * 7.0, ago = s * 1.3 + 0.03 * e.y;
    for (int i = 0; i < 7; i++) {
      float n = heard(i + 1, ago); if (n < 0.01) continue;
      float x = (l - float(i) - 0.5) / uLane;
      tones += (i < 3 ? mix(uInk[0], uInk[1], float(i) / 3.0) : mix(uInk[1], uInk[2], float(i - 2) / 4.0)) * n * exp(-x * x);
    }
    float edge = smoothstep(0.75, 1.0, abs(q.x)), tick = fract(sin(float(id % 9973u) * 12.9898 + floor(uTime * 20.0) * 78.233) * 43758.5453);

    vec3 light = mix(uInk[5], mix(uInk[0], uInk[1], smoothstep(0.35, 0.95, face)), 0.65) * uRest
               * (0.35 + 0.95 * face * face) * (0.75 + 0.45 * uSwell * sin(s * 9.0 - uTurn * 1.8));
    tones /= 1.0 + 0.7 * max(tones.r, max(tones.g, tones.b));
    light += tones * (0.35 + 0.65 * face) * uNote;
    light += uInk[3] * kick * (0.35 + 0.65 * face) * uBeat;
    light += uInk[4] * snare * (0.35 + 0.65 * (1.0 - face)) * uBeat * 0.9;
    light += uInk[2] * uSpark * edge * step(0.90, tick) * 2.2;
    light *= shy;

    p.y = max(p.y, 0.6 + e.y);                       // nobody gets wet
    p.y *= uFlip;
    vec3 v = p - uEye; v = vec3(dot(v, uRight), dot(v, uUp), dot(v, uFwd));
    if (v.z < 2.0) { gl_Position = vec4(9.0, 9.0, 0.0, 1.0); gl_PointSize = 1.0; vBird = vec4(1.0, 0.0, 1.0, 1.0); vLight = vec3(0.0); return; }
    gl_Position = vec4(v.x * uZoom / uAspect, v.y * uZoom, 0.0, v.z);
    float px = uPx * uZoom * 0.5 * 0.40 * (0.8 + 0.4 * g.y) / v.z, shown = 1.0;
    if (px < 1.7) { shown = px * px / 2.89; px = 1.7; }
    gl_PointSize = px;
    vec3 fly = dir + 0.5 * small + 0.2 * big; fly.y *= uFlip;
    vec2 to = vec2(dot(fly, uRight), dot(fly, uUp)) + 1e-4;
    float flap = 0.62 + 0.38 * sin(uTime * (9.0 + 5.0 * g.z) + 40.0 * g.x);
    vBird = vec4(normalize(to), mix(0.35, 1.0, flap), 2.2 / px);
    vLight = light * shown * uGain * smoothstep(2.0, 9.0, v.z) * mix(1.0, exp(-max(v.z - 30.0, 0.0) / 160.0), 0.7);
  }`;

  const BIRD_FRAG = `#version 300 es
  precision highp float;
  flat in vec4 vBird;
  flat in vec3 vLight;
  out vec4 fragColor;
  float seg(vec2 p, vec2 a, vec2 b) { vec2 q = p - a, d = b - a; return length(q - d * clamp(dot(q, d) / dot(d, d), 0.0, 1.0)); }
  void main() {
    vec2 q = (gl_PointCoord - 0.5) * vec2(2.0, -2.0);
    q = vec2(q.x * vBird.x + q.y * vBird.y, abs(q.y * vBird.x - q.x * vBird.y));
    float soft = vBird.w;
    float wing = seg(q, vec2(0.12, 0.0), vec2(-0.16, 0.84 * vBird.z)) - mix(0.17, 0.04, q.y);
    float body = seg(q, vec2(0.42, 0.0), vec2(-0.45, 0.0)) - 0.10;
    fragColor = vec4(vLight * (1.0 - smoothstep(-0.5 * soft, 0.5 * soft, min(wing, body))), 1.0);
  }`;

  const SHOW_FRAG = M.FRAG_HEADER + M.GLSL_LIB + `
  uniform sampler2D uSrc, uMirror, uBloom, uHalo;
  uniform vec3 uRight, uUp, uFwd, uAir;
  uniform vec4 uRings[${RINGS}];    // where on the water, how far out, how strong
  uniform vec2 uRes;
  uniform float uAspect, uZoom, uTime, uGlow, uAhead;
  void main() {
    vec2 q = (vUV * 2.0 - 1.0) * vec2(uAspect, 1.0) / uZoom;
    vec3 d = normalize(uFwd + uRight * q.x + uUp * q.y);
    vec3 col = texture(uSrc, vUV).rgb + texture(uBloom, vUV).rgb * 0.50 + texture(uHalo, vUV).rgb * 0.45;
    float up = abs(d.y);
    vec3 air = uAir * 1.7 * (0.9 + 5.0 * exp(-up * 6.0) * (0.45 + uGlow) + 1.2 * exp(-up * 1.8)); // the air over the water holds a little of the light
    if (d.y < 0.0) {
      float t = ${EYE}.0 / max(-d.y, 1e-3);
      vec2 w = d.xz * t + vec2(0.0, uAhead);
      float far = exp(-t / 150.0);
      vec2 n = (vec2(vnoise(w * vec2(0.30, 0.9) + uTime * 0.22), vnoise(w * vec2(0.26, 1.1) - uTime * 0.19 + 40.0)) - 0.5) * 0.010;
      for (int i = 0; i < ${RINGS}; i++) {
        vec4 r = uRings[i];
        if (r.w <= 0.001) continue;
        vec2 o = w - r.xy; float l = length(o) + 1e-3, x = (l - r.z) / (1.2 + 0.10 * r.z);
        n += o / l * r.w * 0.030 * sin(x * 3.2) * exp(-x * x);
      }
      n *= far;
      vec3 m = vec3(0.0); float sum = 0.0;
      for (int i = -3; i <= 3; i++) { // the reflection is drawn out towards you
        float f = float(i), g = exp(-f * f * 0.22);
        m += g * (texture(uMirror, vUV + n + vec2(0.0, f * 0.0032)).rgb); sum += g;
      }
      float graze = pow(1.0 - min(up, 1.0), 4.0);
      col += m / sum * mix(0.35, 0.80, graze) + air * mix(0.25, 0.85, graze);
      col += uAir * length(n) * 60.0 * (0.2 + uGlow);
    } else {
      col += air;
    }
    // bright light keeps its colour, and only the very brightest goes pale
    float m = max(col.r, max(col.g, col.b)) + 1e-4;
    col = mix(col / m, vec3(1.0), 0.40 * smoothstep(1.2, 6.0, m)) * (1.0 - exp(-1.25 * m));
    vec2 v = vUV - 0.5;
    col *= 1.0 - 0.5 * dot(v, v);
    col += (hash12(vUV * uRes) - 0.5) / 200.0;
    fragColor = vec4(col, 1.0);
  }`;

  // Plumages, chosen by the mood of the music: major, bright, driving (0..1).
  // Low, middle and high notes; the beat; its answer; the body at rest; the air
  const FEATHERS = [
    { name: 'starling',   mood: [0.45, 0.42, 0.45], ink: ['4a2cf0', '12a89a', 'b4f07a', 'ff9a48', 'd8a8ff', '2a3c78', '0a1024'] },
    { name: 'kingfisher', mood: [0.80, 0.52, 0.55], ink: ['0c4cff', '10c4e4', 'c4fff2', 'ff7030', 'ffd49a', '1c4c7c', '061222'] },
    { name: 'flamingo',   mood: [0.70, 0.46, 0.68], ink: ['6a3cc8', 'e8709c', 'ffcdb0', 'ffc070', 'f2a0c4', '4a3468', '16081c'] },
    { name: 'firebird',   mood: [0.38, 0.38, 0.75], ink: ['b0183c', 'ff5c20', 'ffd868', 'ffc458', '6ab8ff', '5c2430', '180a0c'] },
    { name: 'peacock',    mood: [0.58, 0.58, 0.45], ink: ['1840d8', '08b88c', 'e8d868', 'b070ff', 'a8ffd0', '185058', '04141a'] },
    { name: 'barn owl',   mood: [0.60, 0.40, 0.18], ink: ['4c64b8', 'a8c0f0', 'fff0d8', 'ffb870', 'b8ccff', '3c4870', '0a0e1a'] },
  ];
  const rgb = h => [0, 2, 4].map(i => Math.pow(parseInt(h.slice(i, i + 2), 16) / 255, 1.8)); // (to light, not paint)
  for (const f of FEATHERS) f.flat = new Float32Array(f.ink.flatMap(rgb));

  const ease = (dt, t) => 1 - Math.exp(-dt / t), mix = (a, b, x) => a + (b - a) * x;
  const clamp01 = x => Math.min(1, Math.max(0, x)), smooth = x => x * x * (3 - 2 * x);
  const heavy = (x, v = 0) => ({ x, v, go(to, t, dt) { const w = 2 / t; this.v += ((to - this.x) * w * w - 2 * w * this.v) * dt; return (this.x += this.v * dt); } });
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

  M.registerScene({
    name: 'murmuration III · black water',
    modes: ['music', 'ambient'],
    create(glc) {
      const gl = glc.gl;
      const pBird = glc.program(BIRD_FRAG, BIRD_VERT), pShow = glc.program(SHOW_FRAG);
      const vao = gl.createVertexArray();
      const bloom = M.makeBloom(glc, { div: 4, passes: 3 }), halo = M.makeBloom(glc, { div: 14, passes: 4 });
      let main = null, mirror = null;
      const table = (w, h, inner, fmt) => {
        const t = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, t);
        for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.NEAREST);
        for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE);
        gl.texImage2D(gl.TEXTURE_2D, 0, inner, w, h, 0, fmt, gl.FLOAT, null);
        return t;
      };
      const pathTex = table(PATH, STREAMS, gl.RGBA32F, gl.RGBA), heardTex = table(HEARD, ROWS, gl.R32F, gl.RED);
      const pathData = new Float32Array(PATH * STREAMS * 4), heard = new Float32Array(HEARD * ROWS), glow = new Float32Array(ROWS);

      // ---- the flight. Its clock is its own: when the flock surges, that clock runs faster ----
      const KEEP = 700, STEP = 0.02, trails = new Float32Array(KEEP * STREAMS * 4);
      let wide = 0.2, head = 0, owed = 0, phase = Math.random() * 6, turn = Math.random() * 50, now = 0;
      const eye = heavy(0), split = heavy(0), tight = heavy(0), low = heavy(0), tune = heavy(0), size = heavy(7), whipX = heavy(0), whipY = heavy(0);
      const yaw = heavy(0), pitch = heavy(0.13), zoom = heavy(1.62), gaze = heavy(0), gather = heavy(0), glide = heavy(0);
      const banks = Array.from({ length: STREAMS }, () => heavy(0)), was = Array.from({ length: STREAMS }, () => null);
      const want = { eye: 0, gaze: 0, split: 0, tight: 0, low: 0, tune: 0, rate: 0.6 };
      let length = 8, longer = 8;

      function fly(dt) {
        phase += dt * 0.42 * (1 + 1.1 * tight.x);
        tune.go(want.tune, 0.5, dt); whipX.go(0, 1.1, dt); whipY.go(0, 1.1, dt);
        head = (head + 1) % KEEP;
        const E = eye.x, S = split.x, T = 1 - 0.25 * tight.x, L = low.x;
        for (let k = 0; k < STREAMS; k++) {
          const f = phase + S * (k * 2 * Math.PI / STREAMS + 0.25 * Math.sin(phase * 0.31 + k)), odd = k % 2 ? 1 : -1;
          // out over the water
          const ax = 34 * T * (0.85 * Math.sin(f) + 0.30 * Math.sin(2.17 * f + 1.3));
          const ay = mix(21, 6.5, L) + 9 * T * (1 - 0.8 * L) * (0.7 * Math.sin(1.63 * f + 0.6) + 0.35 * Math.sin(2.9 * f)) + S * odd * 4;
          const az = 66 + 17 * T * (0.8 * Math.cos(0.83 * f) + 0.3 * Math.sin(1.9 * f + 2));
          // a great turning funnel that stands on the water: narrow at its foot, and its top sweeps over you
          const lvl = k / (STREAMS - 1), g = phase * 1.15 + k * 2.4;
          const R = (8 + 27 * Math.pow(lvl, 0.9) + 1.5 * Math.sin(1.7 * phase + k * 2)) * T;
          const bx = R * 1.15 * Math.cos(g) + 5 * Math.sin(0.5 * phase + 1.6 * lvl), by = 7 + 29 * lvl + 2.2 * Math.sin(g + 0.6 * phase + k), bz = 68 - 6 * wide + R * Math.sin(g);
          const x = mix(ax, bx, E) + whipX.x * (1 - 0.3 * E), y = mix(ay, by, E) + (tune.x + whipY.x) * (1 - 0.6 * L) * (1 - 0.45 * E), z = mix(az, bz, E);
          let bank = 0;
          if (was[k]) {
            const to = Math.atan2(x - was[k][0], z - was[k][2]);
            let d = to - was[k][3]; d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI;
            bank = banks[k].go(Math.max(-1.1, Math.min(1.1, d / dt * 0.7)), 0.7, dt);
            was[k] = [x, y, z, to];
          } else was[k] = [x, y, z, 0];
          trails.set([x, y, z, bank], (k * KEEP + head) * 4);
        }
      }
      for (let i = 0; i < KEEP; i++) fly(STEP);

      const mid = [0, 21, 66], seen = [0, 21, 66];
      function layPaths() {
        const span = length / STEP / (PATH - 1), part = owed / STEP;
        mid.fill(0);
        for (let k = 0; k < STREAMS; k++) for (let j = 0; j < PATH; j++) {
          const b = Math.min(KEEP - 3, j * span + 1 - part), i = Math.floor(b), f = b - i; // (between steps, so it never judders)
          const p = (k * KEEP + (head - i + KEEP) % KEEP) * 4, n = (k * KEEP + (head - i - 1 + KEEP) % KEEP) * 4, o = (k * PATH + j) * 4;
          for (let c = 0; c < 4; c++) pathData[o + c] = trails[p + c] * (1 - f) + trails[n + c] * f;
          for (let c = 0; c < 3; c++) mid[c] += pathData[o + c] / (PATH * STREAMS);
        }
        // holding back, everyone winds in towards the middle; let go, and they are flung out to where they were going
        const g = clamp01(gather.x), hold = 1 - 0.84 * g;
        for (let o = 0; o < pathData.length; o += 4) for (let c = 0; c < 3; c++) pathData[o + c] = mid[c] + (pathData[o + c] - mid[c]) * hold;
        const down = low.x; // in a real silence it sinks until it nearly meets its reflection
        if (down > 0.001) for (let o = 1; o < pathData.length; o += 4) pathData[o] = mix(pathData[o], 2.5 + 0.22 * pathData[o], down);
      }

      let R = [1, 0, 0], U = [0, 1, 0], F = [0, 0, 1];
      function watch(dt) {
        for (let c = 0; c < 3; c++) seen[c] += (mid[c] - seen[c]) * ease(dt, 0.5);
        const E = eye.x;
        const a = yaw.go((1 - 0.8 * E) * 0.6 * Math.atan2(seen[0], seen[2]), 1.8, dt);
        const p = pitch.go(mix(mix(0.07 + 0.30 * Math.max(0, Math.atan2(seen[1] - EYE, seen[2]) - 0.30), 0.17, E), 1.02, gaze.x), 0.8, dt);
        zoom.go(mix(mix(1.62, 1.30, E), 1.10, gaze.x), 0.8, dt);
        F = [Math.sin(a) * Math.cos(p), Math.sin(p), Math.cos(a) * Math.cos(p)];
        R = [Math.cos(a), 0, -Math.sin(a)];
        U = cross(F, R);
      }
      for (let i = 0; i < 200; i++) { layPaths(); watch(0.05); }

      // ---- the music ----
      const hits = M.makeHits(), tension = M.makeTension(), rings = [];
      let still = 0, push = 0, surge = 0, pitchOf = 0.5, side = 1, swell = 0, rest = 0.3, spark = 0, ticks = 0, sectionAge = 0, ringAge = 9, gazeAge = 0, tightAge = 0, plucked = 0, alone = 0, beatAge = 0, crowd = 0;
      let plume = Math.floor(Math.random() * FEATHERS.length), before = plume, blend = 1, plumeAge = 0, liftSeen = 0.3;
      const feel = [0.5, 0.45, 0.4], notes = new Float32Array(12);
      const MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
      const MINOR = [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
      const fit = shape => {
        let best = -1; const n = notes.reduce((a, b) => a + b) / 12, m = 3.48;
        for (let root = 0; root < 12; root++) {
          let ab = 0, aa = 0, bb = 0;
          for (let k = 0; k < 12; k++) { const x = shape[k] - m, y = notes[(k + root) % 12] - n; ab += x * y; aa += x * x; bb += y * y; }
          best = Math.max(best, ab / Math.sqrt(aa * bb + 1e-9));
        }
        return best;
      };
      function ring(x, z, power) {
        if (rings.length === RINGS) rings.shift();
        rings.push({ x, z, r: 0, power });
      }

      function hear(dt, ba) {
        const on = 1 - ba.quiet, beat = hits.now;
        hits.update(dt, ba);
        tension.update(dt, ba, beat.hit);
        still = ba.quiet > 0.5 ? still + dt : 0;
        const snare = ba.snareTransient > 0;
        beatAge = beat.hit ? 0 : beatAge + dt;
        alone += (clamp01((beatAge - 1.2) / 1.5) - alone) * ease(dt, beatAge ? 0.6 : 0.15); // notes with no beat over them shine brighter
        crowd += (clamp01((ba.busy - 0.15) / 0.45) - crowd) * ease(dt, 0.8);

        // light at the front edge; from there it travels
        for (let b = 0; b < 8; b++) {
          glow[b] = Math.max(glow[b], hits.band[b] * mix(1, 0.75, ba.busy));
          glow[b] = Math.max(glow[b], 0.55 * ba.tonal[b] * Math.max(0, ba.env[b] - 0.5) * (1 - ba.busy)); // a held note stays lit
        }
        if (beat.hit) glow[snare ? 9 : 8] = Math.max(glow[snare ? 9 : 8], 0.35 + 0.75 * beat.hit);
        else if (beat.nudge) glow[8] = Math.max(glow[8], 0.55 * beat.nudge);

        // the beat drives the flight, and a snare turns it
        if (beat.hit) push = Math.max(push, beat.hit);
        push *= Math.exp(-dt / 0.24); surge += (push - surge) * ease(dt, 0.035);
        if (snare && beat.hit) { side = -side; whipX.v += side * 34 * beat.hit; whipY.v += 12 * beat.hit; }

        let sum = 0, at = 0, best = 0;
        for (let c = 146; c < 330; c++) best = Math.max(best, ba.white[c]);
        if (best > 150) {
          for (let c = 146; c < 330; c++) { const w = Math.pow(Math.max(0, ba.white[c] - 128) / (best - 128), 5); sum += w; at += w * c; }
          pitchOf += ((at / sum - 146) / 184 - pitchOf) * ease(dt, 0.12);
        }
        want.tune = (pitchOf - 0.45) * 24 * on;

        spark = Math.max(spark * Math.exp(-dt / 0.07), Math.max(hits.band[6], hits.band[7]) > 0.2 ? Math.max(ba.onset[6], ba.onset[7]) : 0);
        swell += (clamp01(0.5 * (ba.env[0] + ba.env[1])) * on - swell) * ease(dt, 0.25);

        // the passage
        const full = clamp01(0.62 * ba.lift + 0.38 * ba.level) * on;
        wide += (smooth(clamp01((full - 0.30) / 0.42)) - wide) * ease(dt, 1.4);
        rest += (mix(0.17, 0.30, wide) * mix(1, 0.40, want.tight) - rest) * ease(dt, 0.3);
        want.low = still > 2.4 ? 1 : 0;
        want.rate = mix(0.42, 0.72, wide) * (want.low ? 1.1 : 1);
        sectionAge += dt;
        if (tension.tight > 0.35) { tightAge += dt; plucked = Math.min(1, plucked + 0.35 * (hits.owner > 1 ? ba.onset[hits.owner] : 0)); } else tightAge = plucked = 0;
        plucked *= Math.exp(-dt / 1.5);
        want.tight = tension.tight * (1 - 0.80 * plucked * smooth(clamp01((tightAge - 3) / 2.5))); // (a short breath in is tension; a long one with notes in it is music)
        const round = still > 2.4 ? 0 : tension.tight > 0.35 ? want.eye : wide > (want.eye ? 0.45 : 0.62) ? 1 : 0; // (hysteresis: it makes up its mind)
        if (round !== want.eye && sectionAge > 5 && (beat.hit > 0.4 || !round)) { want.eye = round; sectionAge = 0; }
        // now and then, in a full passage, you drift in under the ring and look up; then the water comes back
        gazeAge += dt;
        if (!want.gaze && want.eye && sectionAge > 7 && gazeAge > 20 && beat.hit > 0.4 && tension.tight < 0.3) { want.gaze = 1; gazeAge = 0; }
        else if (want.gaze && (gazeAge > 8.5 && beat.hit > 0.4 || gazeAge > 11 || !want.eye || tension.tight > 0.5)) { want.gaze = 0; gazeAge = 0; }
        want.split = want.eye ? 1 : 0.18 * wide;
        if (tension.drop) { push = 1.8; glow[8] = 1.25; split.v += 2; want.eye = 1; sectionAge = 0; ring(mid[0], mid[2], 1.6); }

        ringAge += dt;
        if (ba.lowTransient > 0.5 && ringAge > 0.7) { ringAge = 0; ring(mid[0] + 14 * (Math.random() - 0.5), Math.max(24, mid[2] - 12), 0.45 + 0.5 * ba.lowTransient); }

        // the plumage: slow, by mood
        for (let k = 0; k < 12; k++) notes[k] += (ba.chroma[k] - notes[k]) * ease(dt, 9) * clamp01(ba.tone * 2);
        const now_ = [clamp01(0.5 + 2.2 * (fit(MAJOR) - fit(MINOR))), clamp01((ba.bright - 0.12) / 0.42), clamp01(0.5 * full + 0.5 * ba.busy)];
        for (let i = 0; i < 3; i++) feel[i] += (now_[i] - feel[i]) * ease(dt, 6) * on;
        plumeAge += dt * on;
        if (plumeAge > 80 || plumeAge > 30 && Math.abs(ba.lift - liftSeen) > 0.38 || tension.drop && plumeAge > 15) {
          let top = -9, pick = plume;
          FEATHERS.forEach((e, i) => {
            const score = 0.15 * Math.random() - Math.hypot(e.mood[0] - feel[0], 1.5 * (e.mood[1] - feel[1]), e.mood[2] - feel[2]);
            if (i !== plume && i !== before && score > top) { top = score; pick = i; }
          });
          before = plume; plume = pick; blend = 0; plumeAge = 0; liftSeen = ba.lift;
        }
      }

      const FADE = [0.20, 0.17, 0.15, 0.14, 0.12, 0.11, 0.08, 0.07, 0.15, 0.12]; // s, how long each kind of light lasts
      return {
        resize(w, h) {
          const sw = Math.round(w / 2), sh = Math.round(h / 2);
          if (!main) { main = glc.target(w, h); mirror = glc.target(sw, sh); } else { main.resize(w, h); mirror.resize(sw, sh); }
          bloom.resize(w, h); halo.resize(w, h);
        },
        update(dt, audio) {
          now += dt;
          hear(dt, audio.bands);
          gaze.go(want.gaze, 2.6, dt); glide.go(want.gaze, 3.2, dt);
          eye.go(want.eye, 2.2, dt); split.go(want.split, want.split > split.x ? 0.9 : 1.6, dt); tight.go(want.tight, 0.9, dt); gather.go(want.tight > 0.35 ? want.tight : 0, want.tight > 0.35 ? 1.1 : 0.38, dt); low.go(want.low, want.low ? 4 : 2, dt);
          const rate = want.rate * (1 + 2.0 * surge + 1.2 * clamp01(gather.x));
          turn += dt * mix(0.6, 1.0, wide) * (1 + 0.8 * surge);
          for (owed += dt * rate; owed >= STEP; owed -= STEP) fly(STEP);
          longer = mix(8, 11, eye.x); length += (longer - length) * ease(dt, 0.8);
          size.go(mix(mix(6.8, 6.4, eye.x), 5.2, tight.x) * mix(1, 0.75, low.x), 0.8, dt);
          layPaths(); watch(dt);
          for (ticks += dt; ticks >= TICK; ticks -= TICK) {
            for (let r = 0; r < ROWS; r++) {
              heard.copyWithin(r * HEARD + 1, r * HEARD, r * HEARD + HEARD - 1);
              heard[r * HEARD] = glow[r];
              glow[r] *= Math.exp(-TICK / FADE[r]);
            }
          }
          for (let i = rings.length - 1; i >= 0; i--) { const w = rings[i]; w.r += 15 * dt; w.power *= Math.exp(-dt / 1.6); if (w.power < 0.02) rings.splice(i, 1); }
          blend = Math.min(1, blend + dt / 5);
        },
        render(out) {
          if (!main) this.resize(glc.width, glc.height);
          const aspect = glc.width / glc.height, b = smooth(blend), A = FEATHERS[before].flat, B = FEATHERS[plume].flat;
          const ink = A.map((v, i) => mix(v, B[i], b));
          gl.bindTexture(gl.TEXTURE_2D, pathTex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, PATH, STREAMS, gl.RGBA, gl.FLOAT, pathData);
          gl.bindTexture(gl.TEXTURE_2D, heardTex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, HEARD, ROWS, gl.RED, gl.FLOAT, heard);
          const view = p => p.use().v3('uRight', ...R).v3('uUp', ...U).v3('uFwd', ...F).f('uAspect', aspect).f('uZoom', zoom.x).f('uTime', now);
          gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
          const flock = (target, flip, count, gain) => {
            target.clear(0, 0, 0, 0);
            gl.bindFramebuffer(gl.FRAMEBUFFER, target.fbo); gl.viewport(0, 0, target.w, target.h);
            view(pBird).tex('uPath', pathTex, 0).tex('uHeard', heardTex, 1).v3('uEye', 0, EYE, 46 * glide.x).f('uPx', target.h).f('uRadius', size.x).f('uTurn', turn)
              .f('uLoose', mix(1, 0.55, tight.x)).f('uRest', rest).f('uSwell', swell).f('uSpark', spark).f('uFlip', flip).f('uGain', gain).f('uRound', eye.x).f('uBeat', 0.85).f('uNote', mix(0.75, 1.15, alone)).f('uLane', mix(0.36, 2.4, alone * (1 - crowd)));
            gl.uniform3fv(gl.getUniformLocation(pBird.handle, 'uInk'), ink.subarray(0, 18));
            pBird.bind();
            gl.bindVertexArray(vao);
            gl.drawArrays(gl.POINTS, 0, count);
          };
          flock(main, 1, BIRDS, 1);
          flock(mirror, -1, BIRDS / 2, 2);
          gl.disable(gl.BLEND);
          bloom.render(main.tex, glc.width, glc.height, 0.45); halo.render(main.tex, glc.width, glc.height, 0.15);
          const ringData = new Float32Array(RINGS * 4);
          rings.forEach((w, i) => ringData.set([w.x, w.z, w.r, w.power], i * 4));
          view(pShow).tex('uSrc', main.tex, 0).tex('uMirror', mirror.tex, 1).tex('uBloom', bloom.tex, 2).tex('uHalo', halo.tex, 3)
            .v3('uAir', ink[18], ink[19], ink[20]).f4v('uRings', ringData).v2('uRes', glc.width, glc.height).f('uAhead', 46 * glide.x).f('uGlow', clamp01(0.4 * wide + 0.5 * hits.beat));
          glc.draw(pShow, out);
        },
        dispose() {
          gl.deleteVertexArray(vao); gl.deleteTexture(pathTex); gl.deleteTexture(heardTex);
          if (main) { main.dispose(); mirror.dispose(); }
          bloom.dispose(); halo.dispose(); pBird.dispose(); pShow.dispose();
        },
      };
    },
  });
})();
