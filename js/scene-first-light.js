/* ORPHIC scene — FIRST LIGHT · every song a galaxy
 * At first there is only a heart in the dark. Every sound throws matter out of it, and what
 * lands builds the galaxy. Nothing in it is drawn beforehand: arms, threads and core are
 * there because of what has been played, and thin out again when it stops.
 *
 *   THE QUICK LAYER is the throwing. Every star in it is a projectile of its own, with its
 *   own speed and height: it flies out of the heart along the spiral, and lands.
 *     KICK    fans of stars, low over the disc: two in a plain passage, up to four in a full
 *             one, and never thrown the same way twice running
 *     SNARE   as many again, between those, flung up in an arc
 *     NOTES   single lights, each on the line that belongs to it. When there is nothing but
 *             treble, a riff or an intro, they lead: they are thrown high, and play the jet
 *   THE SLOW LAYER is what they leave along their way. Beat upon beat grows an arm, a
 *     melody spins threads between the arms, and a steady sound fills the disc with haze. How
 *     far things fly is the energy of the song, so a hush only feeds the middle. It fades
 *     over most of a minute.
 *   And each shapes the other: the ring a beat sends out lights only what has been built,
 *     and BASS is a swell that lifts it and you.
 *   THE CORE is a ball of old stars in orbit. It gathers mass while the song is strong,
 *     jumps with every throw, and turns faster the more there is going on.
 *   THE VOICE is the jet. Some galaxies fire a beam of light straight up out of the heart,
 *     with bright knots travelling along it. Here each phrase is a knot, and the beam bends
 *     with the melody, so the last few words stand written in the sky.
 *
 *   COLOUR is which light you see it in. A telescope that catches infrared shows a galaxy
 *   in copper, one tuned to hydrogen in crimson, to oxygen in jade. Here the music chooses:
 *   major or minor, bright or dark, calm or driving. When the song turns a corner the new
 *   light rolls out from the heart and repaints the galaxy as it goes. Each has two
 *   hues for the arms and an accent. The accent is the voice's, and is echoed in the arms.
 *   THE CAMERA flies, in long moves that never cut: skimming an arm, diving past the core,
 *   under the jet looking up, out along the rim, high over it all. The passage decides which
 *   ones and how fast, and a new move sets off on a beat. HOLDING BACK draws the arms in a
 *   little, like a breath; THE DROP lets it go, and you ride out on it. Every so often it
 *   draws right back to show the whole galaxy as the song has made it.
 *
 * It never needs to know where a song ends: the next one builds over what is left of this
 * one. Skips, pauses and mixes just work.
 *
 * Two things are kept: a map of the matter in the disc, and the sound of the last few
 * seconds. Every star is placed and lit from those. World: the disc is z = 0, its rim at
 * radius 1. The map is unwound: along x the angle an arm starts from, along y the radius.
 */
(function () {
  'use strict';
  const M = window.ORPHIC;
  const DISC = 640000, CORE = 56000, RIBBON = 64000; // stars: they are always there, and mostly dark
  const THROWN = 48, EACH = 1500;              // throws under way, and stars in each
  const WAVES = 6;                             // rings under way
  const MAPW = 768, MAPH = 256;
  const COLS = 256, RATE = 60, ROWS = 3;       // the last seconds of sound: bass, tune, voice
  const HILLS = [[0.017, 5.1, 2.3, 0.0], [0.012, -3.1, 6.7, 1.3]]; // the lie of the sea
  const KICK = 0, SNARE = 1, NOTE = 2;

  const GLSL_SPACE = `
  uniform float uWind, uSpin, uWave[${WAVES * 4}], uKey, uHead, uOut, uFall, uTime, uDrift, uAlight, uCalm, uBeat, uFront;
  uniform vec4 uInk[24];                       // the light it was seen in, and the light it is seen in now
  uniform vec3 uEye, uAhead, uRight, uUp;
  uniform float uZoom, uAspect;
  uniform sampler2D uSound, uMap;
  // the matter at an unwound angle and radius: x from kicks, y snares, z notes and haze, w fresh
  vec4 matter(float a, float r) { return textureLod(uMap, vec2(a / 6.28318, clamp(r / 1.2, 0.002, 0.998)), 0.0); }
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
    return (hill(q) + (bass(r) - 0.30) * 0.115) * smoothstep(0.03, 0.28, r) + ring.y * 0.060 * smoothstep(0.04, 0.20, r);
  }
  vec2 turned(vec2 p) { float c = cos(uSpin), s = sin(uSpin); return mat2(c, s, -s, c) * p; }
  vec2 silk(vec2 p, vec2 g, float r) { // slow swirls that gather the stars into threads
    vec2 q = p * 2.6 + 7.0;
    vec2 u = q + vec2(uDrift, 0.0), v = q + vec2(5.2, 1.3 - uDrift);
    const mat2 T = mat2(0.80, 0.60, -0.60, 0.80), U = mat2(0.28, 0.96, -0.96, 0.28); // (turned, or the grid behind the noise shows)
    vec2 swirl = vec2(vnoise(T * u) + vnoise(U * u + 9.0) + 0.55 * vnoise(T * u * 1.9 + 4.0), vnoise(T * v) + vnoise(U * v + 9.0) + 0.55 * vnoise(U * v * 1.9 + 4.0)) / 1.9 - 0.67;
    vec2 fine = vec2(vnoise(p * 9.0 + 3.0) + 0.5 * vnoise(p * 23.0 + 9.0), vnoise(p * 9.0 + 31.0) + 0.5 * vnoise(p * 23.0 + 47.0)) - 0.75;
    return (swirl * 0.27 + fine * 0.020) * smoothstep(0.05, 0.75, r) + (g - 0.5) * 0.012 * (0.3 + r);
  }
  float breath() { return 1.0 - 0.15 * max(uFall, 0.0) + 0.30 * max(-uFall, 0.0); } // held in, or let go
  // how brightly the galaxy itself burns at r: the light spreads outwards with the song's energy
  float alight(float r) { return smoothstep(uAlight + 0.10, uAlight - 0.34, r) * (1.0 - 0.42 * uBeat); } // (a beat makes room for itself)
  float tri(float h) { return abs(fract(h) * 2.0 - 1.0); }
  const int LOW = 0, BODY = 2, PEARL = 4, CORE = 5, EMBER = 6, BLUSH = 7, CRADLE = 8, RIM = 9, JET = 10, NIGHT = 11;
  vec3 ink(int i, float r) { return mix(uInk[12 + i].rgb, uInk[i].rgb, smoothstep(uFront - 0.10, uFront + 0.05, r)); } // the new light has got as far as uFront
  vec3 gold(float r, float at) { return mix(ink(CORE, at), ink(EMBER, at), smoothstep(0.02, 0.22, r)); } // old stars
  // the disc, in two hues: one for what the kicks built and one for the snares, leaning a
  // little with the chord. Thin matter is deep and dark, thick matter pearl
  vec3 cool(float snares, float much, float r) {
    float t = clamp(1.15 * snares + 0.28 * tri(uKey) + 0.30 * smoothstep(0.45, 1.05, r) - 0.12, 0.0, 1.0);
    vec3 c = mix(mix(ink(LOW, r), ink(LOW + 1, r), t), mix(ink(BODY, r), ink(BODY + 1, r), t), smoothstep(0.0, 0.55, much));
    return mix(c, ink(PEARL, r), 0.72 * smoothstep(0.45, 1.5, much));
  }
  // from the heart outwards: the core, a blush, and then the arms
  vec3 warmed(vec3 c, float r, float mass) {
    c = mix(c, ink(BLUSH, r), 0.42 * exp(-pow((r - 0.23 * mass) / 0.10, 2.0)));
    return mix(c, gold(r * 0.7, r), 0.90 * exp(-pow(r / (0.155 * mass), 2.0)));
  }
  float soft3(vec2 p) { return (vnoise(p) * 0.55 + vnoise(p * 2.1 + 5.0) * 0.30 + vnoise(p * 4.3 + 11.0) * 0.15); }
  // dust: dark threads drawn out along the arms. 1 where it is clear
  float clear(vec2 q, float r) {
    float a = atan(q.y, q.x) - uWind * r;
    vec2 along = vec2(cos(a), sin(a)) * (1.4 + 0.5 * r);
    vec2 bend = vec2(vnoise(q * 6.0 + 2.0), vnoise(q * 6.0 + 23.0)) - 0.5;
    float n = soft3(along * 3.0 + q * 2.2 + bend * 0.9 + 11.0), where = smoothstep(0.42, 0.66, vnoise(q * 4.0 + 41.0));
    float fine = soft3(q * 17.0 + bend * 3.0 + 7.0);
    float thread = smoothstep(0.16, 0.0, abs(n - 0.5)) * where * (0.45 + 0.9 * fine);
    return 1.0 - 0.78 * clamp(thread, 0.0, 1.0) * smoothstep(0.05, 0.16, r) * smoothstep(1.15, 0.8, r);
  }
  // clouds where stars are being born, pink, strung along the thickest parts
  float cradle(vec2 q, float dense) { float n = clamp((vnoise(q * 19.0 + 3.0) * 0.62 + vnoise(q * 41.0 + 17.0) * 0.38 - 0.52) / 0.34, 0.0, 1.0); return n * n * smoothstep(0.30, 1.10, dense); }
  // The voice has a colour of its own, as a real jet does: it is not starlight. It belongs all
  // the same, because it leaves in the colour of the core, because the clouds in the arms
  // carry a little of it too, and because it lights the disc around it
  vec3 sings(float z) {
    float r = z * 0.9;
    vec3 c = mix(ink(CORE, r), ink(JET, r), smoothstep(0.02, 0.30, z));
    return mix(c, ink(PEARL, r), 0.28 * smoothstep(0.45, 1.05, z));
  }
  float lamplight(float r) { float s = heard(2.0, r / 0.90); return s * s * exp(-r * 5.0) * (1.0 - 0.6 * uOut); }
  vec4 seen(vec3 p) {
    vec3 v = p - uEye;
    return vec4(dot(v, uRight) * uZoom / uAspect, dot(v, uUp) * uZoom, 0.0, dot(v, uAhead));
  }
  `;
  const GLSL_POINT = `
  uniform float uPx;
  out vec3 vCol; out float vGiant;
  void put(vec3 p, vec3 col, float grain, float giant) {
    vec4 v = seen(p);
    if (v.w < 0.012) return;
    float size = uPx * (0.62 + 0.7 * grain * grain + 1.7 * giant) * clamp(0.66 / v.w, 0.85, 9.0);
    float blur = uPx * 16.0 * smoothstep(0.17, 0.015, v.w) * (1.0 - uOut), wide = min(size + blur, 42.0 * uPx);
    vGiant = giant * smoothstep(1.6 * uPx, 3.2 * uPx, wide);
    wide *= 1.0 + 1.8 * vGiant;
    gl_Position = v; gl_PointSize = max(wide, 1.0);
    vCol = col * pow(size * (1.0 + 1.8 * vGiant) / max(wide, 1.0), 1.6) * (1.0 + 1.3 * giant) * smoothstep(0.012, 0.07, v.w);
  }
  `;
  const POINT_FRAG = `#version 300 es
  precision highp float;
  in vec3 vCol; in float vGiant; out vec4 fragColor;
  void main() {
    vec2 d = (gl_PointCoord - 0.5) * 2.0;
    float r2 = dot(d, d), disc = exp(-r2 * mix(3.2, 26.0, vGiant));
    float glint = vGiant * 0.30 * (exp(-abs(d.x) * 34.0 - abs(d.y) * 3.6) + exp(-abs(d.y) * 34.0 - abs(d.x) * 3.6));
    fragColor = vec4(vCol * (disc + glint) * (1.0 - smoothstep(0.7, 1.0, r2)), 1.0);
  }`;

  // where matter lies the stars burn; where there is none they are dark
  const STAR_VERT = `#version 300 es
  precision highp float;
  ${M.GLSL_LIB}
  ${GLSL_SPACE}
  ${GLSL_POINT}
  uniform float uOrbit, uMass, uFat;
  void main() {
    int id = gl_VertexID;
    vec2 h = hash22(vec2(float(id % 4096), float(id / 4096)) + 0.5), g = hash22(vec2(float(id / 4096), float(id % 4096)) * 1.7 + 9.0);
    vec2 e = hash22(vec2(float(id % 977), float(id / 977)) * 2.3 + 41.0);
    gl_Position = vec4(2.0, 2.0, 0.0, 1.0); gl_PointSize = 1.0; vCol = vec3(0.0); vGiant = 0.0;
    float inside = 1.0 - uOut;

    if (id >= ${DISC + CORE}) { // THE VOICE: a jet out of the heart, straight up. (Another goes down, unseen from here)
      float z = 1.25 * h.x, late = z / 0.72, sung = heard(2.0, late);
      if (sung < 0.01) return;
      float tune = 0.4 * heard(1.0, late) + 0.3 * (heard(1.0, late + 0.06) + heard(1.0, max(late - 0.06, 0.0)));
      float a = g.x * 6.28318, w = sqrt(-2.0 * log(max(h.y, 1e-3))) * 0.5; // a dense core in a thin sheath
      float wide = 0.005 + 0.036 * z + 0.026 * sung * smoothstep(0.0, 0.2, z), turn = z * 16.0 - uTime * 5.0;
      vec3 p = vec3(normalize(uRight.xy) * (tune - 0.42) * 0.62 * smoothstep(0.02, 0.50, z) + vec2(cos(a + turn), sin(a + turn)) * w * wide, z);
      float below = id % 4 == 0 ? 1.0 : 0.0;     // from inside, the disc hides that one
      p.z *= 1.0 - 2.0 * below;
      float knot = sung * sung * (0.45 + 0.55 * smoothstep(0.9, 0.0, w));
      put(p, mix(sings(z), mix(ink(PEARL, z), vec3(1.0), 0.5), 0.36 * exp(-w * w * 4.0)) * knot * 1.70 * (1.0 - below * inside) * smoothstep(1.25, 0.70, z), g.y, step(0.993, g.y));
      return;
    }

    if (id >= ${DISC}) { // THE CORE: every star on its own tilted orbit, the inner ones quickest
      float far = pow(h.x, 1.25), a = (0.012 + 0.098 * sqrt(far) + 0.05 * far * far) * uMass * (1.0 + 0.30 * uBeat * (0.3 + far));
      float lean = acos(clamp(1.0 - 2.0 * h.y, -1.0, 1.0)) - 1.5708 + 1.5708 * step(0.5, g.x), node = e.x * 6.28318, at = e.y * 6.28318 + uOrbit / (0.25 + 2.2 * far);
      vec3 p = vec3(cos(at), sin(at) * cos(lean), sin(at) * sin(lean));
      p = a * vec3(p.x * cos(node) - p.y * sin(node), p.x * sin(node) + p.y * cos(node), p.z * uFat);
      float near = dot(normalize(p + 1e-5), -uAhead);              // the side facing you is the brighter
      float lit = (0.30 + 0.30 * exp(-far * 5.0)) * (0.14 + 0.86 * smoothstep(-0.8, 0.9, near)) * (0.60 + 0.40 * uMass + 0.8 * uBeat * exp(-far * 2.0));
      lit *= 0.45 + 0.55 * smoothstep(0.0, 0.035, abs(p.z)); // dust in the plane of the disc cuts across it
      put(p, mix(mix(ink(CORE, a), vec3(1.0), 0.35), gold(0.03 + 0.20 * far, a), smoothstep(0.0, 0.30, far)) * lit, g.x, step(0.985, g.y));
      return;
    }

    // THE DISC. A star's home is fixed; the matter around draws it closer, and lights it
    float r = 0.04 + 1.12 * pow(h.x, 0.58), a = e.x * 6.28318;
    vec4 m0 = matter(a - 0.09, r), m1 = matter(a + 0.09, r);
    // out in the empty dark most would never be seen, so only some are drawn, a little brighter
    float empty = 1.0 - smoothstep(0.02, 0.08, dot(m0.xyz + m1.xyz, vec3(1.0)));
    if (g.y > 1.0 - 0.6 * empty) return;
    a += clamp(dot(m1.xyz - m0.xyz, vec3(0.42, 0.42, 0.12)), -0.13, 0.13); // (threads stay loose)
    vec4 m = matter(a, r);
    float dense = m.x + m.y + m.z;
    dense *= smoothstep(0.02, 0.85, dense);
    float home = r, th = a + uWind * r;
    r *= breath();
    vec2 p = vec2(cos(th), sin(th)) * r;
    p += silk(p, g, r);
    vec2 q = p; p = turned(p); r = length(p);
    vec3 ring = rings(r);
    float here = min(dense, 1.4), up = (h.y + g.x + g.y - 1.5) / 1.5;
    float z = surface(q, r, ring) + up * (0.007 + 0.022 * r + 0.060 * here * exp(-r * 1.1)) * (0.6 + 0.8 * g.y); // arms have body
    float thrown = g.x > 0.74 ? ring.z * g.y * g.y * smoothstep(0.08, 0.34, r) * min(1.0, here * 1.5) : 0.0;
    z += thrown * 0.20;
    float crest = clamp((bass(r) - 0.32) * 1.7, 0.0, 1.0), ember = 1.0 + 0.45 * sin(uTime * (0.7 + 1.6 * g.y) + h.y * 40.0) * uCalm;
    float lit = 0.022 + 0.045 * uCalm * (0.4 + 0.6 * exp(-home * 2.5)) * ember + here * (0.18 + 0.66 * alight(home)) * ember + 0.30 * m.w + here * (0.55 * crest * crest + 1.7 * ring.x) + 0.16 * ring.x + 2.0 * thrown;
    lit *= mix(1.0, mix(0.50, 1.0, smoothstep(1.55, 0.65, dot(vec3(p, z) - uEye, uAhead))), inside); // the far side is seen edge on, and piles up
    float open = clear(q, home), pink = cradle(q, dense);
    lit *= mix(0.30, 1.0, open) * (0.60 + 0.80 * g.y * g.y);
    vec3 col = cool(m.y / (m.x + m.y + 0.6 * m.z + 0.04), 0.10 + 0.75 * here + 0.55 * h.y * h.y + 0.5 * ring.x, r);
    col = mix(col, ink(PEARL, r), 0.30 * m.z / (dense + 0.10));
    col = warmed(col, r, uMass);
    float lent = lamplight(r);                       // the light of whoever is singing
    col = mix(col, ink(JET, r), 0.60 * lent); lit *= 1.0 + 1.3 * lent;
    col = mix(col, ink(CRADLE, r), min(1.0, pink * 1.6) * step(0.45, g.y));
    lit *= 1.0 + 1.2 * pink;
    col = mix(col, ink(EMBER, r), 0.55 * step(0.90, fract(g.x * 71.0)) * (1.0 - pink)); // here and there an old one
    col = mix(col, mix(ink(PEARL, r), vec3(1.0), 0.4), clamp(0.30 * m.w + 0.20 * ring.x + 0.5 * thrown, 0.0, 0.7));
    col = mix(col, mix(col, ink(RIM, r), 0.6), smoothstep(0.50, 1.05, r));
    float turning = exp(-pow((r - uFront) / 0.05, 2.0)); // where the new light has just arrived
    col = mix(col, vec3(1.0), 0.35 * turning); lit *= 1.0 + 1.6 * turning;
    put(vec3(p, z), col * lit * (1.0 + 1.1 * empty) * mix(1.0, 1.25, uOut), h.y, step(0.994, e.y) * min(1.0, here * 2.0));
  }`;

  // what is in the air just now: streaks, each from where its star is to where it was
  const THROW_VERT = `#version 300 es
  precision highp float;
  ${M.GLSL_LIB}
  ${GLSL_SPACE}
  uniform float uPx, uMass;
  uniform vec4 uRun[${THROWN}], uRun2[${THROWN}]; // angle, radius, power, kind; how far, how fast, s since it left, s it takes
  out vec3 vCol; out vec2 vAt;
  vec3 place(float u, vec2 h, vec2 g, vec4 run, vec4 more, float far, float high) {
    float v = clamp(u, 0.0, 1.0), r = 0.03 + (far - 0.03) * (1.0 - (1.0 - v) * (1.0 - v)); // quick away, and slowing
    float wide = run.w > 1.5 ? 0.028 : 0.22, th = run.x + (h.x + g.y - 1.0) * wide * (0.35 + 0.65 * v) + uWind * r;
    vec2 p = vec2(cos(th), sin(th)) * r * breath();
    p += silk(p, g, r) * v * v;                 // where it lands is where the matter lies
    vec2 q = p; p = turned(p); r = length(p);
    return vec3(p, surface(q, r, vec3(0.0)) * v + high * 4.0 * v * (1.0 - v));
  }
  void main() {
    gl_Position = vec4(2.0, 2.0, 0.0, 1.0); vCol = vec3(0.0); vAt = vec2(0.0);
    int id = gl_VertexID / 6, corner = gl_VertexID % 6;
    vec4 run = uRun[gl_InstanceID], more = uRun2[gl_InstanceID];
    if (run.z < 0.01) return;
    vec2 h = hash22(vec2(float(id), float(gl_InstanceID)) + 0.5), g = hash22(vec2(float(id) * 1.7, float(gl_InstanceID) + 9.0)), e = hash22(vec2(float(id) * 2.3 + 5.0, float(gl_InstanceID)));
    bool note = run.w > 1.5, snare = run.w > 0.5 && !note;
    if (note && id > 110) return;               // a note is a small thing
    float took = more.w * (note ? 0.96 + 0.10 * e.x : 0.65 + 0.70 * e.x), u = (more.z - (note ? 0.075 : 0.07) * h.y * h.y) / took;
    if (u < 0.0 || u > 1.25) return;
    float far = more.x * (note ? 0.97 + 0.04 * g.x : 0.28 + 0.72 * sqrt(g.x));
    float loft = fract(run.w) / 0.45;
    float high = far * (note ? 0.05 + 0.50 * loft * (0.94 + 0.10 * e.y) : snare ? 0.07 + (0.20 + 0.30 * loft) * e.y * e.y : 0.02 + (0.16 + 0.42 * loft) * e.y * e.y);
    vec4 a = seen(place(u, h, g, run, more, far, high)), b = seen(place(u - (note ? 0.018 + 0.030 * loft : 0.038) / took, h, g, run, more, far, high));
    if (a.w < 0.03 || b.w < 0.03) return;
    vec2 pa = a.xy / a.w * vec2(uAspect, 1.0), pb = b.xy / b.w * vec2(uAspect, 1.0), dir = pa - pb;
    dir = length(dir) > 1e-5 ? normalize(dir) : vec2(1.0, 0.0);
    float size = uPx / 900.0 * (0.55 + 0.85 * h.y * h.y) * (note ? 1.5 : 1.0) * clamp(0.60 / a.w, 0.7, 7.0);
    vec2 c = vec2(corner == 1 || corner == 2 || corner == 4, corner == 2 || corner == 4 || corner == 5);
    vec2 p = mix(pb, pa, c.x) + dir * (c.x - 0.5) * size * 2.0 + vec2(-dir.y, dir.x) * (c.y - 0.5) * 2.0 * size;
    gl_Position = vec4(p / vec2(uAspect, 1.0), 0.0, 1.0);
    vAt = c * 2.0 - 1.0;
    float r = 0.03 + far * clamp(u, 0.0, 1.0);
    vec3 col = mix(cool(snare ? 0.9 : note ? 0.4 : 0.0, 0.7, r), mix(ink(PEARL, r), vec3(1.0), 0.45), (note ? 0.85 : 0.45) * (1.0 - 0.6 * min(u, 1.0)));
    col = mix(ink(CORE, r), col, smoothstep(0.03, 0.22, r));   // it leaves the heart still hot
    float lit = run.z * mix(0.22, 1.0, smoothstep(0.03, 0.20, r)) * (note ? 1.7 + 1.6 * loft : 1.35) * smoothstep(0.0, 0.05, u) * (1.0 - smoothstep(0.92, 1.25, u)); // and goes out as it sinks in
    vCol = col * lit * (0.5 + 0.9 * e.x) / clamp(length(pa - pb) / (size * 5.0), 1.0, 2.6) * smoothstep(0.03, 0.10, a.w);
  }`;
  const STREAK_FRAG = `#version 300 es
  precision highp float;
  in vec3 vCol; in vec2 vAt; out vec4 fragColor;
  void main() {
    float across = exp(-vAt.y * vAt.y * 3.5), along = smoothstep(-1.0, 0.75, vAt.x) * smoothstep(1.0, 0.80, vAt.x);
    fragColor = vec4(vCol * across * along, 1.0);
  }`;

  // the map: what was there fades and spreads a little, and what flies past adds to it
  const MAP_FRAG = M.FRAG_HEADER + M.GLSL_LIB + `
  uniform sampler2D uOld;
  uniform vec4 uRun[${THROWN}], uRun2[${THROWN}];
  uniform float uDt, uHaze, uReachOut, uDrift;
  void main() {
    float r = vUV.y * 1.2, a = vUV.x * 6.28318;
    vec2 px = vec2(1.0 / ${MAPW.toFixed(1)}, 1.0 / ${MAPH.toFixed(1)});
    vec2 at = vec2(vUV.x, clamp(vUV.y - uDt * 0.0035, 0.003, 0.997)); // it all moves slowly outwards
    vec4 m = texture(uOld, at), side = texture(uOld, at + vec2(px.x, 0.0)) + texture(uOld, at - vec2(px.x, 0.0));
    m.xy = mix(m.xy, side.xy * 0.5, min(0.5, uDt * 1.1));            // an old arm is a broad one
    m.xyz *= exp(-uDt / vec3(26.0, 24.0, 15.0));
    m.w *= exp(-uDt / 0.55);
    vec4 add = vec4(0.0);
    for (int i = 0; i < ${THROWN}; i++) {
      vec4 run = uRun[i], more = uRun2[i];
      if (run.z < 0.01) continue;
      float d = r - run.y;
      if (abs(d) > 0.10) continue;
      float off = abs(a - mod(run.x, 6.28318)); off = min(off, 6.28318 - off);
      bool note = run.w > 1.5;
      float wide = note ? 0.060 + 0.11 * r : 0.12 + 0.05 * r;
      float lay = run.z * exp(-off * off / (wide * wide)) * exp(-d * d * 900.0) * uDt * more.y * 17.0 * smoothstep(1.0, 0.75, run.y / more.x * 0.98);
      if (note) add.z += lay * 0.24; else if (run.w > 0.5) add.y += lay * 0.15; else add.x += lay * 0.19;
      add.w += lay * (note ? 0.45 : 0.30);
    }
    // haze: a steady sound fills the disc unevenly, in drifts
    float patches = smoothstep(0.35, 0.75, fbm(vec2(cos(a), sin(a)) * (1.2 + 2.4 * r) + vec2(r * 3.0 - uDrift * 2.0, 4.0)));
    add.z += uHaze * uDt * (0.25 + patches) * smoothstep(uReachOut + 0.15, uReachOut - 0.45, r);
    m.xyz += add.xyz * max(vec3(0.0), 1.0 - m.xyz / vec3(1.0, 1.0, 0.75));
    m.w = min(1.0, m.w + add.w);
    fragColor = m;
  }`;

  // the glow in the water, and the heart: soft, so drawn small
  const GLOW_FRAG = M.FRAG_HEADER + M.GLSL_LIB + GLSL_SPACE + `
  uniform float uHeart, uFloor, uMass;
  void main() {
    vec2 s = (vUV * 2.0 - 1.0) * vec2(uAspect, 1.0) / uZoom;
    vec3 ray = normalize(uAhead + uRight * s.x + uUp * s.y);
    vec3 col = ink(NIGHT, 1.3) * mix(1.0, 0.22, smoothstep(-0.05, 0.60, ray.z));
    float t = (uFloor - uEye.z) / ray.z;
    if (t > 0.0) {
      vec2 p = (uEye + ray * t).xy / breath();
      float close = smoothstep(0.02, 0.22, t) * smoothstep(0.0, 0.05, abs(ray.z)), r = length(p);
      float c0 = cos(uSpin), s0 = sin(uSpin);
      vec2 q = mat2(c0, -s0, s0, c0) * p;       // as it lay before the disc turned
      vec2 bent = q - silk(q - silk(q, vec2(0.5), r), vec2(0.5), r); // the stars are drawn into swirls, and so is this
      float th = atan(bent.y, bent.x) - uWind * length(bent), rr = length(bent);
      vec4 m = matter(th, rr) * 0.28 + (matter(th - 0.05, rr) + matter(th + 0.05, rr) + matter(th, rr - 0.018) + matter(th, rr + 0.018)) * 0.12
             + (matter(th - 0.14, rr) + matter(th + 0.14, rr)) * 0.12;
      float dense = m.x + m.y + m.z, puff = fbm(bent * 5.2 + uDrift * 0.6 + 2.0), curl = fbm(bent * 11.0 + puff * 2.2);
      float cloud = 0.30 + 0.95 * smoothstep(0.28, 0.78, puff * 0.6 + curl * 0.5), open = clear(bent, rr), pink = cradle(bent, dense);
      float body = dense * smoothstep(0.05, 0.95, dense) * cloud, edge = smoothstep(1.25, 0.60, r) * close, crest = clamp((bass(r) - 0.32) * 1.7, 0.0, 1.0);
      float strong = 0.095 + 0.27 * alight(r) + 0.24 * crest * crest + 0.62 * rings(r).x;
      vec3 sea = cool(m.y / (m.x + m.y + 0.6 * m.z + 0.04), body * 0.62 + 0.30 * rings(r).x, r);
      sea = warmed(sea, r, uMass);
      sea = mix(sea, ink(RIM, r), 0.55 * smoothstep(0.50, 1.05, r));
      col += sea * edge * body * strong * open * mix(1.0, 2.1, uOut);
      col += mix(ink(CRADLE, r), mix(ink(CRADLE, r), vec3(1.0), 0.55), pink) * edge * pink * (0.16 + 0.70 * strong) * (0.4 + 0.8 * curl) * mix(0.4, 1.0, open);
      vec3 veil = mix(ink(EMBER, r), cool(0.35, 0.34, r), smoothstep(0.03, 0.30, r));
      col += mix(ink(PEARL, r), vec3(1.0), 0.3) * edge * exp(-pow((r - uFront) / 0.045, 2.0)) * (0.05 + 0.5 * body);
      col += veil * edge * (0.022 + 0.055 * uMass * exp(-r * 3.0)) * (0.55 + 0.6 * puff) * mix(0.55, 1.0, open) * mix(1.0, 1.9, uOut); // light between the arms
      col += ink(JET, r) * edge * lamplight(r) * (0.07 + 0.22 * body);
      col += sea * edge * (0.07 * rings(r).x + 0.05 * m.w);
    }
    // where this line of sight comes closest to the jet, and how much is sung there
    float along = (uEye.z - dot(uEye, ray) * ray.z) / max(1.0 - ray.z * ray.z, 1e-3), bow = 0.0;
    for (int i = 0; i < 2; i++) { // (the jet is bent, so look twice)
      bow = (0.5 * (heard(1.0, along / 0.72) + heard(1.0, along / 0.72 + 0.06)) - 0.42) * 0.62 * smoothstep(0.02, 0.50, along);
      vec3 o = uEye - vec3(normalize(uRight.xy) * bow, 0.0);
      along = (o.z - dot(o, ray) * ray.z) / max(1.0 - ray.z * ray.z, 1e-3);
    }
    if (along > 0.0 && along < 1.25) {
      vec3 o = uEye - vec3(normalize(uRight.xy) * bow, along), gap = o - ray * dot(o, ray);
      float sung = heard(2.0, along / 0.72), wide = 0.012 + 0.050 * along;
      float d2 = dot(gap, gap) / (wide * wide);
      col += (mix(sings(along), mix(ink(PEARL, along), vec3(1.0), 0.5), 0.55 * exp(-d2 * 3.0)) * (0.42 * exp(-d2 * 2.2) + 0.075 * exp(-sqrt(d2) * 0.9))) * sung * sung * smoothstep(1.25, 0.6, along);
    }
    vec4 h = seen(vec3(0.0));
    if (h.w > 0.0) {
      vec2 d = (vUV * 2.0 - 1.0 - h.xy / h.w) * vec2(uAspect, 1.0) * h.w / uZoom;
      float r = length(d);
      col += mix(ink(CORE, r), vec3(1.0, 0.97, 0.94), 0.45) * (exp(-r * r * 12000.0) * 0.8 + exp(-r * 24.0) * 0.13 * uMass + exp(-r * 7.5) * 0.08 * uMass) * uHeart;
    }
    fragColor = vec4(col, 1.0);
  }`;

  const FAR_VERT = `#version 300 es
  precision highp float;
  ${M.GLSL_LIB}
  ${GLSL_SPACE}
  uniform float uPx;
  out vec3 vCol; out float vGiant;
  void main() { // the night behind it all: faint, still, and the same for every sound
    vec2 h = hash22(vec2(float(gl_VertexID), 5.1)), g = hash22(vec2(float(gl_VertexID), 77.7));
    float z = h.x * 2.0 - 1.0, a = h.y * 6.28318, r = sqrt(1.0 - z * z);
    vec4 v = seen(uEye + vec3(cos(a) * r, sin(a) * r, z) * 40.0);
    gl_Position = v.w > 0.0 ? v : vec4(2.0, 2.0, 0.0, 1.0);
    gl_PointSize = max(1.0, uPx * (0.8 + g.x));
    vGiant = 0.0;
    vCol = mix(mix(vec3(1.0, 0.72, 0.50), vec3(1.0, 0.95, 0.88), smoothstep(0.0, 0.4, g.y)), vec3(0.62, 0.78, 1.0), smoothstep(0.5, 1.0, g.y)) * (0.05 + 0.75 * pow(g.x, 7.0));
  }`;
  const COPY_FRAG = M.FRAG_HEADER + `
  uniform sampler2D uSrc;
  void main() { fragColor = texture(uSrc, vUV); }`;
  const SHOW_FRAG = M.FRAG_HEADER + M.GLSL_LIB + `
  uniform sampler2D uSrc, uBloom, uHalo;
  void main() {
    vec3 col = texture(uSrc, vUV).rgb + texture(uBloom, vUV).rgb * 0.50 + texture(uHalo, vUV).rgb * 0.34;
    float d = length((vUV - 0.5) * vec2(1.0, 0.85));
    col *= 1.0 - d * d * 0.62;
    // highlights turn pale and creamy instead of burning out, and keep their hue on the way
    float top = max(col.r, max(col.g, col.b)) + 1e-5;
    vec3 hue = mix(col / top, vec3(1.0, 0.99, 0.975), 0.74 * smoothstep(0.85, 3.8, top));
    col = hue * (1.0 - exp(-top * 1.45));
    col = mix(col, col * col * (3.0 - 2.0 * col), 0.30);
    fragColor = vec4(col + (hash12(gl_FragCoord.xy) - 0.5) / 255.0, 1.0);
  }`;

  // THE LIGHTS. In order: shadow and body of the arms, each at two ends of its range; their
  // brightest; core, and its outskirts; the blush round it; the clouds where stars are born,
  // which echo the voice; the rim; the voice; the night. `mood`: how major, how bright and how driving, within
  // the range that songs really cover
  const rgb = hex => [parseInt(hex.slice(0, 2), 16) / 255, parseInt(hex.slice(2, 4), 16) / 255, parseInt(hex.slice(4, 6), 16) / 255];
  const LIGHTS = [
    // what the eye would see
    { name: 'visible', mood: [0.62, 0.48, 0.56], ink: ['0a2050', '241258', '3a86f0', '9a5cf0', 'd4e4ff', 'ffe0ae', 'ff9c58', 'ff8f86', 'ff5c7c', '7046d8', 'ff9f98', '080c1c'] },
    // sulphur and oxygen as Hubble shows them: amber on teal
    { name: 'hubble', mood: [0.86, 0.47, 0.60], ink: ['04323e', '3c2006', '18a0a8', 'f0982a', 'ffeccb', 'fff6e2', 'ffc870', 'f2b050', 'ff8a66', '0c5f86', 'ff9a78', '04101a'] },
    // dust glowing in the infrared: rust and copper, with cold blue between, round a white core
    { name: 'infrared', mood: [0.46, 0.34, 0.50], ink: ['3e100a', '0c2234', 'dc5626', '3f8cc0', 'ffdcb4', 'e2eeff', '9cc4ee', 'ffb48a', '8cc4ff', '7a2038', 'a8d4ff', '140806'] },
    // hydrogen: crimson and violet
    { name: 'hydrogen', mood: [0.42, 0.48, 0.70], ink: ['400620', '240a4c', 'ea2c58', '8a3cf0', 'ffd6de', 'fff0d8', 'ffb070', 'ff8a6a', 'ffb45a', '6a18a0', 'ffc27c', '12040e'] },
    // oxygen: jade and deep water
    { name: 'oxygen', mood: [0.54, 0.52, 0.34], ink: ['04342a', '06264a', '1cc08e', '2f8ce0', 'e2fff0', 'fffbe0', 'f0e08a', 'c8f0a0', 'ffd07e', '1a4fa8', 'ffd79a', '03100e'] },
    // hot young stars in the ultraviolet: silver and ice, almost no colour, one hot accent
    { name: 'ultraviolet', mood: [0.68, 0.66, 0.46], ink: ['1a2a42', '2c2148', '9cc0e8', 'a888ec', 'ffffff', 'f6f2ff', 'c0ccf6', 'dcd2ff', 'ff968c', '4a5cb4', 'ffb09c', '0a0e18'] },
    // the last sun on it: apricot over violet
    { name: 'dusk', mood: [0.93, 0.56, 0.42], ink: ['3a120e', '260c48', 'ff8e5c', '8656f0', 'ffe8d2', 'fff2c8', 'ffc46a', 'ff9a86', 'b4b0ff', '4a2cb0', 'a8bcff', '12081a'] },
  ].map(l => ({ ...l, flat: l.ink.flatMap(h => [...rgb(h).map(v => v * v * 0.35 + v * 0.65), 1]) }));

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
      const pStar = glc.program(POINT_FRAG, STAR_VERT), pThrow = glc.program(STREAK_FRAG, THROW_VERT), pMap = glc.program(MAP_FRAG), pGlow = glc.program(GLOW_FRAG);
      const pFar = glc.program(POINT_FRAG, FAR_VERT), pCopy = glc.program(COPY_FRAG), pShow = glc.program(SHOW_FRAG);
      const bloom = M.makeBloom(glc, { div: 4, passes: 3 }), haloed = M.makeBloom(glc, { div: 14, passes: 4 });
      const vao = gl.createVertexArray();
      const map = glc.pingpong(MAPW, MAPH, { repeat: true });
      map.a.clear(); map.b.clear();
      let main = null, glow = null;

      function texture(w, h, inside, format, data, filter, wrap) {
        const tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, inside, w, h, 0, format, gl.FLOAT, data);
        for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter],
          [gl.TEXTURE_WRAP_S, wrap], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
        return tex;
      }
      const sound = new Float32Array(COLS * ROWS);
      const soundTex = texture(COLS, ROWS, gl.R32F, gl.RED, sound, gl.getExtension('OES_texture_float_linear') ? gl.LINEAR : gl.NEAREST, gl.REPEAT);
      let col = 0, due = 0;

      const hits = M.makeHits({ snare: 0.20, kick: 0.22 }), tension = M.makeTension();
      const waves = [], waveData = new Float32Array(WAVES * 4), row = new Float32Array(ROWS);
      const thrown = [], runData = new Float32Array(THROWN * 4), runMore = new Float32Array(THROWN * 4);
      const since = new Float32Array(12).fill(1);
      let still = 0, clock = 0, now = 0;        // the song's own clock stops in silence
      let spin = 0, wind = 4.2, drift = 0, key = 0.6, seaKey = 0.6, tune = 0.5, sung = 0, bass = 0, haze = 0;
      let kicks = 0, snares = 0, heart = 0.3, level = 0, energy = 0, above = 0, mass = 0.35, orbit = 0, fat = 0.7;
      // major or minor: how well the notes of the last while fit each kind of scale
      const MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88], MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
      const notes = new Float32Array(12), feel = [0.5, 0.5, 0.5], inks = new Float32Array(96);
      let light = Math.floor(Math.random() * LIGHTS.length), before = light, worn = [], front = 2, lightAge = 0, liftSeen = 0.5, chosen = false;
      function modeOf() {
        let best = [-9, -9];
        [MAJOR, MINOR].forEach((shape, m) => {
          const mean = shape.reduce((a, b) => a + b) / 12, mine = notes.reduce((a, b) => a + b) / 12;
          for (let root = 0; root < 12; root++) {
            let ab = 0, aa = 0, bb = 0;
            for (let k = 0; k < 12; k++) { const x = shape[k] - mean, y = notes[(k + root) % 12] - mine; ab += x * y; aa += x * x; bb += y * y; }
            best[m] = Math.max(best[m], ab / Math.sqrt(aa * bb + 1e-9));
          }
        });
        return clamp01(0.5 + 2.2 * (best[0] - best[1]));
      }
      /** Which light the galaxy is seen in. It changes where the song turns a corner, on a
       *  beat, to whichever suits the music best of those not seen lately. */
      function seeIn(dt, ba) {
        lightAge += dt; front += dt * 0.62;
        for (let k = 0; k < 12; k++) notes[k] += (ba.chroma[k] - notes[k]) * ease(dt, 9) * clamp01(ba.tone * 2);
        const now_ = [modeOf(), clamp01((ba.bright - 0.12) / 0.42), clamp01(0.55 * energy + 0.45 * ba.busy)];
        for (let i = 0; i < 3; i++) feel[i] += (now_[i] - feel[i]) * ease(dt, 6);
        const corner = tension.drop > 0 || Math.abs(ba.lift - liftSeen) > 0.38 && hits.now.hit > 0.4 || still > 1.5;
        const due = !chosen ? now > 14 && hits.now.hit > 0.4 || now > 20 : corner ? lightAge > 22 : lightAge > 70 && hits.now.hit > 0.4 || lightAge > 90;
        if (!due) return;
        let best = -1, top = -9;
        LIGHTS.forEach((l, i) => {
          if (worn.includes(i) || i === light) return;
          const fits = Math.random() * 0.12 - Math.hypot(l.mood[0] - feel[0], (l.mood[1] - feel[1]) * 1.6, (l.mood[2] - feel[2]) * 1.1);
          if (fits > top) { top = fits; best = i; }
        });
        before = light; light = best; worn = [light, before, ...worn].slice(0, 3);
        front = 0; lightAge = 0; liftSeen = ba.lift; chosen = true;
      }

      let lead = 0, arms = 2, folds = 0, wander = 0, spark = 0;
      let grown = 0, lift = 0.3, tight = 0, reachOut = 0.2, calm = 1, pulse = 0;

      /** Throw a cluster out along the spiral. How far it gets is the energy of the song. */
      function fling(angle, kind, power, speed, loft = 0, late = 0) {
        if (thrown.length === THROWN) thrown.splice(Math.max(0, thrown.findIndex(t => t.kind >= NOTE)), 1); // a note gives way first
        const builds = kind >= NOTE ? 1 : late < 0 ? 0.12 : 1;
        const reach = Math.min(1.12, 0.20 + 0.26 * power + 0.72 * Math.max(reachOut, 0.75 * lead * (kind === NOTE)));
        // (they are away at once, and take a second or so to come down)
        const takes = (0.45 + 0.75 * reach) / speed * (1 + 0.35 * loft);
        thrown.push({ angle, r: 0.03, kind: kind + 0.449 * loft, power, reach, takes, builds, age: -Math.max(0, late), now: 0 });
      }
      /** `n` fans round the heart. How they leave it changes from one hit to the next. */
      function fans(n, at, kind, power, speed, way) {
        const each = power * Math.pow(2 / n, 0.45);
        for (let i = 0; i < n; i++) {
          const a = at + i / n * 2 * Math.PI + bell() * 0.08;
          if (way === 1) fling(a, kind, each, speed, 0.1, i * 0.045);                       // one after another, a pinwheel
          else if (way === 2) fling(a, kind, i ? 0.7 * each : 1.15 * each, speed * (i ? 1 : 0.85), i ? 0 : 1); // one of them soars
          else fling(a, kind, each * (0.85 + 0.3 * Math.random()), speed * (0.9 + 0.25 * Math.random()), way === 3 ? 0.6 : 0, way === 3 ? -1 : 0);
        }
      }
      function launch(power, spray, speed) {
        if (waves.length === WAVES) waves.shift();
        waves.push({ r: 0.03, power, spray, speed });
      }

      /** Where the tune is, 0 low .. 1 high: the strongest peak between 180 Hz and 1.4 kHz. */
      function melody(dt, ba) {
        const lo = Math.round(mix(146, 235, lead)), hi = Math.round(mix(313, 392, lead)); // (higher up when the treble leads)
        let sum = 0, at = 0, best = 0;
        for (let c = lo; c < hi; c++) best = Math.max(best, ba.white[c]);
        if (best < 150) return;
        for (let c = lo; c < hi; c++) {
          const w = Math.pow(Math.max(0, ba.white[c] - 128) / (best - 128), 5);
          sum += w; at += w * c;
        }
        tune += ((at / sum - lo) / (hi - lo) - tune) * ease(dt, mix(0.15, 0.07, lead));
      }

      function listen(dt, ba) {
        const on = 1 - ba.quiet, beat = hits.now, QUARTER = Math.PI / 2;
        const mid = (ba.energy[3] + ba.energy[4] + ba.energy[5]) / 3; // how much there is where voices live
        // Where on the disc things land is up to the music too: brighter sounds land further
        // round, and no two hits quite alike, so an arm is as wide and ragged as the playing
        const lean = (ba.bright - 0.45) * 0.5 + wander;
        wander += dt * 0.012 * energy;          // over a minute the arms move round
        // how many arms there are belongs to the passage: two when it is plain, five when it is full
        folds += dt;
        const wants = 2 + Math.round(2 * clamp01((reachOut - 0.60) / 0.60));
        if (wants !== arms && folds > 12 && beat.hit > 0.4) { arms += Math.sign(wants - arms); folds = 0; }
        if (ba.lowTransient >= 0.4) {
          const p = mix(0.6, 1, beat.hit) * ba.lowTransient, way = kicks++ % 4;
          fans(arms, lean + bell() * 0.10 + (way === 3 ? Math.PI / arms : 0), KICK, p, 0.95, way);
          launch(0.75 * p, 0, 1.15);
        } else if (beat.nudge) { fling(lean + bell() * 0.2 + (kicks % arms) / arms * 2 * Math.PI, KICK, 0.35, 0.8); launch(0.22, 0, 1.05); }
        if (ba.snareTransient) {
          const p = ba.snareTransient, way = [3, 0, 3, 2][snares++ % 4];
          fans(arms, Math.PI / arms * 0.95 + lean + bell() * 0.12, SNARE, p, 1.15, way);
          launch(0.85 * p, 1, 1.45);
        }
        // Does the treble lead? Pitched, and with little underneath: a riff on its own before a
        // drop, a synth intro. (Not hi-hats, which have no pitch)
        const top = Math.max(ba.energy[4], ba.energy[5], ba.energy[6], ba.energy[7]), under = (ba.energy[0] + ba.energy[1] + ba.energy[2]) / 3;
        const sings = Math.max(ba.tonal[4], ba.tonal[5], ba.tonal[6], ba.tonal[7]);
        const leads = clamp01((top - 0.6 * under - 0.03) / 0.08) * clamp01((sings - 0.35) / 0.25) * on;
        lead += (leads - lead) * ease(dt, leads > lead ? 0.35 : 0.8);
        // notes: only the clearest one or two of a moment, so that each can be followed
        // (they must be pitched, which drums are not, and sound above the bass, which has its swell)
        const tonal = clamp01(((ba.tonal[2] + ba.tonal[3] + ba.tonal[4] + ba.tonal[5]) / 4 - 0.09) / 0.12) * clamp01((mid - 0.22) / 0.16);
        const struck = Math.max(ba.onset[3], ba.onset[4], ba.onset[5], lead * Math.max(ba.onset[6], ba.onset[7])), pitched = Math.max(tonal, lead);
        above = Math.max(above * Math.exp(-dt / 0.05), struck);
        let first = -1, second = -1;
        for (let k = 0; k < 12; k++) {
          since[k] += dt;
          const hit = Math.max(ba.noteOnset[k], struck > 0.35 ? 0.8 * struck * Math.pow(ba.chroma[k], 3) : 0);
          if (hit * pitched * Math.max(clamp01(above * 6), lead) < 0.16 || since[k] < 0.09) continue;
          if (first < 0 || ba.chroma[k] > ba.chroma[first]) { second = first; first = k; }
          else if (second < 0 || ba.chroma[k] > ba.chroma[second]) second = k;
        }
        for (const k of [first, second]) if (k >= 0) { // a fifth apart, so the notes of a chord run side by side
          since[k] = 0;
          fling((k * 7 % 12) / 12 * 2 * Math.PI + 0.26 + wander + bell() * 0.13, NOTE, k === first ? 0.9 : 0.55, 0.72 + 0.2 * lead, lead * (0.45 + 0.55 * tune));
          if (lead > 0.4 && k === first) { launch(0.30 * lead, 0, 0.9); spark = 1; }
        }
        // a held chord goes on feeding its threads, unseen but for what it leaves
        haze = on * (0.25 + 0.75 * ba.level) * (0.016 + 0.075 * pitched * ba.tone + 0.022 * ba.mid) * (1 + 1.6 * calm);
        // the voice: what is sung is tonal, where drums and most of a bass are not
        const pure = clamp01(((ba.tonal[3] + ba.tonal[4] + ba.tonal[5]) / 3 - 0.13) / 0.12) * clamp01((mid - 0.25) / 0.13);
        const voice = clamp01(((ba.env[3] + ba.env[4] + ba.env[5]) / 3 - 0.32) / 0.34) * pure * clamp01(ba.level * 1.6) * on;
        const riff = lead * clamp01((Math.max(ba.env[4], ba.env[5], ba.env[6]) - 0.25) / 0.35);
        sung += (Math.max(voice, 0.85 * riff) - sung) * ease(dt, Math.max(voice, riff) > sung ? 0.05 : 0.14);
        bass += (ba.low * on - bass) * ease(dt, ba.low > bass ? 0.09 : 0.22);
        if (tension.drop) {
          for (let i = 0; i < 10; i++) fling(i / 10 * 2 * Math.PI + bell() * 0.1, i % 2 ? SNARE : KICK, 1, 1.05 + 0.25 * Math.random());
          launch(1.7 * tension.drop, 1, 0.85);
          heart = 2.4;
        }
      }

      /** the sound of the last seconds, written at a fixed rate whatever the refresh rate */
      function record(dt) {
        due += dt * RATE;
        row[0] = bass; row[1] = tune; row[2] = sung;
        for (let n = Math.min(COLS, Math.floor(due)); n > 0; n--) { col = (col + 1) % COLS; for (let r = 0; r < ROWS; r++) sound[r * COLS + col] = row[r]; }
        due -= Math.floor(due);
        for (let r = 0; r < ROWS; r++) sound[r * COLS + (col + 1) % COLS] = row[r];
      }

      // THE SHOTS. r, h: how far from the heart and how high; to: where it looks, as an angle
      // ahead of itself, a distance out and a height; go: how fast it flies round, against the
      // turning of the disc, so that the stars come to meet it; dr, dh: how it drifts
      const SHOTS = {
        wide:  { r: 0.86, h: 0.330, to: [0.0, 0.10, 0.05], zoom: 1.24, go: 0.07, dr: -0.010, dh: 0 },
        skim:  { r: 0.66, h: 0.085, to: [0.85, 0.34, 0.05], zoom: 1.08, go: 0.30, dr: -0.012, dh: 0 },
        dive:  { r: 0.36, h: 0.085, to: [0.40, 0.05, 0.08], zoom: 1.12, go: 0.24, dr: -0.008, dh: 0 },
        under: { r: 0.25, h: 0.060, to: [0.0, 0.0, 0.200], zoom: 1.00, go: 0.17, dr: 0.004, dh: 0 },
        rim:   { r: 1.06, h: 0.085, to: [0.0, 0.0, 0.075], zoom: 1.42, go: 0.09, dr: -0.022, dh: 0.002 },
        crane: { r: 1.00, h: 0.520, to: [0.0, 0.0, 0.00], zoom: 1.22, go: 0.12, dr: -0.018, dh: 0.010 },
        swoop: { r: 0.62, h: 0.240, to: [0.60, 0.16, 0.02], zoom: 1.12, go: 0.27, dr: 0.030, dh: -0.010 },
        burst: { r: 1.02, h: 0.330, to: [0.0, 0.0, 0.04], zoom: 1.04, go: 0.16, dr: -0.015, dh: 0 },
      };
      const cam = { r: heavy(0.24), h: heavy(0.085), a: heavy(0.4), lr: heavy(0.05), lz: heavy(0.08), go: heavy(0.1), out: heavy(0), ground: heavy(0), turn: heavy(0.05), bank: heavy(0), zoom: heavy(1.2) };
      let shot = 'dive', shotAge = 0, lastShots = ['dive'], liftThen = 0.5, around = -Math.PI / 2;
      let eye = [0, -1, 1], ahead = [0, 1, 0], right = [1, 0, 0], up = [0, 0, 1];
      let out = 0, zoom = 1.35, floor = 0, fall = 0, fallV = 0, seen = 0, glimpse = 0, full = 0;
      const hillAt = (x, y) => HILLS.reduce((z, h) => z + h[0] * Math.sin(x * h[1] + y * h[2] + h[3]), 0);

      /** What the passage calls for next, and never one of the last two. */
      function direct(dt, ba) {
        shotAge += dt;
        const high = smooth(clamp01((lift - 0.50) / 0.40)), change = Math.abs(lift - liftThen) > 0.28;
        const close = SHOTS[shot].h < 0.12 ? 0.75 : 1;             // (the close ones are intense, so they are shorter)
        const least = tension.drop ? 0 : change ? 3 : mix(8, 5.5, high) * close, most = mix(12, 9, high) * close;
        if (!tension.drop && shotAge < least) return;
        if (!tension.drop && hits.now.hit < 0.4 && !(lead > 0.5 && spark === 1) && shotAge < most) return; // it sets off on a beat
        const near = SHOTS[shot].h < 0.12;                         // close, then wide, then close: energy, then what it is
        const choice = tension.drop ? ['burst'] : near ? (high > 0.55 ? ['crane', 'swoop', 'wide', 'burst'] : ['wide', 'crane', 'swoop'])
          : lead > 0.5 ? ['under', 'dive', 'skim'] : high > 0.55 ? ['skim', 'dive', 'skim', 'under'] : calm > 0.6 ? ['dive', 'rim', 'under'] : ['skim', 'dive', 'rim', 'under'];
        const fresh = choice.filter(s => !lastShots.includes(s));
        shot = fresh.length ? fresh[Math.floor(Math.random() * fresh.length)] : choice[0];
        lastShots = [shot, lastShots[0]]; shotAge = 0; liftThen = lift;
      }

      function look(dt, ba) {
        // looking back: when it falls quiet, after a big passage, or failing that in some
        // calmer moment: not every song has one, and many are never heard to the end
        seen += dt; full = Math.max(full * Math.exp(-dt / 9), lift);
        if (glimpse > 0) glimpse -= dt;
        else if (now > 50 && tight < 0.4 && (seen > 70 && full > 0.72 && ba.lift < 0.45 || seen > 105 && ba.lift < 0.60 || seen > 150)) { glimpse = 9; seen = 0; }
        const back = still > 1.3 && now > 8 || glimpse > 0;
        out = clamp01(cam.out.go(back ? 1 : 0, back ? 3.6 : 3.0, dt));

        // gravity, and the burst that ends it
        const pull = (1 - 0.6 * lead) * smooth(clamp01((tight - 0.30) / 0.45)) * (1 - clamp01((still - 1.3) / 1.0));
        if (tension.drop) fallV = -9 * tension.drop;
        const w = pull > fall ? 1.3 : 4.2;
        fallV += ((pull - fall) * w * w - 2 * 0.55 * w * fallV) * dt;
        fall = Math.max(-0.6, Math.min(1, fall + fallV * dt));

        direct(dt, ba);
        const s = SHOTS[shot], high = smooth(clamp01((lift - 0.50) / 0.42)), quick = mix(3.0, 2.0, high) * (shot === 'burst' && shotAge < 2 ? 0.55 : 1);
        const small = mix(0.62, 1, smooth(grown)), slow = (1 - 0.65 * tight * (1 - lead)) * (0.55 + 0.75 * energy + 0.30 * high) * (still > 0.3 ? 0.4 : 1);
        const r = Math.max(0.15, cam.r.go((s.r + s.dr * shotAge) * small - 0.10 * Math.min(0, fall), quick, dt));
        const h = Math.max(0.03, cam.h.go((s.h + s.dh * shotAge) * mix(0.8, 1, small) + 0.08 * Math.max(0, -fall), quick, dt));
        around = (around - dt * cam.go.go(s.go * slow, 1.6, dt)) % (2 * Math.PI);
        const cx = Math.cos(around), cy = Math.sin(around);
        const c = Math.cos(-spin), sn = Math.sin(-spin), low = sound[(col - Math.round(Math.min(4, r / 0.42) * RATE) + COLS * 4) % COLS];
        floor = hillAt((c * cx - sn * cy) * r, (sn * cx + c * cy) * r) + (low - 0.30) * 0.115; // the swell under you, right now
        const ground = cam.ground.go(floor * 0.85, 0.55, dt);
        const bank = cam.bank.go(-0.55 * (cam.go.x - 0.06) * (s.to[0] > 0.3 ? 1 : 0.4) + 0.025 * Math.sin(clock * 0.21), 1.4, dt);
        zoom = mix(cam.zoom.go(s.zoom, quick, dt), 1.75, smooth(out));

        const k = smooth(out), far = 1.86, tip = 1.16;
        const near = [cx * r, cy * r, h + ground], away = [cx * Math.cos(tip) * far, cy * Math.cos(tip) * far, Math.sin(tip) * far];
        eye = near.map((x, i) => mix(x, away[i], k));
        const ta = around - cam.a.go(s.to[0], quick, dt), tr = cam.lr.go(s.to[1], quick, dt), tz = cam.lz.go(s.to[2], quick, dt);
        const at = [mix(Math.cos(ta) * tr, 0, k), mix(Math.sin(ta) * tr, 0, k), mix(tz + ground * 0.4, 0, k)], v = eye.map((e, i) => at[i] - e), len = Math.hypot(...v);
        ahead = v.map(x => x / len);
        const f = Math.hypot(ahead[0], ahead[1]) || 1e-4;
        const r0 = [ahead[1] / f, -ahead[0] / f, 0], u0 = [r0[1] * ahead[2], -r0[0] * ahead[2], r0[0] * ahead[1] - r0[1] * ahead[0]];
        const cb = Math.cos(bank * (1 - k)), sb = Math.sin(bank * (1 - k));
        right = r0.map((x, i) => x * cb + u0[i] * sb); up = u0.map((x, i) => x * cb - r0[i] * sb);
      }

      function set(prog) {
        inks.set(LIGHTS[before].flat); inks.set(LIGHTS[light].flat, 48);
        return prog.use().f('uWind', wind).f('uSpin', spin).f('uMass', mass).f('uOrbit', orbit).f('uFat', fat).f('uKey', seaKey).fv('uWave', waveData).f('uHead', col + due + 0.5)
          .f('uOut', smooth(out)).f('uFall', fall).f('uTime', clock).f('uDrift', drift).f('uAlight', reachOut).f('uCalm', calm).f('uBeat', pulse).f('uFront', front).f4v('uInk', inks)
          .v3('uEye', ...eye).v3('uAhead', ...ahead).v3('uRight', ...right).v3('uUp', ...up)
          .f('uZoom', zoom).f('uAspect', glc.width / glc.height).f('uPx', Math.max(1, glc.height / 900) * 1.45).tex('uSound', soundTex, 3).tex('uMap', map.read.tex, 4);
      }

      return {
        resize(w, h) {
          const small = h > 1300 ? 3 : 2, sw = Math.ceil(w / small), sh = Math.ceil(h / small); // it is all soft
          if (!main) { main = glc.target(w, h); glow = glc.target(sw, sh); } else { main.resize(w, h); glow.resize(sw, sh); }
          bloom.resize(w, h); haloed.resize(w, h);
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
          const vigour = clamp01(0.45 * ba.level + 0.35 * ba.lift + 0.20 * ba.busy) * (1 - 0.55 * tension.tight * (1 - lead)) * run + 0.42 * lead * run;
          const spread = 0.16 + 1.10 * smooth(clamp01((vigour - 0.16) / 0.66));
          reachOut += (spread - reachOut) * ease(dt, spread > reachOut ? 1.8 : 4.5);
          calm += (1 - smooth(clamp01((reachOut - 0.25) / 0.55)) - calm) * ease(dt, 1.0);
          const beat = 0.24 + 0.35 * level + 1.05 * hits.beat + 0.55 * spark;
          spark *= Math.exp(-dt / 0.10);   // the heart beats, and a ring leaves it
          heart += (beat - heart) * ease(dt, beat > heart ? 0.025 : 0.15);
          pulse += (hits.beat - pulse) * ease(dt, hits.beat > pulse ? 0.03 : 0.12);
          drift += dt * (0.02 + 0.03 * energy);
          // the turning belongs to the passage, not to any one sound
          spin = (spin + dt * Math.max(0, cam.turn.go((0.030 + 0.10 * energy + 0.06 * lift) * (1 - 0.6 * tight) * run + 0.22 * Math.max(0, -fall), 1.4, dt))) % (2 * Math.PI);

          for (const w of waves) { w.r += w.speed * dt; w.power *= Math.exp(-dt / 0.9); }
          while (waves.length && waves[0].r > 2.6) waves.shift();
          listen(dt, ba);
          for (let i = thrown.length - 1; i >= 0; i--) { // they slow down as they go, and sink in
            const t = thrown[i], was = t.r;
            t.age += dt * run;
            const v = clamp01(t.age / t.takes);
            t.r = t.age < 0 ? 0.03 : 0.03 + (t.reach - 0.03) * (1 - (1 - v) * (1 - v));
            t.now = (t.r - was) / Math.max(dt, 1e-3);
            if (t.age > t.takes * 1.7) thrown.splice(i, 1);
          }
          runData.fill(0); runMore.fill(1);
          thrown.forEach((t, i) => {
            runData.set([t.angle, t.r, t.age < 0 ? 0 : t.power, t.kind], i * 4);
            runMore.set([t.reach, t.now * t.builds, t.age, t.takes], i * 4);
          });
          pMap.use().f('uDt', dt * run).f('uHaze', haze).f('uReachOut', reachOut).f('uDrift', drift)
            .f4v('uRun', runData).f4v('uRun2', runMore).tex('uOld', map.read.tex, 0);
          glc.draw(pMap, map.write);
          map.swap();
          // the core gathers while the song is strong. Its orbits quicken, and a hit jolts them
          const wants = 0.34 + 0.50 * reachOut + 0.22 * bass;
          mass += (wants - mass) * ease(dt, wants > mass ? 2.2 : 5);
          orbit += dt * (0.10 + 0.75 * energy + 1.5 * pulse) * (0.15 + 0.85 * run);
          fat += (0.80 + 0.40 * ba.mid * run - fat) * ease(dt, 0.5);
          wind += (3.5 + 1.3 * clamp01(reachOut) - wind) * ease(dt, 7); // the arms wind up as it goes on
          record(dt);
          waveData.fill(0);
          for (let i = 0; i < WAVES; i++) waveData[i * 4 + 3] = 1;
          waves.forEach((w, i) => waveData.set([w.r, w.power, w.spray, w.speed], i * 4));
          seeIn(dt, ba);
          look(dt, ba);
        },
        render(target) {
          gl.activeTexture(gl.TEXTURE3);
          gl.bindTexture(gl.TEXTURE_2D, soundTex);
          gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, COLS, ROWS, gl.RED, gl.FLOAT, sound);
          set(pGlow).f('uHeart', heart).f('uFloor', floor * 0.6 * (1 - smooth(out)));
          glc.draw(pGlow, glow);
          pCopy.use().tex('uSrc', glow.tex, 0);
          glc.draw(pCopy, main);

          gl.enable(gl.BLEND);
          gl.blendFunc(gl.ONE, gl.ONE);
          gl.bindVertexArray(vao);
          set(pFar).bind();
          gl.drawArrays(gl.POINTS, 0, 7000);
          set(pStar).bind();
          gl.drawArrays(gl.POINTS, 0, DISC + CORE + RIBBON);
          set(pThrow).f4v('uRun', runData).f4v('uRun2', runMore).bind();
          if (thrown.length) gl.drawArraysInstanced(gl.TRIANGLES, 0, EACH * 6, thrown.length);
          gl.disable(gl.BLEND);

          bloom.render(main.tex, glc.width, glc.height, 0.70);
          haloed.render(main.tex, glc.width, glc.height, 0.30);
          pShow.use().tex('uSrc', main.tex, 0).tex('uBloom', bloom.tex, 1).tex('uHalo', haloed.tex, 2);
          glc.draw(pShow, target);
        },
        dispose() {
          for (const p of [pStar, pThrow, pMap, pGlow, pFar, pCopy, pShow]) p.dispose();
          if (main) { main.dispose(); glow.dispose(); }
          bloom.dispose(); haloed.dispose();
          map.dispose();
          gl.deleteTexture(soundTex);
          gl.deleteVertexArray(vao);
        },
      };
    },
  });
})();
