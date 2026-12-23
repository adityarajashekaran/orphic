/* ORPHIC scene — MURMURATION II · black water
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
 *            and the birds flying as high as the tune turn to the light: it climbs and falls through the flock
 *   notes    a bright head and a tail, low notes on the low birds and high notes on the high ones
 *   hats     sparks on single birds along the edges
 *   bass     slow swells of light, and rings on the water
 *   fullness one body roaming the water, or four groups that split, cross and rejoin
 *   holding back, and the drop   it winds into a ball, bursts, and spins up into a funnel
 *   silence  it comes down until it nearly meets its own reflection, and any formation lets go
 *
 * Colour: starlings are iridescent, so the colour is in the angle and sweeps down the body as they turn.
 * How far it sweeps is the music's: nearly silver when quiet, the whole plumage at full height. Darkness
 * is the base, the haze is always another hue than the birds, and a new plumage runs from front to tail.
 *
 * High is up, whatever shape they are in: people hear pitch as height. It is only ever light, on birds that
 * are already there, soft at the edges. While something sings the others dim, and all of it makes way for a beat.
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
  const HEARD = 256, ROWS = 12, TICK = 0.01; // the last 2.5 s: eight bands, kick, snare, how high the tune is, how much it sings
  const RINGS = 5;
  const LEVELS = 7;         // heights in the flock, evenly full of birds
  const SHEEN = 64;         // steps of colour in a plumage
  const BODY = 60;          // m from the first bird of a group to the last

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
  uniform float uBeat, uNote, uLane, uTell, uLevel[${LEVELS}];
  uniform vec3 uMid;
  uniform sampler2D uCoat;          // the sheen of the feathers, low notes to high: the plumage it had, the one it has
  uniform vec3 uInk[6];             // low, middle and high notes; the beat; its answer; the body at rest
  uniform float uOpen, uMoult;      // how much of its colour the music has let out; how far a new plumage has spread
  uniform float uAspect, uPx, uZoom, uRadius, uTurn, uTime, uLoose, uRest, uSwell, uSpark, uFlip, uGain, uRound, uCrisp, uHush;
  flat out vec4 vBird;
  flat out vec3 vLight;
  ${NOISE3}
  vec4 along(int k, float s) {
    float x = clamp(s, 0.0, 0.9999) * ${PATH - 1}.0; int i = int(x);
    return mix(texelFetch(uPath, ivec2(i, k), 0), texelFetch(uPath, ivec2(i + 1, k), 0), x - float(i));
  }
  vec3 coat(float x, float moult) {
    x = clamp(x, 0.0, 0.9999) * ${SHEEN - 1}.0; int i = int(x); float f = x - float(i);
    return mix(mix(texelFetch(uCoat, ivec2(i, 0), 0).rgb, texelFetch(uCoat, ivec2(i + 1, 0), 0).rgb, f),
               mix(texelFetch(uCoat, ivec2(i, 1), 0).rgb, texelFetch(uCoat, ivec2(i + 1, 1), 0).rgb, f), moult);
  }
  float heard(int row, float ago) { // seconds ago
    float x = clamp(ago / ${TICK}, 0.0, ${HEARD - 2}.0); int i = int(x);
    return mix(texelFetch(uHeard, ivec2(i, row), 0).r, texelFetch(uHeard, ivec2(i + 1, row), 0).r, x - float(i));
  }
  void main() {
    uint id = uint(gl_VertexID);
    vec3 h = vec3(mixed(uvec3(id, id * 7u + 3u, 11u)) >> 8u) / 16777215.0, g = vec3(mixed(uvec3(id, 5u, id * 3u + 1u)) >> 8u) / 16777215.0;
    vec3 e = vec3(mixed(uvec3(id * 3u + 7u, id, 23u)) >> 8u) / 16777215.0;
    float pick = fract(float(id) * 0.61803); int k = pick < 0.17 ? 0 : pick < 0.41 ? 1 : pick < 0.69 ? 2 : 3; // (the wide rings need more)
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
    p += (g + h.zxy + e - 1.5) * uRadius * girth * mix(0.10, 0.42, s * s) * (1.0 - 0.6 * uCrisp); // (a tornado's rings have edges)

    // ---- light: which birds are turning, and what they turned for ----
    float face = 0.5 + 0.5 * sin(6.0 * swirl(c * 1.3 + vec3(uTurn * 0.2, 7.0, 1.0)).y + 2.0 * roll); // bright side to you, or not
    // a starling's feathers are iridescent, like oil on water: the colour is in the angle, so it
    // runs down the body with every turn. The fuller the music, the wider the sweep
    vec3 back = normalize(over + 0.55 * big + 0.30 * small + 0.25 * (e - 0.5));
    float tilt = abs(dot(back, normalize(uEye - p)));
    float moult = smoothstep(0.0, 0.25, uMoult * 1.3 - s - 0.05 * e.z); // a new plumage runs from the front to the tail
    vec3 sheen = coat(0.12 + 0.10 * float(k) * uOpen + mix(0.16, 0.78, uOpen) * tilt, moult);
    sheen = mix(vec3(dot(sheen, vec3(0.30, 0.50, 0.20))) * vec3(0.92, 0.97, 1.10), sheen, mix(0.30, 1.0, uOpen));
    float shy = 0.7 + 0.6 * g.z, lead = 0.05 * q.x;  // (no front is ruler straight)
    float front = clamp(s + lead + 0.06 * (e.x - 0.5), 0.0, 1.0), rear = clamp(1.0 - s + lead + 0.06 * (e.x - 0.5), 0.0, 1.0);
    float kick = heard(8, 0.40 * front * front) * (1.15 - 0.55 * front), snare = heard(9, 0.36 * rear * rear) * (1.15 - 0.55 * rear);
    // Notes light birds by how high they fly: low notes underneath, high ones on top, however the body
    // twists. (High is up: hearing and sight agree on that more than on anything else)
    float up = dot(p - uMid, uUp), l = 0.0;             // 0 the lowest birds in the flock, 1 the highest
    for (int i = 0; i < ${LEVELS - 1}; i++) l += clamp((up - uLevel[i]) / max(uLevel[i + 1] - uLevel[i], 0.05), 0.0, 1.0);
    l = l / ${LEVELS - 1}.0 + 0.04 * small.y + 0.08 * (h.y - 0.5); // (birds, not stripes)
    float ago = s * 0.6 + 0.05 * e.y;
    vec3 tones = vec3(0.0);
    for (int i = 0; i < 7; i++) {                       // struck: a bright head, and a tail in its colour
      float n = heard(i + 1, ago); if (n < 0.01) continue;
      float at = 0.08 + 0.84 * float(i) / 6.0, x = (l - at) / uLane;
      float first = clamp((n - heard(i + 1, ago + 0.06)) * 1.6, 0.0, 1.0);
      vec3 hue = coat(0.05 + 0.90 * at + 0.18 * (tilt - 0.5) * uOpen, moult);
      tones += mix(hue, hue / max(hue.r, max(hue.g, hue.b)) * 0.55 + 0.55, 0.55 * first) * n * (0.8 + 0.9 * first) * exp(-x * x);
    }
    // sung: the birds at the height of the tune turn to the light, so its shape runs down the flock
    float sung = heard(11, ago), high = heard(10, ago), y = (l - mix(0.10, 0.90, high)) / (0.15 + 0.06 * sung);
    vec3 song = coat(0.12 + 0.80 * high + 0.16 * (tilt - 0.5) * uOpen, moult);
    tones += (song + 0.18 * sung) * sung * exp(-y * y) * 1.25;
    float edge = smoothstep(0.75, 1.0, abs(q.x)), tick = fract(sin(float(id % 9973u) * 12.9898 + floor(uTime * 20.0) * 78.233) * 43758.5453);

    vec3 light = sheen * uRest * mix(0.8, 1.1, uOpen)
               * (0.35 + 0.95 * face * face) * (0.75 + 0.45 * uSwell * sin(s * 9.0 - uTurn * 1.8));
    tones /= 1.0 + 0.7 * max(tones.r, max(tones.g, tones.b));
    tones = mix(vec3(dot(tones, vec3(0.30, 0.50, 0.20))) * vec3(0.95, 1.0, 1.12), tones, mix(0.40, 1.0, smoothstep(0.1, 0.6, uOpen))); // (quiet music is nearly silver)
    light *= 1.0 - uTell;                                // while something is being said, the rest listen
    light += tones * (0.45 + 0.55 * face) * uNote * (1.0 - 1.6 * uHush); // (and it makes way for a beat)
    // for an instant everyone dims, and the beat runs through them: a kick from the front, a snare from the tail
    light *= 1.0 - uHush;
    light += uInk[3] * kick * (0.35 + 0.65 * face) * uBeat;
    light += uInk[4] * snare * (0.35 + 0.65 * (1.0 - face)) * uBeat * 0.9;
    light += uInk[2] * uSpark * edge * step(0.90, tick) * 2.2;
    light *= shy;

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
  uniform vec3 uRight, uUp, uFwd, uEye, uAir, uSky, uFlock, uLit, uCast;
  uniform vec4 uRings[${RINGS}];    // where on the water, how far out, how strong
  uniform vec2 uRes;
  uniform float uAspect, uZoom, uTime, uGlow, uOpen;
  void main() {
    vec2 q = (vUV * 2.0 - 1.0) * vec2(uAspect, 1.0) / uZoom;
    vec3 d = normalize(uFwd + uRight * q.x + uUp * q.y);
    vec3 col = texture(uSrc, vUV).rgb + texture(uBloom, vUV).rgb * 0.50 + texture(uHalo, vUV).rgb * 0.45;
    float up = abs(d.y);
    vec3 air = uSky * 1.5 * (0.7 + 1.1 * exp(-up * 1.8)) + mix(vec3(dot(uAir, vec3(0.33))), uAir, 0.78) * 1.7 * (1.7 * exp(-up * 9.0) * (0.35 + uGlow) + 1.1 * exp(-up * 3.0) * (0.6 + 0.6 * uGlow)) * mix(0.45, 1.0, uOpen); // the air over the water holds a little of the light
    // a flash that size lights the haze behind it and the water below it
    vec3 at = uFlock - uEye; float near_ = max(0.0, dot(normalize(d.xz + 1e-5), normalize(at.xz + 1e-5)));
    air += uCast * pow(near_, 6.0) * (0.16 * exp(-up * 7.0) + 0.05 * exp(-up * 2.0));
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
      float under = length(w - uFlock.xz) / (14.0 + 0.8 * uFlock.y);
      col += uCast * exp(-under * under) * (0.05 + 9.0 * length(n)) * far;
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

  // Plumages, chosen by the mood of the music: major, bright, driving (0..1). Each is a whole room:
  // the sheen of the feathers from low notes to high, the kick, the snare, the haze on the horizon
  // and the dark above it. The haze is never the colour of the flock: against another hue, both glow
  const FEATHERS = [
    { name: 'starling',  mood: [0.45, 0.42, 0.45], coat: ['4a1fd0', '1f62f0', '10b4a6', '9be27c', 'ffe08a'], ink: ['ff6f4e', 'dca0ff', '2a0c34', '07050f'] },
    { name: 'velvet',    mood: [0.38, 0.36, 0.72], coat: ['6a0c48', 'c4164e', 'ff5a48', 'ffa070', 'ffe2c0'], ink: ['ffc56a', '62c4ff', '2a0716', '080307'] },
    { name: 'nacre',     mood: [0.62, 0.42, 0.18], coat: ['5a6cd0', 'a08cf0', 'f0a8cc', 'ffd2b0', 'dcfff2'], ink: ['ffa07c', 'a4dcff', '141a38', '05060e'] },
    { name: 'absinthe',  mood: [0.52, 0.56, 0.52], coat: ['064e6a', '08a084', '6cd45c', 'e4e45c', 'fff4c4'], ink: ['ff5a96', 'b8a4ff', '03262a', '020a0c'] },
    { name: 'midnight',  mood: [0.55, 0.50, 0.80], coat: ['2a18d0', '7a1cf0', 'e02cc4', 'ff6a90', 'ffc49c'], ink: ['24dce4', 'ffdc84', '180a40', '06030f'] },
    { name: 'gilt',      mood: [0.82, 0.44, 0.58], coat: ['7a2c12', 'd0661a', 'ffae40', 'ffe092', 'fff8ea'], ink: ['ff4668', '7ab4ff', '081c3a', '03060e'] },
    { name: 'kingfisher', mood: [0.80, 0.60, 0.48], coat: ['0c34e0', '0a88f0', '20dce0', 'a8fbe4', 'ffd49a'], ink: ['ff6a30', 'ffa8d4', '2c1024', '08040a'] },
  ];
  const rgb = h => [0, 2, 4].map(i => Math.pow(parseInt(h.slice(i, i + 2), 16) / 255, 1.8)); // (to light, not paint)
  // between two colours it goes by OKLab, where equal steps look equal and the middle never turns grey
  const toLab = ([r, g, b]) => {
    const l = Math.cbrt(0.4122 * r + 0.5363 * g + 0.0515 * b), m = Math.cbrt(0.2119 * r + 0.6807 * g + 0.1074 * b), s = Math.cbrt(0.0883 * r + 0.2817 * g + 0.6300 * b);
    return [0.2105 * l + 0.7936 * m - 0.0041 * s, 1.9780 * l - 2.4286 * m + 0.4506 * s, 0.0259 * l + 0.7828 * m - 0.8087 * s];
  };
  const fromLab = ([L, a, b]) => {
    const l = (L + 0.3963 * a + 0.2158 * b) ** 3, m = (L - 0.1056 * a - 0.0639 * b) ** 3, s = (L - 0.0895 * a - 1.2915 * b) ** 3;
    return [4.0767 * l - 3.3077 * m + 0.2310 * s, -1.2685 * l + 2.6098 * m - 0.3413 * s, -0.0042 * l - 0.7034 * m + 1.7076 * s].map(v => Math.max(0, v));
  };
  // (every kick and snare as bright to the eye as the next, whatever its hue)
  const even = c => { const k = 0.60 / (0.30 * c[0] + 0.59 * c[1] + 0.11 * c[2]); return c.map(v => v * k); };
  for (const f of FEATHERS) {
    const [kick, snare] = f.ink.map(h => even(rgb(h)));
    const [haze, dark] = f.ink.slice(2).map(rgb), stops = f.coat.map(rgb), labs = stops.map(toLab);
    f.flat = new Float32Array([stops[0], stops[2], stops[4], kick, snare, stops[1], haze, dark].flat());
    f.sheen = new Float32Array(SHEEN * 4);
    for (let i = 0; i < SHEEN; i++) {
      const x = i / (SHEEN - 1) * (labs.length - 1), n = Math.min(labs.length - 2, Math.floor(x)), t = x - n;
      f.sheen.set(fromLab(labs[n].map((v, c) => v + (labs[n + 1][c] - v) * t)), i * 4);
    }
  }

  const ease = (dt, t) => 1 - Math.exp(-dt / t), mix = (a, b, x) => a + (b - a) * x;
  const clamp01 = x => Math.min(1, Math.max(0, x)), smooth = x => x * x * (3 - 2 * x);
  const heavy = (x, v = 0) => ({ x, v, go(to, t, dt) { const w = 2 / t; this.v += ((to - this.x) * w * w - 2 * w * this.v) * dt; return (this.x += this.v * dt); } });
  // the same twice over: it eases into moving as well as out of it, so nothing it carries can jerk
  const glide = x => ({ a: heavy(x), b: heavy(x), x, go(to, t, dt) { return (this.x = this.b.go(this.a.go(to, t, dt), t, dt)); } });
  const softly = (x, most) => most * Math.tanh(x / most);
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

  M.registerScene({
    name: 'murmuration II · black water',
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
      const pathTex = table(PATH, STREAMS, gl.RGBA32F, gl.RGBA), heardTex = table(HEARD, ROWS, gl.R32F, gl.RED), coatTex = table(SHEEN, 2, gl.RGBA32F, gl.RGBA);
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
      const birds = Array.from({ length: STREAMS }, (_, k) => ({ p: [k, 22, 0], v: [0, 0, 14], round: k * 1.57, spin: k * 2.4, bank: heavy(0), was: null, join: heavy(0), wait: 0, goal: null }));
      let length = 3.5, push = 0, surge = 0, rush = 0, hush = 0; const flare = [0, 0];

      const drift = (t, a) => 0.62 * Math.sin(t + a) + 0.38 * Math.sin(1.73 * t + 2.1 * a); // -1..1, never quite repeating
      // ---- formations: now and then they all agree on a shape, hold it for a few bars, and let it go ----
      const ahead = (a, right, y) => [heart.p[0] + a * Math.sin(facing) + right * Math.cos(facing), y, heart.p[2] + a * Math.cos(facing) - right * Math.sin(facing)];
      // Nobody is placed in them: each group flies to its part with its own momentum, in its own time,
      // so a shape gathers, wobbles, loses a group for a moment, and falls apart the way it came
      const cast = { way: 1, size: 1, lean: 0.36 }; // no two are the same: which way it turns, how big it is, how it leans
      const breathe = () => cast.size * (1 + 0.16 * (lilt.x - 0.4)); // (never straight from a beat: close up, a shape that jumps looks like a camera that jumps)
      const FORMS = [
        { name: 'funnel', pace: 0, length: 11, girth: 1, place(k, b, dt) { // stands on the water, faster at the foot
          // four rings with night between them: the gaps are what tell you how tall it is
          const l = clamp01((k + 0.10 * Math.sin(0.55 * b.spin + k)) / (STREAMS - 1)), R = (7 + 33 * Math.pow(l, 0.9) + 1.5 * Math.sin(0.5 * clock + k * 2)) * breathe();
          b.spin += cast.way * (0.45 + 2.6 / (R + 5)) * dt; // (slowly: that's what makes it huge)
          return ahead(R * Math.sin(b.spin), R * 1.15 * Math.cos(b.spin), 7 + 38 * l + 2.4 * Math.sin(b.spin + 0.3 * clock + k));
        } },
        { name: 'wheel', pace: 0, length: 3.5, girth: 0.15, place(k, b, dt) { // one great ring, upright, that you can fly through
          if (!k) wheel += cast.way * 0.58 * dt;
          const a = wheel + k * Math.PI / 2, R = 29 * breathe() + 1.5 * Math.sin(3 * a);
          return ahead(5 * Math.sin(2 * a + 0.4 * clock), R * Math.cos(a), 35 + 0.25 * tune.x + R * Math.sin(a));
        } },
        { name: 'braid', pace: 0, length: 4.4, girth: 0.3, place(k, b, dt) { // four strands wound round each other, flying straight on with the camera alongside
          if (!k) wheel += cast.way * (1.7 + 0.9 * strum) * dt; // (the more notes, the tighter it winds)
          const a = wheel + k * Math.PI / 2, R = 13 * breathe() + 3 * Math.sin(0.7 * clock);
          return ahead(4 * Math.sin(clock + k), R * Math.cos(a), 26 + 0.4 * tune.x + 0.9 * R * Math.sin(a));
        } },
        { name: 'planet', pace: 0, length: 8.2, girth: 0.75, place(k, b, dt) { // three groups go round as a globe and the fourth is its ring, and it comes up out of the water like a moon
          b.spin += cast.way * (k === 3 ? 0.78 : 0.88) * dt;
          const up = 38 + 0.4 * tune.x, G = 19 * breathe(), lat = 0.85 * (k - 1), wide = k === 3, R = wide ? 41 * breathe() : G * Math.cos(lat);
          const x = R * Math.sin(b.spin), z = R * Math.cos(b.spin), y = wide ? 0 : G * Math.sin(lat), t = cast.lean + 0.06 * Math.sin(0.3 * clock); // (it leans, and nods a little)
          return ahead(z, x * Math.cos(t) - y * Math.sin(t), up + x * Math.sin(t) + y * Math.cos(t));
        } },
      ];
      const lilt = glide(0.4), crisp = heavy(0), sunk = glide(0); // (the planet forms down on the water, and then all of it lifts together)
      let form = FORMS[0], wheel = 0, risen = 0, whole = 0, strum = 0, swell = 0, facing = 0; // (which way the shape is turned)

      function fly(dt) {
        clock += dt; rush *= Math.exp(-dt / 1.8); if (form.name === 'braid') facing = mark.h;
        const E = clamp01(eye.x), S = clamp01(split.x), L = clamp01(low.x), G = clamp01(gather.x), go = 1 + 0.9 * surge;
        tune.go(want.tune, 0.6, dt); lilt.go(swell + 0.5 * surge, 0.45, dt); if (want.eye && whole > 0.5) risen = Math.min(1, risen + dt / 8);
        sunk.go(want.eye && form.name === 'planet' ? 31 * (1 - smooth(risen)) : 0, 1.2, dt); crisp.go(want.eye ? form.name === 'funnel' ? 1 : 0.7 : 0, 2, dt); veer.go(0, 0.9, dt);
        // the heart: a wandering turn, a wandering height
        const speed = pace.x * mix(1, form.pace, E) * (1 - 0.65 * G) * mix(go, 1, E) * (1 + 1.6 * rush); // (called to a shape, the middle of it holds still on a beat)
        const mx = mark.p[0] + mark.back[0] - heart.p[0], mz = mark.p[2] + mark.back[1] - heart.p[2], out = smooth(clamp01((Math.hypot(mx, mz) - 8) / 24)), pull = 9 * Math.max(E, G) * smooth(clamp01(Math.hypot(mx, mz) / 30)) / (Math.hypot(mx, mz) + 1);
        let home = Math.atan2(mx, mz) - heart.h; home -= Math.round(home / (2 * Math.PI)) * 2 * Math.PI;
        heart.h += ((0.30 + 0.22 * wide) * 1.5 * drift(clock * 0.27, luck) * (1 - 0.8 * out) + 1.35 * out * Math.tanh(1.5 * home) + veer.x) * (1 - 0.6 * E) * dt;
        const high = mix(27 + (4 + 5 * wide) * drift(clock * 0.33, luck + 9) + 0.6 * tune.x, 17, L);
        const y = heart.y; heart.y += (Math.max(17, high) - heart.y) * ease(dt, 1.1);
        heart.v = [Math.sin(heart.h) * speed + mx * pull + mark.v[0], (heart.y - y) / dt, Math.cos(heart.h) * speed + mz * pull + mark.v[1]]; // (a shape gathers at centre stage)
        for (let c = 0; c < 3; c++) heart.p[c] += heart.v[c] * dt;
        heart.p[1] = heart.y;
        head = (head + 1) % KEEP;
        for (let k = 0; k < STREAMS; k++) {
          const b = birds[k], own = k % 2 ? -1 : 1;
          b.round += own * (0.55 + 0.13 * k) * (0.8 + 0.5 * wide) * go * dt;
          const away = mix(3, 19 + 14 * drift(clock * 0.19, k * 7 + luck), S) * (1 - 0.7 * G);
          const to = [away * Math.cos(b.round), 0.36 * away * Math.sin(1.31 * b.round + k * 2), away * Math.sin(b.round)];
          // free, it follows the heart; called to a formation, it flies to its part in it. Each joins and leaves
          // when it's ready, and now and then one strays
          const called = want.eye ? (b.wait -= dt) < 0 : (b.wait += dt) < 0;
          const stray = clamp01((drift(clock * 0.37, k * 11 + luck) - 0.62) / 0.2);
          b.join.go(called ? 1 - ({ funnel: 0.12, wheel: 0.08 }[form.name] ?? 0.6) * stray : 0, called ? (form.name === 'funnel' ? 0.9 : 1.3) : 0.9, dt);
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
          pathData[o + 1] -= sunk.x;
          for (let c = 0; c < 3; c++) mid[c] += pathData[o + c] / (PATH * STREAMS);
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
        // the tornado is the big one, and for it the camera all but stops, and only ever drifts: you're nearly standing still while something enormous
        // turns over you. First the whole tower, then a slow walk in and a look up as the rim goes over
        funnel: { to: [1.0, 52, 2.2],  lens: 1.12, for: 5,   go: 0, tilt: 0.36, creep: 0.6, orbit: 0.022 },   // its foot on the horizon, its mouth out of the top of the frame
        tower:  { to: [0.6, 70, 2.0],  lens: 1.30, for: 5,   go: 0, tilt: 0.27, creep: 0.8, orbit: 0.018 },   // from further off across the water, all of it and its reflection
        mouth:  { to: [0.12, 33, 1.8], lens: 0.88, for: 8,   go: 0, tilt: 0.66, creep: 0.4, orbit: 0.030 },   // in under the rim, looking up
        walk:   { to: [1.5, 46, 2.0],  lens: 1.00, for: 9,   go: 0, tilt: 0.46, creep: 0.2, orbit: 0.05 },    // round the foot of it
        reveal: { to: [0.5, 86, 3.0],  lens: 1.22, for: 10,  go: 0, tilt: 0.24, creep: -0.6, orbit: 0.02 },   // slowly back and back, and it's bigger than you thought
        // the ring is a gate: low over the water towards it, through it, and then they let go behind you and pour over your head
        wheel:   { to: [0.6, 58, 2.6], lens: 1.12, for: 4,   go: 0, tilt: 0.42, creep: 0.8, face: 0.12 }, // square on, standing on its reflection
        rake:    { to: [0.8, 46, 2.2], lens: 1.00, for: 4.5, go: 0, tilt: 0.60, creep: 0.4, face: 0.62 }, // from beside its foot, towering
        // one shot in three parts: slow and low, then a climb to its exact centre, faster and faster, so it opens evenly all round you
        through: { to: [0, -20, 34],   lens: 0.80, for: 7.5, go: 0, tilt: 0.3, past: 45, axis: 1, aim: 35 },
        // the braid: alongside or out in front, and then inside it, with the four of them winding round you
        braid:   { to: [0.9, 40, 3],   lens: 1.15, for: 6,   go: 17, tilt: 0.36, creep: 0.4, face: 1.35 },
        into:    { to: [0.9, 38, 3],   lens: 1.10, for: 6,   go: 17, tilt: 0.34, creep: 0.4, face: 2.65 },
        inside:  { to: [0, 34, 24],    lens: 0.90, for: 6,   go: 17, tilt: 0.06, past: 45, face: 0 },
        // the planet comes up like a moon, and the water makes the other half of it
        planet:  { to: [0.8, 66, 2.2], lens: 1.15, for: 5,   go: 0, tilt: 0.26, creep: 1.0, orbit: 0.03, face: 0.2 },
        moon:    { to: [0.4, 48, 1.8], lens: 0.98, for: 8,   go: 0, tilt: 0.56, creep: 0.5, orbit: 0.04, face: 0.2 }, // right under it as it climbs
        over:    { to: [0.35, 52, 5],  lens: 1.05, for: 9,   go: 16 },                                    // out the far side, with all of them coming over your head
      };
      // what happens is never a routine: each of these is drawn by chance, and never the same one twice running
      const SETUPS = { funnel: ['funnel', 'tower', 'walk'], wheel: ['wheel', 'rake'], braid: ['braid', 'into'], planet: ['planet', 'reveal'] };
      const SECOND = { funnel: ['mouth', 'walk', 'reveal', 'tower'], wheel: ['through', 'through', 'rake', 'reveal'], braid: ['inside', 'into', 'braid'], planet: ['moon', 'walk', 'reveal'] };
      const ENDS = { funnel: ['awe', 'wake', 'far', 'stand'], wheel: ['wake', 'stand', 'toward'], braid: ['wake', 'toward', 'stand', 'drift'], planet: ['awe', 'far', 'wake'] };
      const drawn = {};
      const draw = (key, list) => { const left = list.filter(x => x !== drawn[key]); return (drawn[key] = (left.length ? left : list)[Math.floor(Math.random() * (left.length || list.length))]); };
      let lookAgain = 3; // when the second view comes, if it does
      const wrap = a => a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI;
      let shot = 'far', shotAge = 0, way = 1, settle = 9, dur = 9, yaw = 0, from = [1.9, 84, 6, 1.4], to = [1.6, 66, 4, 1.4], at = from;
      const cam = [0, 5, 0], ang = glide(from[0]), far = glide(from[1]), up = glide(from[2]), speed = glide(9), drive = glide(0.4), hold = [glide(0), glide(0)];
      const pitch = glide(0.1), roll = glide(0), past = glide(0), tilt = glide(0.1), neck = glide(0.1), face = [glide(0), glide(24), glide(0)];
      function take(name, must) { if (name !== shot && (must || shotAge > 5)) {
        const s = SHOTS[name], side = Math.abs(wrap(s.to[0] - at[0])) <= Math.abs(wrap(-s.to[0] - at[0])) ? 1 : -1; // the shorter way round
        let turn = wrap(side * s.to[0] - at[0]);
        turn = Math.sign(turn || 1) * Math.min(1.7, Math.max(name === 'breath' ? 0.15 : 0.6, Math.abs(turn))); // always a real arc
        if (s.tilt !== undefined) {
          if (form.name === 'braid') { // it flies the way the stage travels, so the camera goes round to its side
            const near = [1, -1].map(q => wrap(q * s.face - at[0] + 1e-3 * q)).sort((a, b) => Math.abs(a) - Math.abs(b))[0];
            turn = Math.sign(near || 1) * Math.min(1.5, Math.max(0.35, Math.abs(near)));
          } else if (s.axis) { const d = wrap(facing - (mark.h + H + at[0])); turn = d - Math.PI * Math.round(d / Math.PI); // straight down the middle of it
          } else { turn = side * s.to[0]; if (!second) facing = mark.h + at[0] + turn - Math.sign(turn) * (s.face || 0); }
          way = Math.sign(turn);
        }
        from = at; to = [at[0] + turn, s.to[1] * (s.past ? 1 : 0.92 + 0.18 * Math.random()), s.to[2], s.lens];
        shot = name; shotAge = 0;
        dur = s.tilt === undefined ? s.for : Math.max(s.for, (second ? 6 : 5.4) * Math.abs(turn));
      } }
      // when the stage swaps, the camera keeps the momentum it had: x, y, z and the way it looks each glide from the old motion into the new
      const carry = { on: 0, out: [0, 0, 0, 0], v: [0, 0, 0, 0], raw: [0, 0, 0, 0], g: [0, 0, 0, 0].map(() => heavy(0)) };
      function keepMoving(raw, dt) {
        const turn = (x, c) => c === 3 ? wrap(x) : x, was = carry.out;
        if (carry.on === 2) carry.g.forEach((g, c) => { g.x = turn(was[c] + carry.v[c] * dt - raw[c], c); });
        else {
          if (carry.on === 1) carry.g.forEach((g, c) => { g.v = carry.v[c] - turn(raw[c] - carry.raw[c], c) / dt; });
          carry.g.forEach(g => g.go(0, 4.2, dt));
        }
        const out = raw.map((x, c) => x + carry.g[c].x);
        if (!carry.on) carry.v = out.map((x, c) => turn(x - was[c], c) / dt);
        carry.on = Math.max(0, carry.on - 1); carry.raw = raw; carry.out = out;
        return out;
      }
      // the stage sets off the way the camera is about to look, so it always flies on into the shot and is never dragged backwards
      function setOff(h) {
        mark.h = h; ang.x = 0; // (straight behind it)
        for (const g of [ang, far, up]) { g.a.x = g.b.x = g.x; g.a.v = g.b.v = 0; } // the next move starts from where it really is: keepMoving carries its speed over
        at = [0, far.x, up.x, at[3]];
        const on = Math.max(0, carry.v[0] * Math.sin(h) + carry.v[2] * Math.cos(h)); // at the speed it already has that way
        for (const g of [speed, speed.a, speed.b]) g.x = on;
        speed.a.v = speed.b.v = 0;
      }
      // through the gate: the stage moves on ahead of the camera, which itself doesn't jump, and the flock comes after it
      function passed() {
        const d = 34, x = d * Math.sin(mark.a), z = d * Math.cos(mark.a);
        mark.p[0] -= x; mark.p[2] -= z;
        for (const [g, by] of [[far, d], [face[0], x], [face[2], z]]) { g.a.x += by; g.b.x += by; g.x += by; }
        at = [at[0], at[1] + d, at[2], at[3]];
        setOff(mark.a + Math.PI);
        heart.h = mark.h; rush = 1.8; carry.on = 2; // they turn after you, and overtake
      }
      // in awe: they go right over, and it tips its head back, turns to watch them pass, and comes down facing the other way.
      // The stage swaps to the far side of the camera, and only the look has to travel
      const awe = { u: 1, look: 0, rate: heavy(0), fresh: false, ago: 0 }, LIMIT = 1.0, LEAD = 1.2;
      function behold() {
        const d = 48, x = Math.sin(mark.a), z = Math.cos(mark.a);
        mark.p[0] = cam[0] + d * x; mark.p[2] = cam[2] + d * z;
        for (const [g, to] of [[far, d], [face[0], 0], [face[2], 0]]) { g.a.x = g.b.x = g.x = to; g.a.v = g.b.v = 0; }
        for (const g of [ang, ang.a, ang.b]) g.x += Math.PI;
        at = [at[0] + Math.PI, d, at[2], at[3]];
        setOff(mark.a);
        awe.u = awe.ago = 0; awe.fresh = true; heart.h = mark.a; rush = 0.4; carry.on = 2;
      }
      const stage = name => second ? draw(name + ' again', SECOND[name].filter(x => x !== shot)) : draw(name, SETUPS[name]);
      function watch(dt) {
        const s = SHOTS[shot], u = smooth(clamp01(shotAge / dur)), E = clamp01(eye.x);
        const live = mix(0.65, 1.2, clamp01(drive.go(0.55 * wide + 0.45 * thump, 1.2, dt))); // how lively it moves
        shotAge += (s.tilt === undefined ? live : 1) * dt;
        // the stage travels in a long, slow curve. For a formation it comes to rest around it
        mark.h += 0.10 * drift(clock * 0.11, luck + 4) * (1 - 0.8 * E) * dt;
        const v = speed.go(s.go * live * (awe.u < 1 ? smooth(clamp01((awe.u - 0.2) / 0.4)) : 1), s.tilt === undefined ? mix(2.2, 1.5, smooth(clamp01((settle - 2) / 4))) : 2.2, dt); // (it brakes and pulls away gently round a formation)
        mark.v = [Math.sin(mark.h) * v, Math.cos(mark.h) * v];
        for (let c = 0; c < 3; c += 2) mark.p[c] += ((c ? Math.cos : Math.sin)(mark.h) * v + hold[c / 2].go(softly(0.6 * (heart.p[c] - mark.p[c]), 11) * E, 1.3, dt)) * dt;
        const X = clamp01(shotAge / dur), ease = s.aim ? [smooth(clamp01(X / 0.5)), Math.pow(X, 2.3), smooth(clamp01(X / 0.8)), X * X] : [u, u, u, u];
        at = from.map((x, i) => mix(x, to[i], ease[i]));
        if (s.creep) { const t = Math.min(13, Math.max(0, shotAge - 0.6 * dur)); at[0] += (s.orbit ?? 0.05) * way * t; at[1] -= s.creep * t; } // (the joins between moves are rounded off here)
        const a4 = mark.h + H + ang.go(at[0], 1.0, dt);
        far.go(at[1], 1.0, dt); up.go(at[2], 1.0, dt); zoom.go(at[3], 1.0, dt);
        cam[0] = mark.p[0] + far.x * Math.sin(a4); cam[2] = mark.p[2] + far.x * Math.cos(a4); cam[1] = Math.max(2, up.x);
        mark.back = [-18 * (1 - E) * Math.sin(a4), -18 * (1 - E) * Math.cos(a4)]; // they circle a little upstage: over your head now and then, but not for long. A shape stands at the very centre, so going round it is a clean circle

        // the frame is composed on the stage, and only leans towards the birds: they cross it, leave its edge, come back
        const G = clamp01(gather.x), lean = mix(0.35, 0.85, G), to3 = [mix(mix(mark.p[0], mid[0], lean), mark.p[0] + softly((form.name === 'braid' ? mid : heart.p)[0] - mark.p[0], 20), E), mix(24, mid[1], mix(0.5, 1, G)), mix(mix(mark.p[2], mid[2], lean), mark.p[2] + softly((form.name === 'braid' ? mid : heart.p)[2] - mark.p[2], 20), E)]; // (it waits for a shape to come to it, and doesn't swing round to look for it)
        const p0 = past.go(s.past || 0, 1.3, dt); // (going into something, you look out beyond it)
        to3[0] -= p0 * Math.sin(a4); to3[2] -= p0 * Math.cos(a4); mark.a = a4;
        for (let c = 0; c < 3; c++) face[c].go(c === 1 ? to3[c] : to3[c] - mark.p[c], 1.2, dt);
        const dx = mark.p[0] + face[0].x - cam[0], dz = mark.p[2] + face[2].x - cam[2], d = Math.hypot(dx, dz);
        const was = yaw; yaw = Math.atan2(dx, dz); awe.ago += dt;
        if (awe.u < 1) {
          if (awe.fresh) { awe.look = was; awe.rate.x = carry.v[3]; awe.rate.v = 0; awe.fresh = false; }
          awe.u = Math.min(1, awe.u + dt / 14);
          // the head turns with them, towards where they are about to be, never faster than is comfortable, and ends up looking where the new stage wants it
          const goal = yaw + wrap(Math.atan2(mid[0] + LEAD * heart.v[0] - cam[0], mid[2] + LEAD * heart.v[2] - cam[2]) - yaw) * (1 - smooth(clamp01((awe.u - 0.4) / 0.45)));
          awe.look += awe.rate.go(softly(0.8 * wrap(goal - awe.look), LIMIT), 1.2, dt) * dt;
          yaw += wrap(awe.look - yaw) * (1 - smooth(clamp01((awe.u - 0.55) / .45)));
        }
        [cam[0], cam[1], cam[2], yaw] = keepMoving([cam[0], cam[1], cam[2], yaw], Math.max(dt, 1e-4));
        const lift = Math.atan2(face[1].x - cam[1], Math.max(d, 14));
        const free = mix(0.62, 0.85, G) * lift - 0.02 + 0.4 * Math.max(0, lift - 0.5);
        settle = s.tilt === undefined ? Math.min(9, settle + dt) : 0;
        tilt.go(s.tilt === undefined ? free : s.aim ? Math.atan2(s.aim - cam[1], Math.max(16, far.x)) : s.tilt, mix(1.1, 0.35, smooth(clamp01((settle - 3) / 4))), dt);
        pitch.go(tilt.x, 0.5, dt);
        roll.go(softly(-0.45 * wrap(yaw - was) / Math.max(dt, 1e-3), 0.13), 0.9, dt); // it banks into its turns
        // its eyes stay on them all the way over
        neck.go(awe.u < 1 ? Math.min(1.15, Math.atan2(mid[1] - cam[1], Math.hypot(mid[0] - cam[0], mid[2] - cam[2]))) : pitch.x, 1.1, dt);
        const a = yaw, p = mix(pitch.x, neck.x, smooth(clamp01(awe.u / 0.3)) * (1 - smooth(clamp01((awe.u - 0.55) / 0.45)))), cr = Math.cos(roll.x), sr = Math.sin(roll.x);
        F = [Math.sin(a) * Math.cos(p), Math.sin(p), Math.cos(a) * Math.cos(p)];
        const r0 = [Math.cos(a), 0, -Math.sin(a)], u0 = cross(F, r0);
        R = r0.map((x, c) => x * cr + u0[c] * sr); U = u0.map((x, c) => x * cr - r0[c] * sr);
      }
      layPaths(); watch(0.001);

      // ---- the music ----
      const hits = M.makeHits(), tension = M.makeTension(), rings = [];
      const tired = [0, 0, 0, 0];
      let still = 0, pitchOf = 0.5, side = 1, rest = 0.3, spark = 0, second = false, present = 0, linked = false, opened = 0, opening = 0, playing = 0, ticks = 0, sectionAge = 0, lastForm = -1, event = 0, liftFast = 0.3, liftSlow = 0.3, drummed = 0, groove = 0, suits = 1, ringAge = 9, tightAge = 0, plucked = 0, alone = 0, beatAge = 0, crowd = 0, contour = 230, usual = 230, span = 20, voice = 0, tell = 0;
      let open = 0;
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
        thump += ((beatAge < 0.9 ? 1 : 0) - thump) * ease(dt, beatAge < 0.9 ? 1.6 : 0.5); // is there a beat going on?
        crowd += (clamp01((ba.busy - 0.15) / 0.45) - crowd) * ease(dt, 0.8);

        // light at the front edge; from there it travels
        let top = 0; for (let b = 1; b < 8; b++) top = Math.max(top, hits.band[b]);
        for (let b = 0; b < 8; b++) {
          // whatever leads is the one you follow: the rest of a chord is there, but behind it
          const lead = top ? Math.pow(hits.band[b] / top, 1.6) : 0;
          glow[b] = Math.max(glow[b], hits.band[b] * mix(0.25, 1, lead) * mix(1, 0.8, ba.busy));
        }
        if (beat.hit) glow[snare ? 9 : 8] = Math.max(glow[snare ? 9 : 8], 0.35 + 0.75 * beat.hit);
        else if (beat.nudge) glow[8] = Math.max(glow[8], 0.55 * beat.nudge);
        for (let c = 0; c < 2; c++) flare[c] = Math.max(flare[c] * Math.exp(-dt / 0.22), beat.hit && c === +snare ? 0.35 + 0.65 * beat.hit : 0);

        hush = Math.max(hush * Math.exp(-dt / 0.28), beat.hit ? 0.4 + 0.6 * beat.hit : 0);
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
        // the tune, as high as it is among its own last notes, so that a small tune still climbs and falls
        if (best > 150) {
          contour += (at / sum - contour) * ease(dt, 0.045);
          usual += (contour - usual) * ease(dt, 5); span += (Math.max(14, 2.2 * Math.abs(contour - usual)) - span) * ease(dt, Math.abs(contour - usual) * 2.2 > span ? 0.6 : 8);
        }
        const mids = (ba.env[3] + ba.env[4] + ba.env[5]) / 3, pure = smooth(clamp01((Math.max(ba.tonal[3], ba.tonal[4], ba.tonal[5]) - 0.25) / 0.40));
        const sings = clamp01((mids - 0.32) / 0.34) * pure * clamp01(ba.level * 2.2) * on;
        voice += (sings - voice) * ease(dt, sings > voice ? 0.04 : 0.13);
        glow[10] = clamp01(0.5 + (contour - usual) / (1.5 * span)); glow[11] = voice;
        const said = Math.max(voice, 0.8 * top); tell += (said - tell) * ease(dt, said > tell ? 0.08 : 0.5);

        spark = Math.max(spark * Math.exp(-dt / 0.07), Math.max(hits.band[6], hits.band[7]) > 0.2 ? Math.max(ba.onset[6], ba.onset[7]) : 0);
        swell += (clamp01(0.5 * (ba.env[0] + ba.env[1])) * on - swell) * ease(dt, 0.25);

        // the passage
        const full = clamp01(0.62 * ba.lift + 0.38 * ba.level) * on;
        wide += (smooth(clamp01((full - 0.30) / 0.42)) - wide) * ease(dt, 1.4);
        open += (on * clamp01(0.10 + 0.75 * wide + 0.35 * clamp01(want.eye) * wide) * mix(1, 0.35, want.tight) - open) * ease(dt, 1.1);
        rest += (mix(0.17, 0.30, wide) * mix(1, 0.40, want.tight) - rest) * ease(dt, 0.3);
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
        // the big part of a song is the tornado's: it opened up not long ago, and it's as full as this song gets
        // (a song starting isn't its chorus: it takes a little while to know what big means in this one)
        playing = still > 1.4 ? 0 : playing + dt;
        opened = Math.max(opened * Math.exp(-dt / 8), smooth(rise));
        const crest = smooth(clamp01((liftFast - 0.55) / 0.3)), big = crest * (0.55 + 0.60 * opened) * (0.4 + 0.6 * wide) * smooth(clamp01((playing - 12) / 12));
        opening = rise > 0.55 && liftFast > 0.5 && playing > 18 ? 5 : Math.max(0, opening - dt);
        const fits = [
          Math.max(0.05 + 1.15 * smooth(rise) * (0.5 + 0.5 * wide), big),     // funnel: it opens right up, or this is the chorus
          thump * (0.45 + 0.5 * wide) * (1 - 0.6 * rise) * (1 - 0.4 * big),   // wheel: a groove, going round
          strum * (0.40 + 0.60 * sing) * (1 - 0.35 * thump * wide),           // braid: many notes, weaving
          sing * (1 - thump) * (1 - 0.75 * strum) * 1.25,                       // planet: held chords, no drums
        ];
        for (let i = 0; i < 4; i++) tired[i] *= Math.exp(-dt / 40);
        const suit = i => fits[i] - 0.45 * tired[i]; // (one they've just made steps back for a while, so a song that suits one gets the others too)
        const was = drummed; drummed += ((beatAge < 1.6 ? 1 : 0) - drummed) * ease(dt, 1.2);
        event = Math.max(0, event - dt);
        groove = drummed > 0.8 && rise < 0.35 ? groove + dt : 0;
        if (groove > 8 && groove - dt <= 8) event = 4; // a beat that has settled in
        if (rise > 0.6 || (was < 0.5) !== (drummed < 0.5)) event = 4;
        const call = drop => {
          let best = -1; fits.forEach((_, i) => { const x = suit(i) + (i === 0 && (drop || opening > 0) ? 0.5 : 0) - (i === lastForm ? 0.3 : 0); if (best < 0 || x > best) { best = x; suits = i; } });
          lastForm = suits; tired[suits] = 1; opening = 0; form = FORMS[suits]; suits = Math.max(0.3, fits[lastForm]); event = 0;
          want.eye = 1; sectionAge = 0; whole = 0; risen = 0; second = false;
          cast.way = Math.random() < 0.5 ? -1 : 1; cast.size = 0.88 + 0.16 * Math.random(); cast.lean = (Math.random() < 0.5 ? -1 : 1) * (0.22 + 0.28 * Math.random());
          lookAgain = { funnel: 1.5, wheel: 3.5, braid: 4, planet: 2.5 }[form.name] + 3 * Math.random() + (form.name !== 'wheel' && Math.random() < 0.2 ? 99 : 0); // (now and then it just stays and watches)
          birds.forEach((b, k) => { b.wait = drop ? 0 : (form.name === 'funnel' ? 0.8 : 1.8) * Math.random(); b.goal = null; }); // on a drop all at once, otherwise as they notice
          take(stage(form.name), true);
        };
        const calm = (tension.tight < 0.2 || tightAge > 5) && still < 0.5, onset = beat.hit > 0.4 || thump < 0.3 && (struck > 0.2 || strum < 0.2);
        if (!want.eye) {
          // (or with no change at all, because the music suits one: the better it suits, the sooner)
          const best = Math.max(...fits.map((_, i) => i === lastForm ? 0 : suit(i)));
          if (calm && onset && present > 0.5 && (opening > 0 && tired[0] < 0.5 && sectionAge > 10 || event > 0 && sectionAge > 22 || best > 0.55 && sectionAge > 42 - 18 * clamp01((best - 0.6) / 0.5))) call();
        } else {
          // (counted from when it's all there: it stays to be looked at, unless the music falls away under it)
          if (length > 0.85 * form.length && birds.every(b => b.join.x > 0.35)) whole += dt;
          const stay = 8, over = fits[lastForm] < 0.5 * suits && whole > stay, moved = event > 0 && whole > stay, fell = sectionAge > 4 && (liftFast - liftSlow < -0.28 || present < 0.25);
          if (!second && whole > lookAgain) { second = true; take(stage(form.name), true); } // and a second look at it
          const going = shot === 'through' && still < 0.35, out = going && far.x < 17; // (they let go just before you get there, and stream past the edges of the frame) // (nothing else happens while it's flying through)
          if (going && !out) ;
          else if (opening > 0 && tired[0] < 0.5 && whole > 3 && !out && calm && beat.hit > 0.4) { call(); linked = true; } // the chorus lands, and whatever they were making is swept up into the tornado
          else if ((over || moved || whole > stay + 5 || sectionAge > 30) && (onset || whole > stay + 7) || fell || still > 0.35 || out) {
            const next = Math.max(...fits.map((_, i) => i === lastForm ? 0 : suit(i)));
            if (calm && !linked && present > 0.5 && next > 0.65 && (over || moved) && !fell && !out) { call(); linked = true; } // the music has turned into something else, and so do they
            else {
              want.eye = 0; sectionAge = 0; event = 0; linked = false; if (beat.hit) push = 1.4;
              birds.forEach(b => { b.wait = -(out || beat.hit > 0.8 ? 0.3 : still > 0.3 ? 0.8 : 2.2) * Math.random(); }); // a hard hit scatters them, otherwise they peel off
              const end = draw(form.name + ' ends', ENDS[form.name]), round = !out && end === 'awe' && !fell && still < 0.3; // it may tip its head back as they come apart over you, or do something else entirely
              if (out) passed(); else if (round) behold();
              take(still > 0.35 ? 'far' : out || round ? 'over' : end === 'awe' || wide < 0.35 && end !== 'far' ? 'drift' : end, true);
            }
          }
        }
        // the edit: wide, then close, then wide. Full music is watched from near and low, quiet from far away
        if (want.low) take('far');
        else if (!want.eye && want.tight > 0.4) take('breath');
        else if (!want.eye && (shotAge > SHOTS[shot].for * mix(1.1, 0.8, wide) && (beat.hit > 0.4 || shotAge > SHOTS[shot].for * 1.15) || shot === 'breath' && want.tight < 0.2)) {
          if ((shot === 'toward' || shot === 'stand') && wide > 0.4 && awe.ago > 45 && Math.random() < 0.5) { behold(); take('over', true); } // they've been coming at you, and now they go over
          const close = ['wake', 'among', 'beside'], open_ = ['toward', 'rise', 'stand'], quiet = ['far', 'drift', 'beside', 'rise'];
          const next = (wide < 0.35 ? quiet : close.includes(shot) ? open_ : close).filter(n => n !== shot);
          if (shotAge) take(next[Math.floor(Math.random() * next.length)]);
        }
        want.split = want.eye ? 1 : mix(0.12, 1, wide);
        if (tension.drop) { push = 1.8; glow[8] = 1.25; split.v += 2; call(true); ring(mid[0], mid[2], 1.6); }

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

      // How high the birds you can see are, lowest to highest, so that low notes have low birds to light
      // and high notes high ones, whatever shape they're in
      const levels = new Float32Array(LEVELS); let measured = -9;
      function measure() {
        const dt = now - measured; if (dt <= 0) return; measured = now;
        const all = [], seen = [], aspect = glc.width / glc.height, big = 0.6 * size.x;
        for (let k = 0; k < STREAMS; k++) for (let i = 0; i < PATH; i += 8) {
          const o = (k * PATH + i) * 4, d = [0, 1, 2].map(c => pathData[o + c] - mid[c]), v = d.map((x, c) => x + mid[c] - cam[c]);
          const dot = a => v[0] * a[0] + v[1] * a[1] + v[2] * a[2], z = dot(F), h = d[0] * U[0] + d[1] * U[1] + d[2] * U[2];
          for (const e of [h - big, h, h + big]) { all.push(e); if (z > 3 && Math.abs(dot(R) * zoom.x / aspect) < z && Math.abs(dot(U) * zoom.x) < z) seen.push(e); }
        }
        const use = (seen.length > 40 ? seen : all).sort((a, b) => a - b), n = use.length - 1, lo = use[Math.floor(n * 0.03)], hi = use[Math.floor(n * 0.97)];
        for (let i = 0; i < LEVELS; i++) { const x = i / (LEVELS - 1), at = mix(mix(lo, hi, x), use[Math.floor(n * mix(0.03, 0.97, x))], 0.6); levels[i] += (at - levels[i]) * (dt > 1 ? 1 : ease(dt, 0.4)); }
      }

      const FADE = [0.20, 0.17, 0.15, 0.14, 0.12, 0.11, 0.08, 0.07, 0.15, 0.12, 1e6, 1e6]; // s, how long each kind of light lasts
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
          size.go(mix(mix(mix(6.8, 5.6, clamp01(split.x)), form.name === 'funnel' ? 6.8 : 6.4, clamp01(eye.x)), 5.2, tight.x) * mix(1, 0.75, low.x), 0.8, dt);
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
          measure();
          const aspect = glc.width / glc.height, b = smooth(blend), A = FEATHERS[before].flat, B = FEATHERS[plume].flat;
          const ink = A.map((v, i) => mix(v, B[i], b));
          gl.bindTexture(gl.TEXTURE_2D, pathTex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, PATH, STREAMS, gl.RGBA, gl.FLOAT, pathData);
          gl.bindTexture(gl.TEXTURE_2D, heardTex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, HEARD, ROWS, gl.RED, gl.FLOAT, heard);
          gl.bindTexture(gl.TEXTURE_2D, coatTex);
          [before, plume].forEach((p, row) => gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, row, SHEEN, 1, gl.RGBA, gl.FLOAT, FEATHERS[p].sheen));
          const view = p => p.use().v3('uRight', ...R).v3('uUp', ...U).v3('uFwd', ...F).f('uAspect', aspect).f('uZoom', zoom.x).f('uTime', now);
          gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
          const flock = (target, flip, count, gain) => {
            target.clear(0, 0, 0, 0);
            gl.bindFramebuffer(gl.FRAMEBUFFER, target.fbo); gl.viewport(0, 0, target.w, target.h);
            view(pBird).fv('uLevel', levels).v3('uMid', ...mid).tex('uPath', pathTex, 0).tex('uHeard', heardTex, 1).tex('uCoat', coatTex, 2).f('uOpen', open).f('uMoult', blend).v3('uEye', ...cam).f('uPx', target.h).f('uRadius', size.x).f('uTurn', turn)
              .f('uLoose', mix(1, 0.55, Math.max(tight.x, crisp.x))).f('uCrisp', clamp01(crisp.x)).f('uRest', rest).f('uSwell', swell).f('uSpark', spark).f('uFlip', flip).f('uGain', gain).f('uRound', girth.x).f('uBeat', 1.3).f('uHush', 0.55 * Math.min(1, hush)).f('uNote', mix(1.15, 1.25, alone)).f('uTell', 0.66 * tell).f('uLane', mix(0.11, 0.17, alone * (1 - crowd)));
            gl.uniform3fv(gl.getUniformLocation(pBird.handle, 'uInk'), ink.subarray(0, 18));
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
            .v3('uAir', ink[18], ink[19], ink[20]).v3('uSky', ink[21], ink[22], ink[23]).f('uOpen', open).v3('uFlock', ...mid).v3('uLit', ink[3], ink[4], ink[5]).v3('uCast', ...[0, 1, 2].map(c => 0.6 * (flare[0] * ink[9 + c] + flare[1] * ink[12 + c]))).f4v('uRings', ringData).v2('uRes', glc.width, glc.height).v3('uEye', ...cam).f('uGlow', clamp01(0.4 * wide + 0.5 * hits.beat));
          glc.draw(pShow, out);
        },
        dispose() {
          gl.deleteVertexArray(vao); gl.deleteTexture(pathTex); gl.deleteTexture(heardTex); gl.deleteTexture(coatTex);
          if (main) { main.dispose(); mirror.dispose(); }
          bloom.dispose(); halo.dispose(); pBird.dispose(); pShow.dispose();
        },
      };
    },
  });
})();
