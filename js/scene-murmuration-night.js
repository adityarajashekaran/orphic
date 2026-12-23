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
 *   fullness one body roaming the water, or four groups that split, cross and rejoin
 *   holding back, and the drop   it winds into a ball, bursts, and spins up into a funnel
 *   silence  it settles lower over its own reflection, and any formation lets go
 *
 * THE BAND: it's one body, and four parts of the sound live side by side across it, low to high, in one
 * unbroken run of colour. Only a formation takes them apart.
 *   bass     lowest: slow, deep light that fills the group for as long as the note is held
 *   strums   one clean band of light per strum, running from front to tail, dark between them
 *   the tune the group that sings: lit while a voice or lead holds, climbing and dipping with it
 *   treble   highest: a glitter on single birds
 * Birds nobody is playing stay grey, and a held note is only an ember: colour is something happening. (When every note was a
 * thread across every group, seven overlapped at once and none could be followed.) The formations
 * are built of the same four: a braid is four sounds weaving.
 *
 * Nothing is tied down: the flock roams, and each group steers for itself. Formations are the
 * music's choice, never a timer's: opening up or a drop spins a funnel, a settled groove turns a
 * wheel, many notes weave a braid, held chords without drums gather a planet. Groups fly to
 * their part with their own momentum and in their own time, and leave the same way. (When one
 * shape was the resting state of every full passage, the birds stopped being free.)
 *
 * The camera is staged, not chasing: smooth moves round a mark that travels on its own, while the birds
 * keep flying back through the frame. (Tied to the flock, every beat and swerve shook it.) It stays
 * low and they stay high, because from above they stop looking like a flock. The small lights in
 * the water are what let you feel a move: it only reads if something passes.
 */
(function () {
  'use strict';
  const M = window.ORPHIC;
  const BIRDS = 260000, STREAMS = 4;
  const PATH = 256;         // samples along a leader's recent path
  const HEARD = 256, ROWS = 6, TICK = 0.01; // the last 2.5 s of light: one row for each group's sound, then kick and snare
  const BASS = 0, STRUM = 1, TUNE = 2, TREBLE = 3, KICK = 4, SNARE = 5;
  const RINGS = 5;
  const BODY = 72;          // m from the first bird of a group to the last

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
  uniform sampler2D uHeard;         // one row per group's sound, then kick and snare: how bright it was, newest first
  uniform vec3 uRight, uUp, uFwd, uEye;
  uniform float uBeat, uNote;
  uniform vec3 uInk[11];            // eight steps of plumage from low to high; the beat; its answer; the body at rest
  uniform float uApart, uTint;      // 0: one body, 1: four; how much colour they have at rest
  uniform float uAspect, uPx, uZoom, uRadius, uTurn, uTime, uLoose, uRest, uFlip, uGain, uRound;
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
  vec3 plume(float x) { x = clamp(x, 0.0, 0.9999) * 7.0; int i = int(x); return mix(uInk[i], uInk[i + 1], x - float(i)); }
  void main() {
    uint id = uint(gl_VertexID);
    vec3 h = vec3(mixed(uvec3(id, id * 7u + 3u, 11u)) >> 8u) / 16777215.0, g = vec3(mixed(uvec3(id, 5u, id * 3u + 1u)) >> 8u) / 16777215.0;
    vec3 e = vec3(mixed(uvec3(id * 3u + 7u, id, 23u)) >> 8u) / 16777215.0;
    float pick = fract(float(id) * 0.61803); int k = pick < 0.20 ? 0 : pick < 0.46 ? 1 : pick < 0.74 ? 2 : 3; // (the wide rings need more)
    float girth = mix(1.0, 0.62 + 0.18 * float(k), uRound);

    // its place: how far behind the leader, and where across the body
    float s = mix(h.x, 0.5 * (h.x + h.y), 0.6);
    float full = pow(smoothstep(-0.03, 0.30, s), 0.7) * pow(1.0 - smoothstep(0.45, 1.05, s), 0.8);
    full *= 0.85 + 0.5 * swirl(vec3(s * 4.0 - uTurn * 0.25, 3.7 + 0.35 * float(k), uTurn * 0.09)).x;
    float r = sqrt(h.z), a = g.x * 6.28318;
    vec2 q = vec2(cos(a), sin(a)) * r;
    float place = (float(k) + 0.5 + 1.5 * (e.z - 0.5)) / 4.0;         // low to high, and nobody keeps strictly to their part
    q.x = mix(0.62 * q.x + 2.1 * (place - 0.5), q.x, uApart);

    vec4 here = along(k, s), ahead = along(k, s - 0.02), behind = along(k, s + 0.02);
    vec3 dir = normalize(ahead.xyz - behind.xyz + vec3(1e-4, 0.0, 0.0));
    vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), dir)), top = cross(dir, side);
    float roll = here.w + 0.9 * sin(s * 5.0 - uTurn * 0.35 + float(k) * 1.7 * uApart);  // the ribbon twists slowly
    vec3 across = side * cos(roll) + top * sin(roll), over = top * cos(roll) - side * sin(roll);
    vec3 p = here.xyz + uRadius * girth * full * (across * q.x * 1.35 + over * q.y * mix(0.62, 0.42, uApart));

    // slow swirls fold it
    vec3 c = vec3(s * 3.6 - uTurn * 0.10 + float(k) * 0.35, q * 0.7);
    vec3 big = swirl(c + vec3(0.0, 0.0, uTurn * 0.15)), small = swirl(c * vec3(2.4, 2.1, 2.1) + vec3(9.0 - uTurn * 0.12, uTurn * 0.19, 4.0));
    p += uRadius * girth * uLoose * mix(0.72, 1.0, uApart) * (big * vec3(0.95, 0.75, 0.95) + small * mix(0.10, 0.24, uApart)); // (as one body it folds as a whole)
    p += (g + h.zxy + e - 1.5) * uRadius * girth * mix(mix(0.045, 0.16, s * s), mix(0.10, 0.42, s * s), uApart); // (a flock has an edge)

    // ---- light: which birds are turning, and what they turned for ----
    float face = 0.5 + 0.5 * sin(6.0 * swirl(c * 1.3 + vec3(uTurn * 0.2, 7.0, 1.0)).y + 2.0 * roll); // bright side to you, or not
    float shy = 0.7 + 0.6 * g.z, lead = 0.05 * q.x;  // (no front is ruler straight)
    float front = clamp(s + lead + 0.06 * (e.x - 0.5), 0.0, 1.0), rear = clamp(1.0 - s + lead + 0.06 * (e.x - 0.5), 0.0, 1.0);
    float kick = heard(4, 0.40 * front * front) * (1.15 - 0.55 * front), snare = heard(5, 0.36 * rear * rear) * (1.15 - 0.55 * rear);
    float tick = fract(sin(float(id % 9973u) * 12.9898 + floor(uTime * 16.0) * 78.233) * 43758.5453);
    // plumage: one unbroken run of colour across the body, that shifts as a bird turns, like oil on water
    float sheen = place + 0.16 * (face - 0.5) + 0.09 * sin(s * 4.0 - uTurn * 0.22);
    vec3 own = plume(sheen), light = mix(uInk[10], own, uTint) * uRest * (0.35 + 0.95 * face * face);

    // its own part. A held sound fills it almost at once; a strum is a band you can watch go by
    vec4 n = vec4(heard(0, 0.40 * front) * (1.05 - 0.35 * front), heard(1, 0.95 * pow(front, 1.25)) * (1.35 - 0.55 * front),
      heard(2, 0.95 * front) * (1.15 - 0.35 * front) * (0.55 + 0.6 * face), heard(3, 0.45 * front) * (0.30 + 2.2 * step(0.70, tick)) * (1.0 - 0.3 * front));
    vec4 near = max(vec4(0.05), 1.0 - 0.75 * abs(vec4(0.0, 1.0, 2.0, 3.0) - float(k)));   // it spills a little into the birds beside it
    float note = dot(n, near), beat = min(1.0, kick + snare);
    light += own * note * (0.45 + 0.55 * face) * uNote * (1.0 - 0.7 * beat); // (they give way as a beat goes through, so it replaces their colour and doesn't bleach it)

    // the beat is everybody's
    light += mix(own, uInk[8], 0.75) * kick * (0.35 + 0.65 * face) * uBeat;
    light += mix(own, uInk[9], 0.75) * snare * (0.35 + 0.65 * (1.0 - face)) * uBeat * 0.9;
    light *= shy * mix(0.62, 1.0, uApart);              // (four times as many birds in one place)

    p.y = p.y < 7.0 ? 7.0 * exp(p.y / 7.0 - 1.0) : p.y; // nobody gets wet: they flare out above the water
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
  uniform vec3 uRight, uUp, uFwd, uEye, uAir, uFlock, uLit;
  uniform vec4 uRings[${RINGS}];    // where on the water, how far out, how strong
  uniform vec2 uRes;
  uniform float uAspect, uZoom, uTime, uGlow;
  void main() {
    vec2 q = (vUV * 2.0 - 1.0) * vec2(uAspect, 1.0) / uZoom;
    vec3 d = normalize(uFwd + uRight * q.x + uUp * q.y);
    vec3 col = texture(uSrc, vUV).rgb + texture(uBloom, vUV).rgb * 0.50 + texture(uHalo, vUV).rgb * 0.45;
    float up = abs(d.y);
    vec3 air = uAir * 1.7 * (0.9 + 5.0 * exp(-up * 6.0) * (0.45 + uGlow) + 1.2 * exp(-up * 1.8)); // the air over the water holds a little of the light
    if (d.y < 0.0) {
      float t = uEye.y / max(-d.y, 1e-3);
      vec2 w = uEye.xz + d.xz * t;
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
      // tiny living lights in the water, each in its own place: they show how fast you're going,
      // and they wake where the flock passes over and where a ring runs through them
      float metre = 0.5 * uRes.y * uZoom / t; // px
      vec2 out_ = normalize(d.xz + 1e-5), across_ = vec2(-out_.y, out_.x);
      for (int j = 0; j < 2; j++) {
        float size = j == 0 ? 1.7 : 6.5, seen = smoothstep(4.0, 12.0, size * metre * up);
        if (seen <= 0.0) continue;
        vec2 c = floor(w / size), h = vec2(hash12(c + 3.1), hash12(c + 57.7)), o = w - (c + 0.2 + 0.6 * h) * size;
        vec2 px = vec2(dot(o, across_) * metre, dot(o, out_) * metre * up) / max(1.1, 0.045 * metre);
        float wake = 0.0;
        for (int i = 0; i < ${RINGS}; i++) { vec4 r = uRings[i]; float x = (length(w - r.xy) - r.z) / 3.0; wake += r.w * exp(-x * x); }
        float close = length(w - uFlock.xz) / (16.0 + uFlock.y);
        float lit = 0.26 + 1.3 * exp(-close * close) * (0.45 + 0.9 * uGlow) + 1.6 * wake;
        col += mix(uAir * 12.0 + 0.04, uLit, clamp(lit - 0.1, 0.0, 1.0)) * lit * exp(-dot(px, px) * 0.55) * seen * step(0.35, hash12(c + 9.4)) * (0.5 + 0.5 * sin(uTime * (0.5 + h.x) + 40.0 * h.y));
      }
    } else {
      // a few faint, fixed stars: without them you couldn't tell the flock is going anywhere
      vec2 g = vec2(atan(d.x, d.z) * 28.0, asin(d.y) * 28.0), c = floor(g), h = vec2(hash12(c), hash12(c + 71.3));
      float dot_ = length((g - c - 0.15 - 0.7 * h) * vec2(cos(asin(d.y)), 1.0)) * uRes.y * uZoom / 56.0;
      col += air + (uAir * 3.0 + 0.16) * step(0.72, hash12(c + 13.7)) * h.x * h.x * exp(-dot_ * dot_ * 0.8) * smoothstep(0.02, 0.30, d.y);
    }
    // bright light keeps its colour, and only the very brightest goes pale
    float m = max(col.r, max(col.g, col.b)) + 1e-4;
    col = mix(col / m, vec3(1.0), 0.28 * smoothstep(1.5, 8.0, m)) * (1.0 - exp(-1.45 * m / (1.0 + 0.32 * m)));
    vec2 v = vUV - 0.5;
    col *= 1.0 - 0.5 * dot(v, v);
    col += (hash12(vUV * uRes) - 0.5) / 200.0;
    fragColor = vec4(col, 1.0);
  }`;

  // Plumages, chosen by the mood of the music: major, bright, driving (0..1).
  // Plumage: low, middle and high notes; the beat; its answer; the body at rest; the air. Light adds up here, so colours
  // that lie over each other have to be neighbours (opposites add to grey), and the opposite one is kept for the beat
  const FEATHERS = [
    { name: 'starling',   mood: [0.45, 0.42, 0.45], ink: ['4a2cf0', '12a89a', 'b4f07a', 'ff9a48', 'd8a8ff', '2a3c78', '0a1024'] },
    { name: 'kingfisher', mood: [0.80, 0.52, 0.55], ink: ['0c4cff', '10c4e4', 'c4fff2', 'ff7030', 'ffd49a', '1c4c7c', '061222'] },
    { name: 'flamingo',   mood: [0.70, 0.46, 0.68], ink: ['6a3cc8', 'e8709c', 'ffcdb0', 'ffc070', 'f2a0c4', '4a3468', '16081c'] },
    { name: 'firebird',   mood: [0.38, 0.38, 0.75], ink: ['b0183c', 'ff5c20', 'ffd868', 'ffc458', '6ab8ff', '5c2430', '180a0c'] },
    { name: 'peacock',    mood: [0.58, 0.58, 0.45], ink: ['1840d8', '08b88c', 'e8d868', 'b070ff', 'a8ffd0', '185058', '04141a'] },
    { name: 'barn owl',   mood: [0.60, 0.40, 0.18], ink: ['4c64b8', 'a8c0f0', 'fff0d8', 'ffb870', 'b8ccff', '3c4870', '0a0e1a'] },
  ];
  const ease = (dt, t) => 1 - Math.exp(-dt / t), mix = (a, b, x) => a + (b - a) * x;
  const rgb = h => [0, 2, 4].map(i => Math.pow(parseInt(h.slice(i, i + 2), 16) / 255, 1.8)); // (to light, not paint)
  for (const f of FEATHERS) {
    const [low, middle, high, beat, answer, rest, air] = f.ink.map(rgb), grey = rest.reduce((a, b) => a + b) / 3;
    const run = Array.from({ length: 8 }, (_, i) => { const x = i / 7, t = Math.min(1, x / 0.7), top = Math.max(0, (x - 0.7) / 0.3) ** 2; return low.map((v, c) => mix(mix(v, middle[c], t), high[c], top)); }); // (the high colour is only for the last few birds)
    f.flat = new Float32Array([...run, beat, answer, rest.map(v => 0.45 * v + 0.55 * grey), air].flat()); // (at rest they're nearly grey)
  }

  const clamp01 = x => Math.min(1, Math.max(0, x)), smooth = x => x * x * (3 - 2 * x);
  const heavy = (x, v = 0) => ({ x, v, go(to, t, dt) { const w = 2 / t; this.v += ((to - this.x) * w * w - 2 * w * this.v) * dt; return (this.x += this.v * dt); } });
  // the same twice over: it eases into moving as well as out of it, so nothing it carries can jerk
  const glide = x => ({ a: heavy(x), b: heavy(x), x, go(to, t, dt) { return (this.x = this.b.go(this.a.go(to, t, dt), t, dt)); } });
  const softly = (x, most) => most * Math.tanh(x / most);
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

      // ---- the flight: nothing is tied down. The heart of the flock roams over the water, and
      // four groups each steer for themselves around it, crossing, peeling off and coming back ----
      const KEEP = 700, STEP = 0.02, trails = new Float32Array(KEEP * STREAMS * 4);
      const luck = Math.random() * 500;
      let wide = 0.2, thump = 0, head = 0, owed = 0, clock = luck, turn = Math.random() * 50, now = 0;
      const eye = heavy(0), split = heavy(0), tight = heavy(0), low = heavy(0), tune = heavy(0), size = heavy(7), girth = heavy(0), veer = heavy(0), pace = heavy(14);
      const zoom = glide(1.55), gather = heavy(0);
      const want = { eye: 0, split: 0, tight: 0, low: 0, tune: 0, pace: 14 };
      const heart = { p: [0, 22, 0], v: [0, 0, 14], h: Math.random() * 6.28, y: 26 };
      const mark = { p: [0, 0, 0], h: heart.h + 0.6, back: [0, 0], v: [0, 0] }; // the middle of the stage: it travels its own way, whatever the birds do
      const birds = Array.from({ length: STREAMS }, (_, k) => ({ p: [k, 22, 0], v: [0, 0, 14], round: k * 1.57, spin: k * 2.4, bank: heavy(0), bond: heavy(0.9), was: null, join: heavy(0), wait: 0, goal: null }));
      let length = 3.5, push = 0, surge = 0;

      const drift = (t, a) => 0.62 * Math.sin(t + a) + 0.38 * Math.sin(1.73 * t + 2.1 * a); // -1..1, never quite repeating
      // ---- formations: now and then they all agree on a shape, hold it for a few bars, and let it go ----
      const ahead = (a, right, y) => [heart.p[0] + a * Math.sin(facing) + right * Math.cos(facing), y, heart.p[2] + a * Math.cos(facing) - right * Math.sin(facing)];
      // Nobody is placed in them: each group flies to its part with its own momentum, in its own time,
      // so a shape gathers, wobbles, loses a group for a moment, and falls apart the way it came
      const breathe = () => 1 + 0.16 * (swell - 0.4) + 0.14 * surge;
      const FORMS = [
        { name: 'funnel', pace: 0.26, length: 7.5, girth: 1, place(k, b, dt) { // stands on the water, faster at the foot
          const l = k / (STREAMS - 1), R = (8 + 27 * Math.pow(l, 0.9) + 1.5 * Math.sin(0.5 * clock + k * 2)) * breathe();
          b.spin += 31 / (R + 6) * dt;
          return ahead(R * Math.sin(b.spin), R * 1.15 * Math.cos(b.spin), 10 + 27 * l + 2.2 * Math.sin(b.spin + 0.3 * clock + k));
        } },
        { name: 'wheel', pace: 0.30, length: 3.2, girth: 0.15, place(k, b, dt) { // one great ring, upright, that you can fly through
          if (!k) wheel += 0.92 * dt;
          const a = wheel + k * Math.PI / 2, R = 23 * breathe() + 1.5 * Math.sin(3 * a);
          return ahead(5 * Math.sin(2 * a + 0.4 * clock), R * Math.cos(a), 30 + 0.25 * tune.x + R * Math.sin(a));
        } },
        { name: 'braid', pace: 0, length: 4.4, girth: 0.3, place(k, b, dt) { // four strands wound round each other, flying straight on with the camera alongside
          if (!k) wheel += 1.5 * dt;
          const a = wheel + k * Math.PI / 2, R = 14 * breathe() + 2 * Math.sin(0.7 * clock);
          return ahead(4 * Math.sin(clock + k), R * Math.cos(a), 26 + 0.4 * tune.x + 0.9 * R * Math.sin(a));
        } },
        { name: 'planet', pace: 0.22, length: 5.6, girth: 0.1, place(k, b, dt) { // each group on its own tilted orbit: a living globe
          b.spin += (1.25 + 0.12 * k) * dt;
          const tip = (k + 0.5) * Math.PI / STREAMS + 0.16 * clock, R = 20 * breathe(), c = R * Math.cos(b.spin), s = R * Math.sin(b.spin);
          return ahead(c * Math.cos(tip), c * Math.sin(tip) * 0.98 + 0.2 * s, 28 + 0.4 * tune.x + s * 0.97);
        } },
      ];
      let form = FORMS[0], wheel = 0, swell = 0, facing = 0; // (which way the shape is turned)

      function fly(dt) {
        clock += dt; if (form.name === 'braid') facing = mark.h;
        const E = clamp01(eye.x), S = clamp01(split.x), L = clamp01(low.x), G = clamp01(gather.x), go = 1 + 0.9 * surge;
        tune.go(want.tune, 0.6, dt); veer.go(0, 0.9, dt);
        // the heart: a wandering turn, a wandering height
        const speed = pace.x * mix(1, form.pace, E) * (1 - 0.65 * G) * go;
        const mx = mark.p[0] + mark.back[0] - heart.p[0], mz = mark.p[2] + mark.back[1] - heart.p[2], out = smooth(clamp01((Math.hypot(mx, mz) - 8) / 24)), pull = 9 * Math.max(E, G) * smooth(clamp01(Math.hypot(mx, mz) / 30)) / (Math.hypot(mx, mz) + 1);
        let home = Math.atan2(mx, mz) - heart.h; home -= Math.round(home / (2 * Math.PI)) * 2 * Math.PI;
        heart.h += ((0.30 + 0.22 * wide) * 1.5 * drift(clock * 0.27, luck) * (1 - 0.8 * out) + 1.35 * out * Math.tanh(1.5 * home) + veer.x) * (1 - 0.6 * E) * dt;
        const high = mix(31 + (4 + 5 * wide) * drift(clock * 0.33, luck + 9) + 0.6 * tune.x, 21, L);
        const y = heart.y; heart.y += (Math.max(22 - 2 * L, high) - heart.y) * ease(dt, 1.1);
        heart.v = [Math.sin(heart.h) * speed + mx * pull + mark.v[0], (heart.y - y) / dt, Math.cos(heart.h) * speed + mz * pull + mark.v[1]]; // (a shape gathers at centre stage)
        for (let c = 0; c < 3; c++) heart.p[c] += heart.v[c] * dt;
        heart.p[1] = heart.y;
        head = (head + 1) % KEEP;
        for (let k = 0; k < STREAMS; k++) {
          const b = birds[k], own = k % 2 ? -1 : 1, tier = 1.5 * (k - 1.5) * (1 - 0.8 * G) + (k === TUNE ? 0.7 * tune.x : 0);
          b.round += own * (0.55 + 0.13 * k) * (0.8 + 0.5 * wide) * go * dt;
          const away = mix(3, 16 + 12 * drift(clock * 0.19, k * 7 + luck), S) * (1 - 0.7 * G);
          const to = [away * Math.cos(b.round), tier + 0.20 * away * Math.sin(1.31 * b.round + k * 2), away * Math.sin(b.round)];
          // free, it follows the heart; called to a formation, it flies to its part in it. Each joins and leaves
          // when it's ready, and now and then one strays
          const called = want.eye ? (b.wait -= dt) < 0 : (b.wait += dt) < 0;
          const stray = clamp01((drift(clock * 0.37, k * 11 + luck) - 0.62) / 0.2);
          b.bond.go(mix(0.98, 0.93, wide) * (1 - clamp01(b.join.x)), 1.0, dt);
          b.join.go(called ? 1 - 0.6 * stray : 0, called ? (form.name === 'funnel' ? 0.9 : 1.3) : 0.9, dt);
          const J = clamp01(b.join.x), part = J > 0.002 ? form.place(k, b, go * dt) : null, was = b.goal;
          b.goal = [0, 1, 2].map(c => { const f = heart.p[c] + to[c]; return part ? mix(f, part[c], J) : f; });
          let a = [0, 0, 0], big = 0;
          for (let c = 0; c < 3; c++) {
            const pull = was ? Math.max(-45, Math.min(45, (b.goal[c] - was[c]) / dt)) : 0, lead = mix(heart.v[c], pull, J);
            a[c] = (lead + (b.goal[c] - b.p[c]) * mix(1.2, 2.6, J) - b.v[c]) * mix(2.4, 4.5, J); big += a[c] * a[c];
          }
          big = Math.min(1, mix(70, 110, J) / Math.sqrt(big + 1e-6)); // (a bird can only turn so hard)
          for (let c = 0; c < 3; c++) { b.v[c] += a[c] * big * dt; b.p[c] += b.v[c] * dt; }
          if (b.p[1] < 5) { b.p[1] += (5 - b.p[1]) * ease(dt, 0.2); b.v[1] = Math.max(b.v[1], 0); }
          const at = b.p;
          let bank = 0;
          if (b.was) {
            const dir = Math.atan2(at[0] - b.was[0], at[2] - b.was[2]);
            let d = dir - b.was[3]; d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI;
            bank = b.bank.go(Math.max(-1.1, Math.min(1.1, d / dt * 0.7)), 0.7, dt);
            b.was = [at[0], at[1], at[2], dir];
          } else b.was = [at[0], at[1], at[2], 0];
          trails.set([at[0], at[1], at[2], bank], (k * KEEP + head) * 4);
        }
      }
      for (let i = 0; i < KEEP; i++) fly(STEP);

      const mid = [...heart.p], seen = [...heart.p];
      function layPaths() {
        const span = length / STEP / (PATH - 1), part = owed / STEP;
        mid.fill(0);
        for (let k = 0; k < STREAMS; k++) for (let j = 0; j < PATH; j++) {
          const b = Math.min(KEEP - 3, j * span + 1 - part), i = Math.floor(b), f = b - i; // (between steps, so it never judders)
          const p = (k * KEEP + (head - i + KEEP) % KEEP) * 4, n = (k * KEEP + (head - i - 1 + KEEP) % KEEP) * 4, o = (k * PATH + j) * 4;
          for (let c = 0; c < 4; c++) pathData[o + c] = trails[p + c] * (1 - f) + trails[n + c] * f;
          for (let c = 0; c < 3; c++) mid[c] += pathData[o + c] / (PATH * STREAMS);
        }
        // one flock: they all but share a path, looser towards the tail and the fuller the music. A formation is what parts them
        for (let j = 0; j < PATH; j++) for (let c = 0; c < 4; c++) {
          let all = 0; for (let k = 0; k < STREAMS; k++) all += pathData[(k * PATH + j) * 4 + c] / STREAMS;
          for (let k = 0; k < STREAMS; k++) { const o = (k * PATH + j) * 4 + c; pathData[o] = mix(pathData[o], all, clamp01(birds[k].bond.x) * (1 - 0.18 * wide * j / PATH)); }
        }
        // holding back, everyone winds in towards the middle; let go, and they are flung out to where they were going
        const g = clamp01(gather.x), hold = 1 - 0.84 * g;
        for (let o = 0; o < pathData.length; o += 4) for (let c = 0; c < 3; c++) pathData[o + c] = mid[c] + (pathData[o + c] - mid[c]) * hold;
        const down = low.x; // in a real silence it settles lower, but never flattens
        if (down > 0.001) for (let o = 1; o < pathData.length; o += 4) pathData[o] = mix(pathData[o], 4 + 0.7 * pathData[o], down);
      }

      // ---- the camera is staged. It never follows the birds: it makes its own moves round the mark, a dolly, a crane
      // or a tracking shot, each sweeping into the next, and they fly through the frame it has set up. It
      // hears no beat, only how much is going on: that sets its pace. And it always stays below them: from above, a flock is only a stain on the water.
      // Angles are measured from the way the mark travels: 0 is behind it, half a turn is out in front ----
      let R = [1, 0, 0], U = [0, 1, 0], F = [0, 0, 1];
      const H = Math.PI;
      const SHOTS = { // where the move ends: angle, distance, height; lens, seconds, how fast the stage travels (m/s)
        wake:   { to: [0.15, 40, 4],       lens: 1.05, for: 9,  go: 20 },  // rush in from behind, skimming the water
        beside: { to: [1.45, 48, 3],       lens: 1.15, for: 10, go: 20 },  // race alongside
        toward: { to: [0.88 * H, 46, 4],   lens: 1.10, for: 10, go: 18 },  // backwards, with them coming at you
        among:  { to: [0.60, 28, 12],      lens: 0.95, for: 8,  go: 16 },  // right in under them
        rise:   { to: [1.10, 60, 15],      lens: 1.10, for: 9,  go: 14 },  // crane up
        stand:  { to: [0.70 * H, 56, 3],   lens: 1.05, for: 8,  go: 6 },   // slow right down, and let them rip past
        far:    { to: [1.60, 64, 4],       lens: 1.30, for: 10, go: 11 },
        drift:  { to: [1.10, 60, 9],       lens: 1.20, for: 11, go: 12 },
        breath: { to: [0.85, 42, 4],       lens: 1.25, for: 10, go: 4 },   // holding back: creep in
        // the formations are what the camera is for: it's in place within a few seconds, low and near enough that they
        // don't fit in the frame, and then keeps creeping in. Each has two or three set-ups and never gets the same one twice running.
        // face: the side of the shape it wants, tilt: how far it looks up
        funnel: { to: [1.0, 56, 2.6],  lens: 1.22, for: 4,   go: 2, tilt: 0.25, creep: 0.7 },             // its foot on the horizon, its mouth out of the top of the frame
        mouth:  { to: [0.8, 36, 2.2],  lens: 0.95, for: 4.5, go: 2, tilt: 0.58, creep: 0.4 },             // under the rim, looking up into it
        circle: { to: [1.7, 66, 8],    lens: 1.25, for: 6,   go: 2, tilt: 0.17, creep: 1.2 },             // a long run round it, closing in
        wheel:  { to: [0.6, 42, 2.6],  lens: 1.15, for: 4,   go: 3, tilt: 0.42, creep: 0.4, face: 0.12 }, // square on, standing on its reflection
        rake:   { to: [0.8, 35, 2.2],  lens: 1.05, for: 4.5, go: 3, tilt: 0.58, creep: 0.4, face: 0.62 }, // from beside its foot, towering
        braid:  { to: [0.9, 40, 3],    lens: 1.15, for: 6,   go: 17, tilt: 0.36, creep: 0.4, face: 1.35 }, // alongside
        into:   { to: [0.9, 32, 3],    lens: 1.10, for: 6,   go: 17, tilt: 0.34, creep: 0.4, face: 2.65 }, // out in front, as it winds towards you
        planet: { to: [0.8, 50, 3],    lens: 1.22, for: 5,   go: 2, tilt: 0.38, creep: 0.5, face: 0.7 },
        moon:   { to: [1.0, 40, 2.2],  lens: 1.05, for: 5.5, go: 2, tilt: 0.52, creep: 0.3, face: 0.7 },  // right under it
      };
      const SETUPS = { funnel: ['funnel', 'mouth', 'circle'], wheel: ['wheel', 'rake'], braid: ['braid', 'into'], planet: ['planet', 'moon'] };
      const used = {};
      const wrap = a => a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI;
      let shot = 'far', shotAge = 0, way = 1, yaw = 0, from = [1.9, 84, 6, 1.4], to = [1.6, 66, 4, 1.4], at = from;
      const cam = [0, 5, 0], ang = glide(from[0]), far = glide(from[1]), up = glide(from[2]), speed = glide(9), drive = glide(0.4), hold = [glide(0), glide(0)];
      const pitch = glide(0.1), roll = glide(0), tilt = glide(0.1), face = [glide(0), glide(24), glide(0)];
      function take(name, must) { if (name !== shot && (must || shotAge > 5)) {
        const s = SHOTS[name], side = Math.abs(wrap(s.to[0] - at[0])) <= Math.abs(wrap(-s.to[0] - at[0])) ? 1 : -1; // the shorter way round
        let turn = wrap(side * s.to[0] - at[0]);
        turn = Math.sign(turn || 1) * Math.min(1.7, Math.max(name === 'breath' ? 0.15 : 0.6, Math.abs(turn))); // always a real arc
        if (s.tilt !== undefined) {
          if (form.name === 'braid') { // it flies the way the stage travels, so the camera goes round to its side
            const near = [1, -1].map(q => wrap(q * s.face - at[0])).sort((a, b) => Math.abs(a) - Math.abs(b))[0];
            turn = Math.sign(near || 1) * Math.min(1.5, Math.max(0.35, Math.abs(near)));
          } else { turn = side * s.to[0]; if (!second) facing = mark.h + at[0] + turn - Math.sign(turn) * (s.face || 0); }
          way = Math.sign(turn);
        }
        from = at; to = [at[0] + turn, s.to[1], s.to[2], s.lens];
        shot = name; shotAge = 0;
      } }
      const stage = name => { const c = SETUPS[name].filter(x => x !== used[name]); return (used[name] = c[Math.floor(Math.random() * c.length)]); };
      function watch(dt) {
        const s = SHOTS[shot], u = smooth(clamp01(shotAge / s.for)), E = clamp01(eye.x);
        const live = mix(0.65, 1.2, clamp01(drive.go(0.55 * wide + 0.45 * thump, 1.2, dt))); // how lively it moves
        shotAge += (s.tilt === undefined ? live : 1) * dt;
        // the stage travels in a long, slow curve. For a formation it comes to rest around it
        mark.h += 0.10 * drift(clock * 0.11, luck + 4) * (1 - 0.8 * E) * dt;
        const v = speed.go(s.go * live, 1.5, dt);
        mark.v = [Math.sin(mark.h) * v, Math.cos(mark.h) * v];
        for (let c = 0; c < 3; c += 2) mark.p[c] += ((c ? Math.cos : Math.sin)(mark.h) * v + hold[c / 2].go(softly(0.6 * (heart.p[c] - mark.p[c]), 11) * E, 0.9, dt)) * dt;
        at = from.map((x, i) => mix(x, to[i], u));
        if (s.creep) { const t = Math.min(13, Math.max(0, shotAge - 0.6 * s.for)); at[0] += 0.05 * way * t; at[1] -= s.creep * t; } // (the joins between moves are rounded off here)
        const a4 = mark.h + H + ang.go(at[0], 1.0, dt);
        far.go(at[1], 1.0, dt); up.go(at[2], 1.0, dt); zoom.go(at[3], 1.0, dt);
        cam[0] = mark.p[0] + far.x * Math.sin(a4); cam[2] = mark.p[2] + far.x * Math.cos(a4); cam[1] = Math.max(2, up.x);
        mark.back = [-18 * Math.sin(a4), -18 * Math.cos(a4)]; // they circle a little upstage: over your head now and then, but not for long

        // the frame is composed on the stage, and only leans towards the birds: they cross it, leave its edge, come back
        const G = clamp01(gather.x), lean = mix(0.35, 0.85, G), to3 = [mix(mix(mark.p[0], mid[0], lean), (form.name === 'braid' ? mid : heart.p)[0], E), mix(24, mid[1], mix(0.5, 1, G)), mix(mix(mark.p[2], mid[2], lean), (form.name === 'braid' ? mid : heart.p)[2], E)];
        for (let c = 0; c < 3; c++) face[c].go(c === 1 ? to3[c] : to3[c] - mark.p[c], 1.2, dt);
        const dx = mark.p[0] + face[0].x - cam[0], dz = mark.p[2] + face[2].x - cam[2], d = Math.hypot(dx, dz);
        const was = yaw; yaw = Math.atan2(dx, dz);
        const lift = Math.atan2(face[1].x - cam[1], Math.max(d, 14));
        const free = mix(0.62, 0.85, G) * lift - 0.02 + 0.4 * Math.max(0, lift - 0.5);
        tilt.go(s.tilt === undefined ? free : s.tilt, s.tilt === undefined ? 0.35 : 0.9, dt);
        pitch.go(tilt.x, 0.5, dt);
        roll.go(softly(-0.45 * wrap(yaw - was) / Math.max(dt, 1e-3), 0.13), 0.9, dt); // it banks into its turns
        const a = yaw, p = pitch.x, cr = Math.cos(roll.x), sr = Math.sin(roll.x);
        F = [Math.sin(a) * Math.cos(p), Math.sin(p), Math.cos(a) * Math.cos(p)];
        const r0 = [Math.cos(a), 0, -Math.sin(a)], u0 = cross(F, r0);
        R = r0.map((x, c) => x * cr + u0[c] * sr); U = u0.map((x, c) => x * cr - r0[c] * sr);
      }
      layPaths(); watch(0.001);

      // ---- the music ----
      const hits = M.makeHits(), tension = M.makeTension(), rings = [];
      let still = 0, pitchOf = 0.5, side = 1, rest = 0.3, usual = 0, sincePluck = 9, fresh = 0, usualNote = 0, thud = 0, whole = 0, second = false, ticks = 0, sectionAge = 0, lastForm = -1, event = 0, liftFast = 0.3, liftSlow = 0.3, strum = 0, drummed = 0, groove = 0, suits = 1, ringAge = 9, tightAge = 0, plucked = 0, beatAge = 0, present = 0, linked = false;
      const parts = [0, 0];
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
        thump += ((beatAge < 0.9 ? 1 : 0) - thump) * ease(dt, beatAge < 0.9 ? 1.6 : 0.5); // is there a beat going on?

        // light at the front edge; from there it travels. One part of the sound to each group
        // (a range counts only if it's really sounding, and really a note: each one is scaled up to its own loudest)
        const held = (from, to, tone, loud) => {
          let v = 0;
          for (let b = from; b <= to; b++) v = Math.max(v, smooth(clamp01((ba.tonal[b] - tone) / 0.35)) * clamp01((ba.energy[b] - loud) / 0.18) * (0.25 + 0.75 * clamp01((ba.env[b] - 0.2) / 0.7)));
          return v * on;
        };
        const deep = Math.max(ba.energy[0] > 0.35 ? hits.band[0] : 0, ba.energy[1] > 0.35 ? hits.band[1] : 0), song = held(2, 5, 0.26, 0.10);
        parts[0] += (Math.max(held(0, 1, 0.08, 0.32), 0.75 * deep) - parts[0]) * ease(dt, 0.05);
        parts[1] += (song - parts[1]) * ease(dt, song > parts[1] ? 0.05 : 0.14);
        // what lights them is something being played: a note flares and settles to an ember while it's held.
        // (Lit for as long as it lasts, there'd be no moment without colour, and nothing left for a new note to do.)
        // New means new against the last few seconds, so busy music has to stand out from itself
        let struck_ = 0; for (let b = 2; b < 6; b++) struck_ = Math.max(struck_, ba.energy[b] > 0.10 ? ba.onset[b] : 0);
        fresh = Math.max(fresh * Math.exp(-dt / 0.26), clamp01(2.2 * (struck_ - 0.5 * usualNote)));
        usualNote = Math.max(usualNote * Math.exp(-dt / 1.6), struck_);
        thud = Math.max(thud * Math.exp(-dt / 0.24), deep);
        glow[BASS] = 0.12 * parts[0] + 0.85 * thud; glow[TUNE] = parts[1] * (0.13 + 1.15 * fresh);
        // strums: only the ones that stand out from what has been going on, and never so many that they touch
        let pluck = 0; for (let b = 2; b < 6; b++) pluck = Math.max(pluck, ba.energy[b] > 0.12 ? ba.onset[b] : 0);
        sincePluck += dt; usual *= Math.exp(-dt / 1.2);
        if (pluck > Math.max(0.16, 0.6 * usual) && sincePluck > 0.13) { glow[STRUM] = 0.45 + 0.75 * clamp01(pluck); usual = Math.max(usual, pluck); sincePluck = 0; }
        glow[TREBLE] = Math.max(glow[TREBLE], Math.max(hits.band[6], hits.band[7]));
        if (beat.hit) glow[snare ? SNARE : KICK] = Math.max(glow[snare ? SNARE : KICK], 0.35 + 0.75 * beat.hit);
        else if (beat.nudge) glow[KICK] = Math.max(glow[KICK], 0.55 * beat.nudge);

        // the beat drives the flight, and a snare turns it
        if (beat.hit) push = Math.max(push, beat.hit);
        push *= Math.exp(-dt / 0.24); surge += (push - surge) * ease(dt, 0.035);
        if (snare && beat.hit) { side = -side; veer.v += side * 3.4 * beat.hit; }

        let sum = 0, at = 0, best = 0;
        for (let c = 146; c < 330; c++) best = Math.max(best, ba.white[c]);
        if (best > 150) {
          for (let c = 146; c < 330; c++) { const w = Math.pow(Math.max(0, ba.white[c] - 128) / (best - 128), 5); sum += w; at += w * c; }
          pitchOf += ((at / sum - 146) / 184 - pitchOf) * ease(dt, 0.12);
        }
        want.tune = (pitchOf - 0.45) * 26 * on;

        swell += (clamp01(0.5 * (ba.env[0] + ba.env[1])) * on - swell) * ease(dt, 0.25);

        // the passage
        const full = clamp01(0.62 * ba.lift + 0.38 * ba.level) * on;
        wide += (smooth(clamp01((full - 0.30) / 0.42)) - wide) * ease(dt, 1.4);
        rest += (mix(0.20, 0.27, wide) * mix(1, 0.40, want.tight) - rest) * ease(dt, 0.3);
        want.low = still > 2.4 ? 1 : 0;
        want.pace = want.low ? 9 : mix(13, 23, wide);
        sectionAge += dt;
        present = still > 0.05 ? 0 : present + (clamp01((ba.level - 0.10) / 0.20) - present) * ease(dt, 1.2); // is there really music?
        if (tension.tight > 0.35) { tightAge += dt; plucked = Math.min(1, plucked + 0.35 * (hits.owner > 1 ? ba.onset[hits.owner] : 0)); } else tightAge = plucked = 0;
        plucked *= Math.exp(-dt / 1.5);
        want.tight = tension.tight * (1 - 0.80 * plucked * smooth(clamp01((tightAge - 3) / 2.5))) * (1 - 0.85 * thump) * (1 - smooth(clamp01((tightAge - 5) / 3))) * (1 - smooth(clamp01((still - 1.4) / 1.2))); // (a short breath in is tension; a long one with notes in it is music)
        // ---- formations play what is happening. Each suits a kind of passage, and what calls one up is the
        // music changing: it drops, it opens up, the drums come in or fall away ----
        liftFast += (ba.lift - liftFast) * ease(dt, 0.8); liftSlow += (ba.lift - liftSlow) * ease(dt, 7);
        let struck = 0; for (let b = 2; b < 7; b++) struck = Math.max(struck, hits.band[b]);
        strum = Math.min(1, strum * Math.exp(-dt / 2.5) + 0.045 * struck);
        const rise = clamp01((liftFast - liftSlow) * 3), sing = clamp01((ba.tone * 1.6 - 0.25) / 0.65);
        const fits = [
          0.05 + 1.15 * smooth(rise) * (0.5 + 0.5 * wide),                            // funnel: it opens right up
          thump * (0.45 + 0.5 * wide) * (1 - 0.6 * rise),                     // wheel: a groove, going round
          strum * (0.40 + 0.60 * sing) * (1 - 0.35 * thump * wide),           // braid: many notes, weaving
          sing * (1 - thump) * (1 - 0.75 * strum) * 1.25,                       // planet: held chords, no drums
        ];
        const was = drummed; drummed += ((beatAge < 1.6 ? 1 : 0) - drummed) * ease(dt, 1.2);
        event = Math.max(0, event - dt);
        groove = drummed > 0.8 && rise < 0.35 ? groove + dt : 0;
        if (groove > 8 && groove - dt <= 8) event = 4; // a beat that has settled in
        if (rise > 0.6 || (was < 0.5) !== (drummed < 0.5)) event = 4;
        const call = drop => {
          let best = -1; fits.forEach((f, i) => { const x = f + (drop && i === 0 ? 0.5 : 0) - (i === lastForm ? 0.3 : 0); if (best < 0 || x > best) { best = x; suits = i; } });
          lastForm = suits; form = FORMS[suits]; suits = Math.max(0.3, fits[lastForm]); event = 0;
          want.eye = 1; sectionAge = 0; whole = 0; second = false;
          birds.forEach((b, k) => { b.wait = drop ? 0 : (form.name === 'funnel' ? 0.8 : 1.8) * Math.random(); b.goal = null; }); // on a drop all at once, otherwise as they notice
          take(stage(form.name), true);
        };
        const calm = (tension.tight < 0.2 || tightAge > 5) && still < 0.5, onset = beat.hit > 0.4 || thump < 0.3 && (struck > 0.2 || strum < 0.2);
        if (!want.eye) {
          // (or with no change at all, because the music suits one: the better it suits, the sooner)
          const best = Math.max(...fits.filter((_, i) => i !== lastForm));
          if (calm && onset && present > 0.5 && (event > 0 && sectionAge > 22 || best > 0.55 && sectionAge > 42 - 18 * clamp01((best - 0.6) / 0.5))) call();
        } else {
          // (counted from when it's all there: it stays to be looked at, unless the music falls away under it)
          if (length > 0.85 * form.length && birds.every(b => b.join.x > 0.35)) whole += dt;
          const stay = form.name === 'funnel' ? 10 : 8, over = fits[lastForm] < 0.5 * suits && whole > stay, moved = event > 0 && whole > stay, fell = sectionAge > 4 && (liftFast - liftSlow < -0.28 || present < 0.25);
          if (!second && whole > 5 && (form.name === 'funnel' || form.name === 'planet')) { second = true; take(stage(form.name), true); } // and a second look at it
          if ((over || moved || whole > stay + 5 || sectionAge > 26) && (onset || whole > stay + 7) || fell || still > 0.35) {
            const next = Math.max(...fits.filter((_, i) => i !== lastForm));
            if (calm && !linked && present > 0.5 && next > 0.65 && (over || moved) && !fell) { call(); linked = true; } // the music has turned into something else, and so do they
            else {
              want.eye = 0; sectionAge = 0; event = 0; linked = false; if (beat.hit) push = 1.4;
              birds.forEach(b => { b.wait = -(beat.hit > 0.8 ? 0.3 : still > 0.3 ? 0.8 : 2.2) * Math.random(); }); // a hard hit scatters them, otherwise they peel off
              take(still > 0.35 ? 'far' : form.name === 'wheel' ? 'wake' : wide < 0.35 ? 'drift' : ['wake', 'toward', 'stand'][Math.floor(Math.random() * 3)]);
            }
          }
        }
        // the edit: wide, then close, then wide. Full music is watched from near and low, quiet from far away
        if (want.low) take('far');
        else if (!want.eye && want.tight > 0.4) take('breath');
        else if (!want.eye && (shotAge > SHOTS[shot].for * mix(1.1, 0.8, wide) && (beat.hit > 0.4 || shotAge > SHOTS[shot].for * 1.15) || shot === 'breath' && want.tight < 0.2)) {
          const close = ['wake', 'among', 'beside'], open_ = ['toward', 'rise', 'stand'], quiet = ['far', 'drift', 'beside', 'rise'];
          const next = (wide < 0.35 ? quiet : close.includes(shot) ? open_ : close).filter(n => n !== shot);
          take(next[Math.floor(Math.random() * next.length)]);
        }
        want.split = want.eye ? 1 : mix(0.38, 1, wide);
        if (tension.drop) { push = 1.8; glow[KICK] = 1.25; split.v += 2; call(true); ring(mid[0], mid[2], 1.6); }

        ringAge += dt;
        if (ba.lowTransient > 0.5 && ringAge > 0.7) { ringAge = 0; ring(mid[0] + 14 * (Math.random() - 0.5), mid[2] + 14 * (Math.random() - 0.5), 0.45 + 0.5 * ba.lowTransient); }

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

      const FADE = [9, 0.055, 9, 0.07, 0.15, 0.12]; // s, how long each kind of light lasts (bass and tune last as long as they're held)
      return {
        resize(w, h) {
          const sw = Math.round(w / 2), sh = Math.round(h / 2);
          if (!main) { main = glc.target(w, h); mirror = glc.target(sw, sh); } else { main.resize(w, h); mirror.resize(sw, sh); }
          bloom.resize(w, h); halo.resize(w, h);
        },
        update(dt, audio) {
          now += dt;
          hear(dt, audio.bands);
          pace.go(want.pace, 1.5, dt);
          eye.go(want.eye, 2.2, dt); split.go(want.split, want.split > split.x ? 0.9 : 1.6, dt); tight.go(want.tight, 0.9, dt); gather.go(want.tight > 0.35 ? want.tight : 0, want.tight > 0.35 ? 1.1 : 0.38, dt); low.go(want.low, want.low ? 4 : 2, dt);
          turn += dt * mix(0.6, 1.0, wide) * (1 + 0.8 * surge);
          for (owed += dt; owed >= STEP; owed -= STEP) fly(STEP);
          // (called to a shape they close up first and then string out round it, so its tail is never still somewhere else)
          const long = want.eye ? (sectionAge < 1.2 ? 2.2 : form.length) : Math.min(5, BODY / pace.x);
          length += Math.min(1.15 * dt, (long - length) * ease(dt, 0.7));
          size.go(mix(mix(mix(8.6, 10.6, wide), 6.4, clamp01(eye.x)), 5.2, tight.x) * mix(1, 0.75, low.x), 0.8, dt);
          girth.go(clamp01(eye.x) * form.girth, 1.5, dt);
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
            view(pBird).tex('uPath', pathTex, 0).tex('uHeard', heardTex, 1).v3('uEye', ...cam).f('uPx', target.h).f('uRadius', size.x).f('uTurn', turn)
              .f('uLoose', mix(1, 0.55, tight.x)).f('uRest', rest).f('uFlip', flip).f('uGain', gain).f('uRound', girth.x).f('uBeat', 1.6).f('uNote', 1.1).f('uApart', clamp01(eye.x)).f('uTint', 0.10 + 0.22 * wide);
            gl.uniform3fv(gl.getUniformLocation(pBird.handle, 'uInk'), ink.subarray(0, 33));
            pBird.bind();
            gl.bindVertexArray(vao);
            gl.drawArrays(gl.POINTS, 0, count);
          };
          const near = Math.hypot(mid[0] - cam[0], mid[1] - cam[1], mid[2] - cam[2]);
          flock(main, 1, BIRDS, mix(mix(0.62, 1, smooth(clamp01((near - 18) / 34))), 0.95, clamp01(eye.x)));
          flock(mirror, -1, BIRDS / 2, 2);
          gl.disable(gl.BLEND);
          bloom.render(main.tex, glc.width, glc.height, 0.45); halo.render(main.tex, glc.width, glc.height, 0.15);
          const ringData = new Float32Array(RINGS * 4);
          rings.forEach((w, i) => ringData.set([w.x, w.z, w.r, w.power], i * 4));
          view(pShow).tex('uSrc', main.tex, 0).tex('uMirror', mirror.tex, 1).tex('uBloom', bloom.tex, 2).tex('uHalo', halo.tex, 3)
            .v3('uAir', ink[33], ink[34], ink[35]).v3('uFlock', ...mid).v3('uLit', ink[24], ink[25], ink[26]).f4v('uRings', ringData).v2('uRes', glc.width, glc.height).v3('uEye', ...cam).f('uGlow', clamp01(0.4 * wide + 0.5 * hits.beat));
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
