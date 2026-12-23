/* ORPHIC scene — MURMURATION II · from the hillside
 *
 * You stand on a hill at dusk and look up. One flock, one light, a lot of sky.
 * The rule: it never does anything a real flock couldn't. It should pass for nature,
 * until you notice that it turns on the beat.
 *
 * HOW THE FLOCK HOLDS TOGETHER. The front edge flies a path through the air, and every
 * bird follows it, each a little later than the one ahead. So the body pours after its
 * leader, stretches as it speeds up and folds over itself as it turns. Within the body
 * the birds fill a solid volume that slow, large swirls keep folding. Where a fold lies
 * along your line of sight the birds stack up and the flock goes black: nothing draws
 * those dark edges, they are what you see when many birds are behind one another.
 * Nothing can tear it into scraps, and no two moments are alike.
 *
 * WHAT THE MUSIC DOES. One thing each, in its own place:
 *   kick     a dark turn runs through the flock from the front edge to the tail
 *   snare    a quicker one answers it, from the tail forwards
 *   bass     the body swells and gets heavy
 *   voice    the front edge climbs and dips with the tune, and the rest follows
 *   notes    a fold peels off one side and runs back along the body
 *   hats     wings flicker at the thin edges
 *   fullness how near it comes: out over the valley, or pouring over your head
 *   holding back, and the drop   it gathers tight and dark, then opens from the middle
 * The sky only ever changes slowly, with the mood. It never answers a beat.
 */
(function () {
  'use strict';
  const M = window.ORPHIC;
  const BIRDS = 200000;
  const PATH = 80;          // samples of where the front edge has been
  const WAVES = 8, FOLDS = 6;
  const FOV = 1.0;          // rad, top to bottom

  const NOISE3 = `
  uvec3 mixed(uvec3 v) {
    v = v * 1664525u + 1013904223u;
    v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
    v ^= v >> 16u;
    v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
    return v;
  }
  vec3 cell(ivec3 p) { return vec3(mixed(uvec3(p + 4096)) >> 8u) / 16777215.0; }
  /** three smooth random fields at once, each -1..1 */
  vec3 swirl(vec3 p) {
    vec3 i = floor(p), f = p - i, u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    ivec3 c = ivec3(i);
    vec3 a = mix(mix(cell(c), cell(c + ivec3(1, 0, 0)), u.x), mix(cell(c + ivec3(0, 1, 0)), cell(c + ivec3(1, 1, 0)), u.x), u.y);
    vec3 b = mix(mix(cell(c + ivec3(0, 0, 1)), cell(c + ivec3(1, 0, 1)), u.x), mix(cell(c + ivec3(0, 1, 1)), cell(c + ivec3(1, 1, 1)), u.x), u.y);
    return mix(a, b, u.z) * 2.0 - 1.0;
  }`;

  const BIRD_VERT = `#version 300 es
  precision highp float;
  precision highp int;
  uniform vec4 uPath[${PATH}];      // where the front edge was, newest first; w = how far it banked
  uniform vec4 uWaves[${WAVES}];    // place along the body, strength, width, +1 dark / -1 with a pale edge first
  uniform vec4 uFolds[${FOLDS}];    // place along the body, strength, side (angle), width
  uniform vec3 uRight, uUp, uFwd, uMid, uInk, uHaze, uHoleDir;
  uniform float uAspect, uPx, uRadius, uTurn, uTime, uHole, uDark, uFlicker, uLoose;
  flat out vec4 vBird;              // heading on screen (cos, sin), how open the wings are, softness
  flat out vec4 vInk;
  ${NOISE3}
  const float ZOOM = ${(1 / Math.tan(FOV / 2)).toFixed(5)};
  vec4 along(float s) {
    float x = clamp(s, 0.0, 1.0) * ${PATH - 1}.0 - 0.0001; int i = int(max(x, 0.0));
    return mix(uPath[i], uPath[i + 1], fract(max(x, 0.0)));
  }
  void main() {
    uint id = uint(gl_VertexID);
    vec3 h = vec3(mixed(uvec3(id, id * 7u + 3u, 11u)) >> 8u) / 16777215.0, g = vec3(mixed(uvec3(id, 5u, id * 3u + 1u)) >> 8u) / 16777215.0;

    // its place in the flock: how far behind the front edge, and where across the body
    float s = pow(0.5 * (h.x + h.y), 1.15);
    float full = pow(smoothstep(-0.02, 0.36, s), 0.7) * pow(1.0 - smoothstep(0.50, 1.04, s), 0.75);
    full *= 0.80 + 0.45 * swirl(vec3(s * 3.1 - uTurn * 0.30, 3.7, uTurn * 0.11)).x; // lobes and necks
    float r = sqrt(h.z) * (g.y > 0.985 ? 1.0 + 0.5 * g.z : 1.0), a = g.x * 6.28318;   // (a few strays)
    vec2 q = vec2(cos(a), sin(a)) * r * full;

    vec4 here = along(s), ahead = along(s - 0.03), behind = along(s + 0.03);
    vec3 dir = normalize(ahead.xyz - behind.xyz + vec3(1e-4, 0.0, 0.0));
    vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), dir)), top = cross(dir, side);
    float cr = cos(here.w), sr = sin(here.w);
    vec3 across = side * cr + top * sr, over = top * cr - side * sr;
    vec3 p = here.xyz + uRadius * (across * q.x * 1.30 + over * q.y * 0.62);

    // the slow swirls that fold it. Large ones make the shape, small ones the silk
    vec3 c = vec3(s * 2.5 - uTurn * 0.10, q * 0.75);
    vec3 big = swirl(c * vec3(1.0, 0.95, 0.95) + vec3(0.0, 0.0, uTurn * 0.17));
    vec3 small = swirl(c * vec3(2.4, 2.1, 2.1) + vec3(9.0 - uTurn * 0.12, uTurn * 0.21, 4.0));
    p += uRadius * uLoose * (big * vec3(1.25, 0.95, 1.25) + small * 0.30);
    vec3 e = vec3(mixed(uvec3(id * 3u + 7u, id, 23u)) >> 8u) / 16777215.0;
    p += (g + h.zxy + e - 1.5) * uRadius * mix(0.13, 0.50, s * s); // no two keep the same distance, and the tail is loose

    // notes: one side of the body peels away, and the fold runs back along it
    for (int i = 0; i < ${FOLDS}; i++) {
      vec4 f = uFolds[i];
      if (f.y <= 0.001) continue;
      float x = (s - f.x) / f.w;
      vec2 way = vec2(cos(f.z), sin(f.z));
      p += uRadius * f.y * exp(-x * x) * smoothstep(-0.15, 0.85, dot(q, way)) * (across * way.x + over * way.y);
    }

    // turns: birds roll together, broad side to you, and the turn passes on along the body
    float lean = swirl(c * 1.4 + vec3(uTurn * 0.25, 7.0, 1.0)).y;
    float dark = 0.26 + 0.34 * lean + uDark, pale = 0.0;
    float w = s + 0.10 * q.x;
    for (int i = 0; i < ${WAVES}; i++) {
      vec4 v = uWaves[i];
      if (v.y <= 0.001) continue;
      float x = (w - v.x) / v.z, crest = exp(-x * x);
      dark += v.y * crest;
      if (v.w < 0.0) { float y = (w - v.x + 1.7 * v.z) / (0.8 * v.z); pale += v.y * exp(-y * y); }
      p += over * uRadius * 0.20 * v.y * crest * v.w;
    }

    // the drop: it opens from the middle, and closes again
    if (uHole > 0.001) {
      vec3 d = p - uMid; d -= uHoleDir * dot(d, uHoleDir);
      float l = length(d) + 1e-3, o = l / uRadius;
      p += d / l * uRadius * uHole * exp(-o * o * 0.55);
    }

    // hats: wings catch the light, but only out where the flock is thin
    float edge = smoothstep(0.45, 0.95, r) , tick = fract(sin(float(id % 9973u) * 12.9898 + floor(uTime * 24.0) * 78.233) * 43758.5453);
    dark += edge * uFlicker * (tick - 0.35) * 1.5;

    vec3 v = vec3(dot(p, uRight), dot(p, uUp), dot(p, uFwd));
    if (v.z < 2.0) { gl_Position = vec4(9.0, 9.0, 0.0, 1.0); gl_PointSize = 1.0; vBird = vec4(1.0, 0.0, 1.0, 1.0); vInk = vec4(0.0); return; }
    gl_Position = vec4(v.x * ZOOM / uAspect, v.y * ZOOM, 0.0, v.z);
    dark = clamp(dark, 0.0, 1.6); pale = clamp(pale, 0.0, 1.0);
    float px = uPx * ZOOM * 0.5 * 0.46 * (0.8 + 0.4 * g.y) / v.z * (0.70 + 0.50 * dark), shown = 1.0;
    if (px < 1.7) { shown = px * px / 2.89; px = 1.7; }
    gl_PointSize = px;
    vec3 fly = dir + 0.55 * small + 0.25 * big;
    vec2 to = vec2(dot(fly, uRight), dot(fly, uUp)) + 1e-4;
    float flap = 0.62 + 0.38 * sin(uTime * (9.0 + 5.0 * g.z) + 40.0 * g.x);
    vBird = vec4(normalize(to), mix(0.35, 1.0, flap * (0.6 + 0.4 * min(dark, 1.0))), 2.2 / px);
    float far = 1.0 - exp(-max(v.z - 25.0, 0.0) / 260.0);
    vInk = vec4(mix(uInk, uHaze, far), shown * (0.17 + 0.62 * dark) * (1.0 - 0.80 * pale) * smoothstep(2.0, 8.0, v.z));
  }`;

  const BIRD_FRAG = `#version 300 es
  precision highp float;
  flat in vec4 vBird;
  flat in vec4 vInk;
  out vec4 fragColor;
  float seg(vec2 p, vec2 a, vec2 b) { vec2 q = p - a, d = b - a; return length(q - d * clamp(dot(q, d) / dot(d, d), 0.0, 1.0)); }
  void main() {
    vec2 q = (gl_PointCoord - 0.5) * vec2(2.0, -2.0);
    q = vec2(q.x * vBird.x + q.y * vBird.y, abs(q.y * vBird.x - q.x * vBird.y)); // flying along +x, both wings at once
    float soft = vBird.w;
    float wing = seg(q, vec2(0.12, 0.0), vec2(-0.16, 0.84 * vBird.z)) - mix(0.17, 0.04, q.y);
    float body = seg(q, vec2(0.42, 0.0), vec2(-0.45, 0.0)) - 0.10;
    float a = vInk.a * (1.0 - smoothstep(-0.5 * soft, 0.5 * soft, min(wing, body)));
    if (a < 0.004) discard;
    fragColor = vec4(vInk.rgb, min(a, 1.0));
  }`;

  const VIEW = `
  uniform vec3 uRight, uUp, uFwd;
  uniform float uAspect, uTime;
  uniform vec3 uSky[5], uWas[5]; // overhead, high, middle, low, the last light
  uniform float uBlend;
  vec3 tint(int i) { return mix(uWas[i], uSky[i], uBlend); }
  vec3 look() {
    vec2 q = (vUV * 2.0 - 1.0) * vec2(uAspect, 1.0) * ${Math.tan(FOV / 2).toFixed(5)};
    return normalize(uFwd + uRight * q.x + uUp * q.y);
  }`;

  const SKY_FRAG = M.FRAG_HEADER + M.GLSL_NOISE + VIEW + `
  uniform vec2 uRes;
  void main() {
    vec3 d = look();
    float y = max(d.y, 0.0), az = atan(d.x, d.z) - 0.35;
    vec3 col = mix(tint(3), tint(2), smoothstep(0.0, 0.22, y));
    col = mix(col, tint(1), smoothstep(0.12, 0.52, y));
    col = mix(col, tint(0), smoothstep(0.42, 0.98, y));
    float glow = exp(-az * az * 1.6) * exp(-y * 6.5);
    col = mix(col, tint(4), 0.85 * glow);
    // high thin cloud, lit from below by what is left of the sun
    vec2 p = d.xz / (y + 0.16) * vec2(0.55, 1.5) + vec2(uTime * 0.006, uTime * 0.002);
    p += 0.7 * vec2(vnoise(p * 0.8), vnoise(p * 0.8 + 9.0));
    float wisp = smoothstep(0.44, 0.86, fbm(p * vec2(0.8, 1.7))) * smoothstep(0.03, 0.22, y) * (1.0 - smoothstep(0.55, 0.95, y));
    col = mix(col, mix(tint(3), tint(4), 0.45 * exp(-az * az * 0.8)), wisp * 0.34);
    vec2 e = vUV - 0.5;
    col *= 1.0 - 0.42 * dot(e, e);
    col += (hash12(vUV * uRes) - 0.5) / 160.0;
    fragColor = vec4(col, 1.0);
  }`;

  // the land goes on after the birds: the far ones can dip behind it
  const LAND_FRAG = M.FRAG_HEADER + M.GLSL_NOISE + VIEW + `
  uniform vec3 uInk;
  uniform float uSoft;
  float ridge(float x, float f, float n) { return fbm(vec2(x * f + n, n)) - 0.5; }
  void main() {
    vec3 d = look();
    float y = d.y / max(length(d.xz), 1e-3), az = atan(d.x, d.z);
    if (y > 0.25) { fragColor = vec4(0.0); return; }
    float far = 0.040 + 0.10 * ridge(az, 1.7, 3.0), mid = 0.004 + 0.13 * ridge(az, 1.3, 8.0);
    float trees = 0.012 * pow(vnoise(vec2(az * 70.0, 1.0)), 2.0) + 0.006 * vnoise(vec2(az * 210.0, 5.0));
    float near = -0.075 + 0.16 * ridge(az, 0.8, 21.0) + 0.004 * vnoise(vec2(az * 420.0, 2.0)) * vnoise(vec2(az * 23.0, 8.0));
    vec3 low = mix(tint(3), tint(4), 0.75 * exp(-(az - 0.35) * (az - 0.35) * 1.6));
    float a = smoothstep(uSoft, -uSoft, y - far);
    vec3 col = mix(uInk, mix(low, tint(2), 0.4), 0.52 + 0.20 * smoothstep(far, far - 0.09, y));
    float m = smoothstep(uSoft, -uSoft, y - mid - trees);
    col = mix(col, mix(uInk, mix(low, tint(2), 0.5), 0.20 + 0.16 * smoothstep(mid, mid - 0.10, y)), m);
    col = mix(col, uInk * 0.55, smoothstep(uSoft, -uSoft, y - near));
    fragColor = vec4(col, max(a, m));
  }`;

  // Evenings, each real, chosen by the mood of the music: major, bright, driving (0..1).
  // Overhead, high, middle, low, the last light
  const EVENINGS = [
    { name: 'ember',      mood: [0.60, 0.42, 0.62], sky: ['17223f', '3a4470', '8d6d88', 'e09a70', 'ffb566'] },
    { name: 'rose',       mood: [0.78, 0.46, 0.46], sky: ['1f2750', '514f82', 'ab7c9b', 'eaa89e', 'ffc6a0'] },
    { name: 'winter gold', mood: [0.90, 0.58, 0.55], sky: ['2c4260', '5d768c', 'a5ab9f', 'e6d09e', 'ffe9b4'] },
    { name: 'blue hour',  mood: [0.42, 0.44, 0.26], sky: ['0d1c3e', '214172', '517fa9', 'a7c5d1', 'f4dfc4'] },
    { name: 'sea green',  mood: [0.56, 0.55, 0.40], sky: ['0f2c3c', '265a63', '6d988b', 'd3c792', 'ffdf98'] },
    { name: 'after rain', mood: [0.28, 0.36, 0.60], sky: ['191630', '3b3361', '705e90', 'ba8fa8', 'f8bd9f'] },
  ];
  const rgb = h => [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
  for (const e of EVENINGS) e.flat = new Float32Array(e.sky.flatMap(rgb));

  const ease = (dt, t) => 1 - Math.exp(-dt / t), mix = (a, b, x) => a + (b - a) * x;
  const clamp01 = x => Math.min(1, Math.max(0, x)), smooth = x => x * x * (3 - 2 * x);
  const heavy = (x, v = 0) => ({ x, v, go(to, t, dt) { const w = 2 / t; this.v += ((to - this.x) * w * w - 2 * w * this.v) * dt; return (this.x += this.v * dt); } });
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

  const scene = (name, hears) => ({
    name,
    modes: ['music', 'ambient'],
    create(glc) {
      const gl = glc.gl;
      const pSky = glc.program(SKY_FRAG), pLand = glc.program(LAND_FRAG), pBird = glc.program(BIRD_FRAG, BIRD_VERT);
      const vao = gl.createVertexArray();
      let evening = Math.floor(Math.random() * EVENINGS.length), before = evening, blend = 1;

      // ---- the flight ----
      const KEEP = 600, trail = new Float32Array(KEEP * 4); // the front edge, 100 times a second
      let head = 0, owed = 0, phase = Math.random() * 6, turn = Math.random() * 50, now = 0;
      const STEP = 0.01;
      const at = { x: heavy(0), y: heavy(26), z: heavy(96) }, room = heavy(1), size = heavy(15), bank = heavy(0), climb = heavy(0);
      const yaw = heavy(0), pitch = heavy(0.24);
      const mid = [0, 26, 96], last = [0, 26, 96];
      let was = null, heading = 0;
      // what the flight should be like; the music sets these
      const want = { near: 0.25, speed: 0.55, tight: 0, low: 0, tune: 0, swell: 0 };

      function fly(dt) {
        const n = want.near, t = want.tight;
        // out over the valley, or over your head
        at.x.go(0, 4, dt);
        at.y.go(mix(mix(25, 39, n), 11, want.low), 3.2, dt);
        at.z.go(mix(mix(92, 46, n), 135, want.low), 3.6, dt);
        room.go(mix(1, 0.42, t), 1.6, dt);
        climb.go(want.tune, 0.55, dt);
        phase += dt * mix(0.30, 0.62, want.speed) * (1 - 0.35 * t);
        const wide = mix(36, 30, n) * room.x, tall = mix(8, 11, n) * room.x * (1 - 0.6 * want.low), deep = mix(18, 20, n) * room.x;
        const x = at.x.x + wide * (0.78 * Math.sin(phase) + 0.34 * Math.sin(2.17 * phase + 1.3));
        const y = at.y.x + tall * (0.7 * Math.sin(1.63 * phase + 0.6) + 0.4 * Math.sin(2.9 * phase)) + climb.x;
        const z = at.z.x + deep * (0.8 * Math.cos(0.83 * phase) + 0.3 * Math.sin(1.9 * phase + 2.0));
        if (was) {
          const to = Math.atan2(x - was[0], z - was[2]);
          let d = to - heading; d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI;
          heading = to; bank.go(Math.max(-1.1, Math.min(1.1, d / dt * 0.75)), 0.7, dt);
        }
        was = [x, y, z];
        head = (head + 1) % KEEP;
        trail.set([x, y, z, bank.x], head * 4);
      }
      for (let i = 0; i < KEEP; i++) fly(STEP);

      const path = new Float32Array(PATH * 4), waveData = new Float32Array(WAVES * 4), foldData = new Float32Array(FOLDS * 4);
      let length = 4.2; // s between the front edge and the tail
      function layPath() {
        const span = (length + 0) / STEP / (PATH - 1);
        for (let k = 0; k < PATH; k++) {
          const b = Math.min(KEEP - 2, k * span), i = Math.floor(b), f = b - i;
          const p = ((head - i + KEEP) % KEEP) * 4, q = ((head - i - 1 + KEEP) % KEEP) * 4;
          for (let c = 0; c < 4; c++) path[k * 4 + c] = trail[p + c] * (1 - f) + trail[q + c] * f;
        }
        for (let c = 0; c < 3; c++) mid[c] = 0.25 * (path[20 * 4 + c] + path[30 * 4 + c] + path[40 * 4 + c] + path[50 * 4 + c]);
      }

      // ---- the music ----
      const waves = [], folds = [];
      let dark = 0, hole = 0, holeV = 0, flicker = 0;

      let R = [1, 0, 0], U = [0, 1, 0], F = [0, 0, 1];
      function watch(dt) { // you turn your head, a little behind it
        for (let c = 0; c < 3; c++) last[c] += (mid[c] - last[c]) * ease(dt, 0.35);
        const flat = Math.hypot(last[0], last[2]);
        const a = yaw.go(0.72 * Math.atan2(last[0], last[2]), 1.5, dt), up = Math.atan2(last[1], flat);
        const p = pitch.go(Math.max(0.17, Math.min(1.05, up - 0.02)), 1.6, dt);
        F = [Math.sin(a) * Math.cos(p), Math.sin(p), Math.cos(a) * Math.cos(p)];
        R = [Math.cos(a), 0, -Math.sin(a)];
        U = cross(F, R);
      }
      for (let i = 0; i < 300; i++) { layPath(); watch(0.05); }

      return {
        resize() {},
        update(dt, audio) {
          now += dt;
          if (hears) this.listen(dt, audio);
          turn += dt * mix(0.55, 1.35, want.speed);
          for (owed += dt; owed >= STEP; owed -= STEP) fly(STEP);
          size.go(mix(14, 19, want.near) * (1 + 0.16 * want.swell) * mix(1, 0.62, want.tight) * mix(1, 0.7, want.low), 0.5, dt);
          length = mix(4.2, 2.0, want.tight);
          layPath();
          watch(dt);
          blend = Math.min(1, blend + dt / 14);
        },
        listen() {},
        render(out, audio, t) {
          const aspect = glc.width / glc.height, sky = EVENINGS[evening].flat, prev = EVENINGS[before].flat, b = smooth(blend);
          const tint = i => [0, 1, 2].map(c => mix(prev[i * 3 + c], sky[i * 3 + c], b)), over = tint(0), middle = tint(2), low = tint(3);
          const ink = over.map((v, c) => 0.10 * v + 0.010 + 0.012 * middle[c]), haze = middle.map((v, c) => 0.55 * v + 0.35 * low[c]);
          const view = p => {
            p.use().v3('uRight', ...R).v3('uUp', ...U).v3('uFwd', ...F).f('uAspect', aspect).f('uTime', now).v3('uInk', ...ink);
            const l = gl.getUniformLocation(p.handle, 'uSky'), w = gl.getUniformLocation(p.handle, 'uWas');
            if (l) { gl.uniform3fv(l, sky); gl.uniform3fv(w, prev); }
            return p.f('uBlend', b);
          };
          glc.draw(view(pSky).v2('uRes', glc.width, glc.height), out);
          waveData.fill(0); waves.forEach((v, i) => waveData.set([v.x, v.power * v.fade, v.width, v.kind], i * 4));
          foldData.fill(0); folds.forEach((v, i) => foldData.set([v.x, v.now, v.side, 0.13], i * 4));
          view(pBird).f4v('uPath', path).f4v('uWaves', waveData).f4v('uFolds', foldData).v3('uMid', ...mid).v3('uHaze', ...haze)
            .v3('uHoleDir', 0.20, -0.72, 0.66).f('uHole', hole).f('uPx', out ? out.h : glc.height).f('uRadius', size.x).f('uTurn', turn)
            .f('uDark', dark).f('uFlicker', flicker).f('uLoose', mix(1, 0.55, want.tight)).bind();
          gl.enable(gl.BLEND);
          gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
          gl.bindVertexArray(vao);
          gl.drawArrays(gl.POINTS, 0, BIRDS);
          glc.draw(view(pLand).f('uSoft', 1.4 * Math.tan(FOV / 2) * 2 / glc.height), out);
          gl.disable(gl.BLEND);
        },
        dispose() {
          gl.deleteVertexArray(vao);
          for (const p of [pSky, pLand, pBird]) p.dispose();
        },
      };
    },
  });

  M.registerScene(scene('murmuration II · in silence', false));
})();
