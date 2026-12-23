/* ORPHIC scene — FIRST LIGHT · every song a galaxy
 * The song makes a galaxy, and you are inside it. What you hear now is born in the heart
 * ahead of you as new stars, and a slow spiral carries them out past you and away.
 *
 *   ONE LAW: sound ignites the dark. Nothing here is lit until something sounds.
 *   EVERYTHING MOVES WITH THE SOUND, in its own place around you. BASS is a swell that
 *     rolls through the sea of stars below. A KICK flashes from the heart, then its shock
 *     heaves the stars outwards; a SNARE's throws spray off the surface. NOTES run along
 *     threads that tremble when plucked. THE VOICE is an aurora overhead.
 *   DRUMS BUILD THE ARMS: kicks fill one pair and snares the other, turn and turn about.
 *   A STAR KEEPS THE COLOUR of the chord it was born in, and cools as real ones do.
 *   A FULL PASSAGE lifts you until the swells reach the horizon.
 *   HOLDING BACK lets gravity win: the stars stream past you and fall into the heart. THE
 *     DROP bursts it open, and you ride the wave.
 *   LOOKING BACK: when it falls quiet, or after a big passage, you drift out far enough to
 *     see the whole galaxy the song has made.
 *
 * IT NEVER NEEDS TO HEAR A SONG END. People skip, seek, pause, and play mixes with no
 * gaps. If nothing is noticed, the next song just grows from the heart and pushes this one
 * outwards, and only the last few minutes are kept. If there is a gap and what follows is
 * clearly other music, the galaxy so far goes to join the sky behind. That is decided some
 * seconds late and backdated, since every star knows when it was born.
 *
 * Nothing is simulated: a star is only when, where and how it was born, and its place
 * follows from that and from the sound. World: the disc is z = 0, its rim at radius 1.
 */
(function () {
  'use strict';
  const M = window.ORPHIC;
  const DIM = 704, COUNT = DIM * DIM;          // stars, the oldest replaced first
  const WAVES = 6, SONGS = 16, TILE = 384;     // songs kept in the sky
  const KEEP = 240;                            // s of music the disc holds
  const COLS = 256, RATE = 60;                 // the last few seconds of sound: swell, melody, voice, kick
  const HILLS = [[0.030, 5.1, 2.3, 0.0], [0.024, -3.1, 6.7, 1.3], [0.010, 13.0, -9.0, 0.6]];
  const HAZE = 0, KICK = 1, SNARE = 2, NOTE = 3, VOICE = 4, NOVA = 5;

  const GLSL_SPACE = `
  const float RISE = 2.0, WIND = 4.4;          // s; radians from heart to rim
  uniform float uNow, uReach, uSpin, uWave[${WAVES * 4}], uKey, uFlash, uHead;
  uniform vec3 uEye, uAhead, uRight, uUp;
  uniform float uZoom, uAspect;
  uniform sampler2D uSound;
  // log time: the last few seconds have a third of the disc, and minutes share the rest
  float radius(float age) { return 0.035 + 0.965 * log(1.0 + age / RISE) / uReach; }
  float heard(float row, float late) { // the sound as it was that many seconds ago
    return textureLod(uSound, vec2((uHead - min(late * ${RATE.toFixed(1)}, ${(COLS - 6).toFixed(1)})) / ${COLS.toFixed(1)}, (row + 0.5) / 4.0), 0.0).r;
  }
  float shock(float r) { // the light of the waves passing here
    float s = 0.0;
    for (int i = 0; i < ${WAVES}; i++) {
      float d = (r - uWave[i * 4]) / (uWave[i * 4 + 2] > 0.5 ? 0.055 : 0.10);
      s += uWave[i * 4 + 1] * exp(-d * d * (d > 0.0 ? 6.0 : 1.0)); // sharp ahead, soft behind
    }
    return s;
  }
  vec2 heave(float r) { // what a wave does to the stars it has passed: x pushes out, y throws up
    vec2 o = vec2(0.0);
    for (int i = 0; i < ${WAVES}; i++) {
      float t = (uWave[i * 4] - r) / uWave[i * 4 + 3], power = uWave[i * 4 + 1]; // s since it passed
      if (t < 0.0 || power < 0.01) continue;
      float x = t / 0.24, y = t / 0.85;
      if (uWave[i * 4 + 2] > 0.5) o.y += power * 4.0 * y * max(1.0 - y, 0.0);   // up and back down
      else o.x += power * x * exp(1.0 - x);                                     // out, and settling back
    }
    return o;
  }
  float hill(vec2 q) { // the lie of the land, turning with the disc
    return ${HILLS.map(h => `${h[0].toFixed(3)} * sin(q.x * ${h[1].toFixed(2)} + q.y * ${h[2].toFixed(2)} + ${h[3].toFixed(2)})`).join(' + ')};
  }
  float swell(float r) { return (heard(0.0, r / 0.50) - 0.30) * 0.110 * smoothstep(0.03, 0.30, r); } // bass, rolling outwards
  vec3 ink(float h) { // chord colours: teal, blue, violet, rose, red, gold and back
    vec3 c = hsv(fract(0.50 + 0.61 * abs(fract(h) * 2.0 - 1.0)), 0.80, 1.0);
    return c * c;
  }
  vec4 seen(vec3 p) {
    vec3 v = p - uEye;
    return vec4(dot(v, uRight) * uZoom / uAspect, dot(v, uUp) * uZoom, 0.0, dot(v, uAhead));
  }
  `;

  const STAR_VERT = `#version 300 es
  precision highp float;
  ${M.GLSL_LIB}
  ${GLSL_SPACE}
  uniform sampler2D uStars;
  uniform float uStart, uEnd, uLeaving, uWas, uOldest, uPx, uHat, uHatStep, uDrift, uFlat, uShow, uFocus, uFall, uTime, uNote[12];
  out vec3 vCol;
  void main() {
    ivec2 at = ivec2(gl_VertexID % ${DIM}, gl_VertexID / ${DIM});
    vec4 s = texelFetch(uStars, at, 0);         // when, angle, chord, kind + power
    float age = uNow - s.x;
    gl_Position = vec4(2.0, 2.0, 0.0, 1.0); gl_PointSize = 1.0; vCol = vec3(0.0);
    bool gone = s.x < uStart;                   // of the song before, lifting off to join the sky
    if (gone && (uLeaving >= 1.0 || s.x < uWas) || s.x >= uEnd || age < 0.0) return;
    vec2 h = hash22(vec2(at) + 0.5), g = hash22(vec2(at) * 1.7 + 9.0);
    float kind = floor(s.w), power = fract(s.w), born = radius(age);
    bool voice = kind == ${VOICE.toFixed(1)}, note = kind == ${NOTE.toFixed(1)}, flat_ = uFlat > 0.5;

    // gravity: when the song holds back they fall in, some before others, turning as they go
    float in_ = clamp(uFall * 1.45 - 0.45 * h.x, 0.0, 1.0), r = born * mix(1.0, 0.05 + 0.07 * h.y, in_ * in_ * (3.0 - 2.0 * in_));
    r *= 1.0 + 0.32 * max(-uFall, 0.0);
    float th = s.y + WIND * born + in_ * (1.2 - born) * 2.4;

    // the silk: everything drifts through the same slow swirls, more the longer it has
    vec2 p = vec2(cos(th), sin(th)) * r, q = p * 2.6 + 7.0;
    vec2 swirl = vec2(fbm(q + vec2(uDrift, 0.0)), fbm(q + vec2(5.2, 1.3 - uDrift))) - 0.48;
    vec2 fine = vec2(vnoise(p * 17.0 + 3.0), vnoise(p * 17.0 + 31.0)) - 0.5;
    p += (swirl * (voice ? 0.10 : 0.34) + fine * 0.030) * smoothstep(0.05, 0.75, r) + (g - 0.5) * 0.012 * (0.3 + r);

    // plucked, a note's whole thread trembles
    float ring = 0.0;
    if (note) {
      int fifth = int(floor(mod(s.y - 0.26, 6.28318) / 6.28318 * 12.0 + 0.5)) % 12;
      ring = uNote[(fifth * 7) % 12];
      p += vec2(-p.y, p.x) / max(r, 0.05) * sin(r * 46.0 - uTime * 24.0 + float(fifth)) * 0.016 * ring * (1.0 - uFlat);
    }
    float wave = 0.0, z = 0.0;
    if (!flat_) {
      vec2 lie = p;
      if (!voice) { float c = cos(uSpin), sn = sin(uSpin); p = mat2(c, sn, -sn, c) * p; } // the aurora stays above you
      r = length(p);
      vec2 throwing = heave(r);
      p *= 1.0 + 0.16 * throwing.x * exp(-r * 0.8);
      wave = shock(r);
      float thick = 0.006 + 0.010 * exp(-r * r * 60.0) + 0.018 * r;
      z = (h.x + h.y - 1.0) * thick * (kind == ${HAZE.toFixed(1)} ? 3.4 : 1.2);
      z += (hill(lie) + swell(r)) * smoothstep(0.02, 0.25, r);
      z += 0.034 * throwing.x * (0.3 + h.x) * smoothstep(0.05, 0.30, r);
      if (g.x > 0.62) z += throwing.y * 0.19 * h.y * h.y;                                 // spray
      if (note) z += sin(r * 38.0 - uTime * 21.0) * 0.012 * ring;
      if (voice) { // it leaves the heart, arches over you, and hangs in folds
        float late = r / 1.10, tune = heard(1.0, late), arch = sin(3.14159 * clamp(r / 1.05, 0.0, 1.0));
        z = arch * (0.12 + 0.36 * tune) * (1.0 - in_) + 0.17 * h.x * h.x * arch + 0.018 * sin(r * 19.0 - uTime * 1.7 + h.x * 2.0);
      }
    }

    if (gone) { float up = uLeaving * uLeaving; p *= 1.0 + 1.3 * up; z += up * (0.35 + 1.1 * h.y); }

    // born blue white, cooling through violet and rose to gold and ember
    float old = clamp((born - 0.04) / 0.96, 0.0, 1.0);
    vec3 temp = mix(vec3(0.70, 0.88, 1.0), vec3(0.16, 0.42, 1.0), smoothstep(0.03, 0.22, old));
    temp = mix(temp, vec3(0.62, 0.20, 1.0), smoothstep(0.20, 0.42, old));
    temp = mix(temp, vec3(1.0, 0.24, 0.40), smoothstep(0.40, 0.66, old));
    temp = mix(temp, vec3(1.0, 0.56, 0.16), smoothstep(0.62, 0.90, old));
    vec3 col = mix(temp, ink(s.z), 0.34);
    float lit = 0.16 + 0.70 * power;
    if (kind == ${KICK.toFixed(1)}) { col = mix(col, vec3(1.0, 0.62, 0.26), 0.35); lit *= 1.15; }
    if (kind == ${SNARE.toFixed(1)}) { col = mix(col, vec3(0.70, 0.88, 1.0), 0.40); lit *= 1.15; }
    if (voice && !flat_) { // lit by whoever is singing now, brightest along its lower edge
      col = mix(mix(ink(uKey + 0.18), ink(uKey + 0.42), h.x), vec3(1.0, 0.88, 0.80), 0.30);
      lit = max(lit, 0.34) * (0.22 + 2.6 * heard(2.0, r / 1.10)) * (1.3 - h.x);
    }
    if (note) lit *= 1.0 + 2.6 * ring;
    if (kind == ${NOVA.toFixed(1)}) { col = mix(col, vec3(1.0), 0.45); lit *= mix(0.30, 1.35, smoothstep(0.05, 0.35, r)); }
    if (kind == ${HAZE.toFixed(1)}) lit *= 0.62;
    lit *= 0.13 + 0.87 / (1.0 + age / 22.0) + 1.5 * exp(-age * 1.5);
    lit *= mix(0.16, 1.0, smoothstep(0.03, 0.16, r)); // so many so close together
    lit *= smoothstep(uOldest, uOldest * 0.86, age);
    lit *= 0.80 + uFlash * 1.9 * exp(-r * 0.9);
    if (gone) lit *= (1.0 - uLeaving) * (1.0 - uLeaving) * 1.3;
    float glint = step(fract(g.x * 37.0 + uHatStep * 0.618), 0.014) * uHat;
    lit = lit * (1.0 + 4.4 * wave) + glint * 2.6 * (1.0 - 0.6 * old);
    col = mix(col, vec3(1.0, 0.97, 0.94), clamp(0.28 * wave + 0.6 * glint, 0.0, 0.75));

    if (uFlat > 0.5) { // for the sky: the finished song from straight above
      gl_Position = vec4(p / 1.18, 0.0, 1.0);
      vCol = col * lit * 0.16;
      return;
    }
    vec4 v = seen(vec3(p, z));
    if (v.w < 0.012) return;
    float big = step(0.990, g.y);               // a few giants
    float size = uPx * (0.62 + 0.7 * h.y * h.y + 1.7 * big + 0.6 * min(wave, 1.5)) * clamp(0.66 / v.w, 0.85, 9.0);
    float blur = uPx * 16.0 * smoothstep(0.17, 0.015, v.w) * uFocus, wide = min(size + blur, 42.0 * uPx);
    gl_Position = v;
    gl_PointSize = max(wide, 1.0);
    float spread = size / max(wide, 1.0);
    vCol = col * lit * uShow * pow(spread, 1.6) * (1.0 + 1.5 * big) * smoothstep(0.012, 0.07, v.w);
  }`;
  const STAR_FRAG = `#version 300 es
  precision highp float;
  in vec3 vCol; out vec4 fragColor;
  void main() {
    vec2 d = gl_PointCoord - 0.5;
    float r2 = dot(d, d) * 4.0;
    fragColor = vec4(vCol * exp(-r2 * 3.2) * (1.0 - smoothstep(0.7, 1.0, r2)), 1.0);
  }`;

  // the gas between the stars, the far sky, and the heart: all soft, so drawn small
  const GAS_FRAG = M.FRAG_HEADER + M.GLSL_LIB + GLSL_SPACE + `
  uniform float uDrift, uHeart, uLevel, uGrown, uSkyKey, uFloor, uFall, uThin;
  void main() {
    vec2 s = (vUV * 2.0 - 1.0) * vec2(uAspect, 1.0) / uZoom;
    vec3 ray = normalize(uAhead + uRight * s.x + uUp * s.y);
    float far = fbm(ray.xy * 3.0 + ray.z * 2.0 + 4.0);
    vec3 col = mix(vec3(0.04, 0.08, 0.30), ink(uSkyKey + 0.45), 0.4) * (0.016 + 0.20 * smoothstep(0.40, 0.85, far));
    float t = (uFloor - uEye.z) / ray.z;
    if (t > 0.0) {
      vec2 p = (uEye + ray * t).xy / mix(1.0, 0.16, max(uFall, 0.0));
      float close = smoothstep(0.02, 0.22, t) * smoothstep(0.0, 0.05, abs(ray.z));
      float r = length(p), c = cos(-uSpin), sn = sin(-uSpin);
      vec2 q = mat2(c, sn, -sn, c) * p;
      float th = atan(q.y, q.x) - WIND * r;     // unwound, so the clouds lie along the arms
      vec2 along = vec2(cos(th), sin(th)) * (0.7 + 1.1 * r);
      float n = fbm(along * 2.1 + 3.0), m = fbm(q * 4.6 + n * 1.8 + uDrift);
      float cloud = smoothstep(0.34, 0.86, n * 0.62 + m * 0.62);
      float reach = smoothstep(1.30, 0.15, r) * min(1.0, uGrown * 2.5) * close * uThin * (0.45 + 1.5 * heard(0.0, r / 0.50));
      float o = r + 0.35 * (m - 0.5);
      vec3 tint = mix(vec3(0.10, 0.28, 0.95), vec3(0.62, 0.12, 0.80), smoothstep(0.08, 0.50, o));
      tint = mix(mix(tint, vec3(0.95, 0.30, 0.14), smoothstep(0.45, 0.95, o)), ink(uSkyKey), 0.35);
      float wave = shock(r);
      float lane = smoothstep(0.30, 0.62, fbm(along * 3.7 + 11.0 + q * 1.3)); // dust, in dark lanes
      col += tint * cloud * mix(0.25, 1.0, lane) * reach * (0.15 + 0.20 * uLevel + 0.70 * uFlash * exp(-r * 1.6) + 1.30 * wave * exp(-r * 0.7));
      col += tint * reach * reach * exp(-r * 2.2) * (0.13 + 0.40 * uFlash);
      col += mix(tint, vec3(1.0, 0.9, 0.8), 0.5) * wave * wave * 0.040 * smoothstep(1.3, 0.6, r) * close; // the front itself
    }
    // the heart
    vec4 h = seen(vec3(0.0));
    vec2 d = (vUV * 2.0 - 1.0 - h.xy / h.w) * vec2(uAspect, 1.0) * h.w / uZoom;
    float r = length(d);
    vec3 warm = mix(ink(uKey), vec3(1.0, 0.90, 0.80), 0.62);
    col += warm * (exp(-r * r * 3200.0) * 2.2 + exp(-r * 24.0) * 0.80 + exp(-r * 6.0) * 0.16) * uHeart;
    fragColor = vec4(col, 1.0);
  }`;

  // songs already played: each a small tilted disc in the sky
  const PAST_VERT = `#version 300 es
  precision highp float;
  ${M.GLSL_LIB}
  ${GLSL_SPACE}
  uniform vec4 uPlace[${SONGS}];                // where, and how big
  uniform vec4 uTilt[${SONGS}];                 // two angles, brightness, tile
  out vec2 vTile; out vec2 vAt; out float vShow;
  void main() {
    int c = gl_VertexID;
    vec2 q = vec2(c == 1 || c == 2 || c == 4, c == 2 || c == 4 || c == 5) * 2.0 - 1.0;
    vec4 at = uPlace[gl_InstanceID], how = uTilt[gl_InstanceID];
    float a = how.x, b = how.y;
    vec3 u = vec3(cos(a), sin(a), 0.0), v = vec3(-sin(a) * cos(b), cos(a) * cos(b), sin(b));
    gl_Position = how.z < 0.001 ? vec4(2.0, 2.0, 0.0, 1.0) : seen(at.xyz + (u * q.x + v * q.y) * at.w * 1.18);
    vTile = (vec2(mod(how.w, 4.0), floor(how.w / 4.0)) + q * 0.5 + 0.5) / 4.0;
    vAt = q; vShow = how.z;
  }`;
  const PAST_FRAG = `#version 300 es
  precision highp float;
  in vec2 vTile; in vec2 vAt; in float vShow; out vec4 fragColor;
  uniform sampler2D uAtlas;
  void main() { fragColor = vec4(texture(uAtlas, vTile).rgb * vShow * smoothstep(1.0, 0.8, length(vAt)), 1.0); }`;

  const FAR_VERT = `#version 300 es
  precision highp float;
  ${M.GLSL_LIB}
  ${GLSL_SPACE}
  uniform float uPx;
  out vec3 vCol;
  void main() { // the ordinary stars, far behind everything
    vec2 h = hash22(vec2(float(gl_VertexID), 5.1)), g = hash22(vec2(float(gl_VertexID), 77.7));
    float z = h.x * 2.0 - 1.0, a = h.y * 6.28318, r = sqrt(1.0 - z * z);
    vec4 v = seen(uEye + vec3(cos(a) * r, sin(a) * r, z) * 40.0);
    gl_Position = v.w > 0.0 ? v : vec4(2.0, 2.0, 0.0, 1.0);
    gl_PointSize = max(1.0, uPx * (0.8 + g.x));
    vCol = mix(vec3(0.75, 0.85, 1.0), vec3(1.0, 0.85, 0.7), g.y) * (0.16 + 1.10 * g.x * g.x * g.x * g.x);
  }`;
  const COPY_FRAG = M.FRAG_HEADER + `
  uniform sampler2D uSrc;
  void main() { fragColor = texture(uSrc, vUV); }`;
  const SHOW_FRAG = M.FRAG_HEADER + M.GLSL_LIB + `
  uniform sampler2D uSrc, uBloom;
  void main() {
    vec3 col = texture(uSrc, vUV).rgb + texture(uBloom, vUV).rgb * 0.80;
    float d = length(vUV - 0.5);
    fragColor = vec4(aces(col * (1.0 - d * d * 0.5)), 1.0);
  }`;

  const ease = (dt, t) => 1 - Math.exp(-dt / t), mix = (a, b, x) => a + (b - a) * x;
  const clamp01 = x => Math.min(1, Math.max(0, x)), smooth = x => x * x * (3 - 2 * x);
  const bell = () => (Math.random() + Math.random() + Math.random() - 1.5) / 0.75; // about -1..1

  // The songs of this sitting. They outlive the scene, so going to look at another
  // pattern and back does not empty the sky.
  const skies = new WeakMap();
  function skyOf(glc) {
    if (!skies.has(glc)) {
      const atlas = glc.target(TILE * 4, TILE * 4);
      atlas.clear();
      skies.set(glc, { atlas, songs: [], next: 0 });
    }
    return skies.get(glc);
  }

  M.registerScene({
    name: 'first light · every song a galaxy',
    modes: ['music', 'ambient'],
    create(glc) {
      const gl = glc.gl;
      const pStar = glc.program(STAR_FRAG, STAR_VERT), pGas = glc.program(GAS_FRAG), pCopy = glc.program(COPY_FRAG);
      const pPast = glc.program(PAST_FRAG, PAST_VERT), pFar = glc.program(STAR_FRAG, FAR_VERT), pShow = glc.program(SHOW_FRAG);
      const bloom = M.makeBloom(glc, { div: 4, passes: 3 });
      const vao = gl.createVertexArray(), sky = skyOf(glc);
      let main = null, gas = null;

      const stars = new Float32Array(COUNT * 4).fill(-1), starTex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, starTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, DIM, DIM, 0, gl.RGBA, gl.FLOAT, stars);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST],
        [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      let head = 0, fresh = 0;                    // the next star, and how many are not uploaded yet
      const sound = new Float32Array(COLS * 4), soundTex = gl.createTexture();
      const lin = gl.getExtension('OES_texture_float_linear') ? gl.LINEAR : gl.NEAREST;
      gl.bindTexture(gl.TEXTURE_2D, soundTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, COLS, 4, 0, gl.RED, gl.FLOAT, sound);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, lin], [gl.TEXTURE_MAG_FILTER, lin],
        [gl.TEXTURE_WRAP_S, gl.REPEAT], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      let col = 0, due = 0, bass = 0;

      const hits = M.makeHits({ snare: 0.20, kick: 0.22 }), tension = M.makeTension();
      const waves = [], waveData = new Float32Array(WAVES * 4), owed = new Float32Array(14);
      let now = 0, start = 0, still = 0, was = 0, leaving = 1;         // the song's own clock: it stops in silence
      let reach = Math.log(1 + 14 / 2), spin = 0, drift = 0, key = 0.6, skyKey = 0.6, tune = 0.5, sung = 0;
      let kicks = 0, snares = 0, heart = 0.3, level = 0, hat = 0, hatStep = 0, grown = 0, age = 0;
      let flash = 0, flashTo = 0, lift = 0.3, tight = 0, rest = 1;

      function born(angle, kind, power, early) {
        const i = head * 4;
        stars[i] = now - Math.min(early, now - start);
        stars[i + 1] = angle;
        stars[i + 2] = key + (Math.random() - 0.5) * 0.05;
        stars[i + 3] = kind + Math.min(0.99, Math.max(0.02, power));
        head = (head + 1) % COUNT; fresh++;
      }
      /** how thickly to sow: a long song has to share the same number of stars */
      const sow = n => 3.6 * n / (1 + Math.min(age, KEEP) / 60);
      /** a steady stream of `rate` stars a second, whatever the frame rate */
      function stream(slot, rate, dt, each) {
        owed[slot] += sow(rate) * dt;
        for (; owed[slot] >= 1; owed[slot]--) each();
      }
      function launch(power, spray, speed) {
        if (waves.length === WAVES) waves.shift();
        waves.push({ r: 0.05, power, spray, speed });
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
        tune += ((at / sum - lo) / (hi - lo) - tune) * ease(dt, 0.09);
      }

      const trail = () => { const x = Math.random(); return x < 0.35 ? x * 0.12 : Math.pow(Math.random(), 1.6) * 1.1; };

      function sowStars(dt, ba) {
        const on = 1 - ba.quiet, beat = hits.now, QUARTER = Math.PI / 2, OVER = -QUARTER - 0.30 - 4.4 * 0.45;
        // drums: kicks take arms 0 and 2 in turn, snares 1 and 3
        if (ba.lowTransient >= 0.4) {
          const arm = (kicks++ % 2) * 2 * QUARTER, p = ba.lowTransient;
          for (let i = sow(520 * p); i > 0; i--) born(arm + bell() * 0.17, KICK, 0.30 + 0.6 * Math.random() * p, trail());
          launch(0.62 * Math.max(beat.hit, 0.35), 0, 1.05);
        } else if (beat.nudge) {
          const arm = (kicks % 2) * 2 * QUARTER;
          for (let i = sow(130); i > 0; i--) born(arm + bell() * 0.22, KICK, 0.25, Math.random() * 0.04);
          launch(0.16, 0, 1.0);
        }
        if (ba.snareTransient) {
          const arm = QUARTER + (snares++ % 2) * 2 * QUARTER, p = ba.snareTransient;
          for (let i = sow(480 * p); i > 0; i--) born(arm + bell() * 0.14, SNARE, 0.30 + 0.6 * Math.random() * p, trail());
          launch(0.95 * p, 1, 1.35);
        }
        // notes: a thread each, a fifth apart so that a chord's threads lie together
        for (let k = 0; k < 12; k++) {
          const angle = ((k * 7) % 12) / 12 * 2 * Math.PI + 0.26;
          const held = Math.pow(Math.max(0, (ba.chroma[k] - 0.45) / 0.55), 2) * clamp01(ba.tone * 1.8) * ba.level * on;
          stream(k, 270 * held, dt, () => born(angle + bell() * 0.030, NOTE, 0.25 + 0.5 * held, Math.random() * dt));
          if (ba.noteOnset[k] > 0.15 && on > 0.5)
            for (let i = sow(46 * ba.noteOnset[k]); i > 0; i--) born(angle + bell() * 0.055, NOTE, 0.75, Math.random() * 0.03);
        }
        // whoever sings: two bright threads, opposite each other, wavering with the tune
        const voice = clamp01(((ba.env[3] + ba.env[4] + ba.env[5]) / 3 - 0.30) / 0.45) * clamp01(ba.level * 1.6) * on;
        sung += (voice - sung) * ease(dt, 0.06);
        stream(12, 760 * sung, dt, () => born(OVER + (Math.random() < 0.7 ? 0 : 2.5) + (tune - 0.5) * 0.35 + bell() * 0.16, VOICE, 0.3 + 0.6 * sung, Math.random() * dt));
        // and a haze from the bass and everything else
        stream(13, 1500 * (0.4 * ba.low + 0.4 * ba.mid + 0.2 * ba.high) * (0.35 + 0.65 * ba.level) * on, dt, () => born(Math.random() * 2 * Math.PI, HAZE, 0.3 + 0.4 * Math.random(), Math.random() * dt));
        if (tension.drop) { // a supernova. Its ring stays in the galaxy for good
          for (let i = 11000 * tension.drop; i > 0; i--) born(Math.random() * 2 * Math.PI, NOVA, 0.4 + 0.55 * Math.random(), Math.random() * 0.22);
          launch(2.4 * tension.drop, 0, 0.80);
          launch(1.6 * tension.drop, 1, 0.72);
          heart = 2.6;
        }
      }

      /** Is this other music? Notes and balance of the last quarter minute, against what
       *  has followed a gap. Never sure, so the longer the gap the less it takes. */
      const PRINT = 20, before = new Float32Array(PRINT), after = new Float32Array(PRINT);
      let judged = 0, gapAt = -1, gapWas = 0, skips = M.songSkips || 0, hinted = false;
      function likeness() {
        let ma = 0, mb = 0, ab = 0, aa = 0, bb = 0, off = 0;
        for (let i = 0; i < 12; i++) { ma += before[i] / 12; mb += after[i] / 12; }
        for (let i = 0; i < 12; i++) { const x = before[i] - ma, y = after[i] - mb; ab += x * y; aa += x * x; bb += y * y; }
        for (let i = 12; i < PRINT; i++) off += Math.abs(before[i] - after[i]) / 8;
        return 1 - ab / Math.sqrt(aa * bb + 1e-9) + 8 * off;   // 0 the same .. 2 and more
      }
      function listenForNewSong(dt, ba, quietFor) {
        if ((M.songSkips || 0) !== skips) { skips = M.songSkips || 0; hinted = true; }
        const into = gapAt >= 0 ? after : before, k = gapAt >= 0 ? dt / (judged + dt) : ease(dt, 14);
        if (still > 0) return;
        if (quietFor > 0.12 && gapAt < 0) { gapAt = now; gapWas = quietFor; judged = 0; after.fill(0); return; }
        for (let i = 0; i < 12; i++) into[i] += (ba.chroma[i] - into[i]) * k;
        for (let i = 0; i < 8; i++) into[12 + i] += (ba.energy[i] - into[12 + i]) * k;
        if (gapAt < 0) return;
        judged += dt; gapWas = Math.max(gapWas, quietFor);
        if (judged < 5) return;
        const limit = hinted ? 0.5 : gapWas > 5 ? 0.75 : gapWas > 1.8 ? 1.1 : 1.85;
        if (likeness() > limit) file(gapAt);
        before.set(after); gapAt = -1; hinted = false;
      }

      /** Another song began at that moment: what came before goes to join the others. */
      function file(since) {
        const length = since - start;
        const end = since;
        if (length < 20) { start = since; age = now - start; return; } // a song skipped at once leaves nothing behind
        const slot = sky.next++ % SONGS;
        gl.bindFramebuffer(gl.FRAMEBUFFER, sky.atlas.fbo);
        gl.viewport((slot % 4) * TILE, Math.floor(slot / 4) * TILE, TILE, TILE);
        gl.enable(gl.SCISSOR_TEST);
        gl.scissor((slot % 4) * TILE, Math.floor(slot / 4) * TILE, TILE, TILE);
        gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
        gl.bindVertexArray(vao);
        setStars(1, end, Math.log(1 + Math.min(KEEP, Math.max(14, length)) / 2)).bind();
        gl.drawArrays(gl.POINTS, 0, COUNT);
        gl.disable(gl.BLEND); gl.disable(gl.SCISSOR_TEST);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        // they hang above the disc, spread along the sky so that neighbours are never close
        const n = sky.next, song = {
          slot, went: 0, tilt: [n * 2.4, 0.5 + (n * 0.37) % 0.8],
          x: ((n * 0.618 + 0.2) % 1) * 1.84 - 0.92, y: 0.64 + 0.29 * ((n * 0.382) % 1), size: 0.55 + 0.35 * ((n * 0.71) % 1),
        };
        sky.songs = sky.songs.filter(x => x.slot !== slot).concat(song);
        was = start; leaving = 0;
        start = since; age = now - start; grown = 0; kicks = snares = 0;
        seen_ = 0;
      }

      function setSpace(prog) {
        return prog.use().f('uNow', now).f('uReach', reach).f('uSpin', spin % (2 * Math.PI)).f('uKey', key).f('uFlash', flash).fv('uWave', waveData).f('uHead', col + due + 0.5)
          .v3('uEye', ...eye).v3('uAhead', ...ahead).v3('uRight', ...right).v3('uUp', ...up)
          .f('uZoom', zoom).f('uAspect', glc.width / glc.height).tex('uSound', soundTex, 3);
      }
      function setStars(flat, end = 1e9, span = reach) {
        const full = stars[(head * 4 + 4) % (COUNT * 4)];       // the oldest still kept
        return setSpace(pStar).f('uReach', span).f('uNow', Math.min(now, end)).f('uStart', start).f('uEnd', end).f('uLeaving', flat ? 1 : leaving).f('uWas', was).f('uOldest', Math.min(KEEP * 1.25, full > start ? now - full : 1e6)).f('uPx', Math.max(1, glc.height / 900) * 1.45)
          .f('uHat', hat).f('uHatStep', hatStep).f('uDrift', drift).f('uFlat', flat).f('uShow', mix(2.1, 1.35, smooth(out))).f('uFocus', 1 - out).f('uFall', flat ? 0 : fall).f('uTime', clock).fv('uNote', hits.note).tex('uStars', starTex, 0);
      }
      function packWaves() {
        waveData.fill(0);
        for (let i = 0; i < WAVES; i++) waveData[i * 4 + 3] = 1;
        waves.forEach((w, i) => waveData.set([w.r, w.power, w.spray, w.speed], i * 4));
      }

      let eye = [0, -1, 1], ahead = [0, 1, 0], right = [1, 0, 0], up = [0, 0, 1];
      /** x follows its target as a heavy thing would: it gathers speed, and arrives without a stop */
      const heavy = (x, v = 0) => ({ x, v, go(to, t, dt) { const w = 2 / t; this.v += ((to - this.x) * w * w - 2 * w * this.v) * dt; return (this.x += this.v * dt); } });
      const cam = { r: heavy(0.17), h: heavy(0.075), out: heavy(0), ground: heavy(0), turn: heavy(0.05), aside: heavy(0.28), bank: heavy(0), zoom: heavy(1.35) };
      let out = 0, zoom = 1.35, clock = 0, floor = 0, fall = 0, fallV = 0, seen_ = 0, glimpse = 0, full = 0;
      const hillAt = (x, y) => HILLS.reduce((z, h) => z + h[0] * Math.sin(x * h[1] + y * h[2] + h[3]), 0);

      function look(dt, ba) {
        // looking back: when it falls quiet, and after a big passage, or failing that in some
        // calmer moment: not every song has one, and many are never heard to the end
        seen_ += dt; full = Math.max(full * Math.exp(-dt / 9), lift);
        if (glimpse > 0) glimpse -= dt;
        else if (age > 50 && tight < 0.4 && (seen_ > 70 && full > 0.72 && ba.lift < 0.45 || seen_ > 105 && ba.lift < 0.60 || seen_ > 150)) { glimpse = 9; seen_ = 0; }
        const back = still > 1.3 && age > 8 || glimpse > 0;
        out = clamp01(cam.out.go(back ? 1 : 0, back ? 3.6 : 3.0, dt));

        // gravity, and the burst that ends it
        const pull = smooth(clamp01((tight - 0.30) / 0.45)) * (1 - clamp01((still - 1.3) / 1.0));
        if (tension.drop) fallV = -9 * tension.drop;
        const w = pull > fall ? 1.5 : 4.2;
        fallV += ((pull - fall) * w * w - 2 * 0.55 * w * fallV) * dt;
        fall = Math.max(-0.6, Math.min(1, fall + fallV * dt));

        // inside, low among the stars; higher and further out as the passage fills
        const high = smooth(clamp01((lift - 0.50) / 0.42)) * (1 - tight);
        const r = cam.r.go(mix(0.17, mix(0.46, 0.66, high), smooth(grown)) - 0.10 * Math.min(0, fall) + 0.05 * tight, 2.6, dt);
        const h = cam.h.go(mix(0.060, 0.235, high) + 0.10 * Math.max(0, -fall), 2.8, dt);
        const c = Math.cos(-spin), sn = Math.sin(-spin), low = sound[(col - Math.round(Math.min(4, r / 0.5) * RATE) + COLS * 4) % COLS];
        floor = hillAt(sn * r, -c * r) + (low - 0.30) * 0.11;    // the swell under you, right now
        const ground = cam.ground.go(floor * 0.85, 0.55, dt);
        const aside = cam.aside.go(mix(0.30, 0.16, high) + 0.10 * Math.sin(clock * 0.11), 3, dt);
        const bank = cam.bank.go(0.05 * Math.sin(clock * 0.17) + 0.5 * (cam.turn.x - 0.10), 1.6, dt);
        zoom = cam.zoom.go(mix(1.30, 1.18, high), 3, dt); zoom = mix(zoom, 1.75, smooth(out));

        const k = smooth(out), far = 1.86, tip = 1.16;
        const near = [0, -r, h + ground], away = [0.25 * Math.sin(clock * 0.05), -Math.cos(tip) * far, Math.sin(tip) * far];
        eye = near.map((x, i) => mix(x, away[i], k));
        const at = [mix(-aside, 0, k), 0, mix(mix(0.075, 0.02, high) + ground * 0.4, 0, k)], v = eye.map((e, i) => at[i] - e), len = Math.hypot(...v);
        ahead = v.map(x => x / len);
        const f = Math.hypot(ahead[0], ahead[1]) || 1e-4;
        const r0 = [ahead[1] / f, -ahead[0] / f, 0], u0 = [r0[1] * ahead[2], -r0[0] * ahead[2], r0[0] * ahead[1] - r0[1] * ahead[0]];
        const cb = Math.cos(bank * (1 - k)), sb = Math.sin(bank * (1 - k));
        right = r0.map((x, i) => x * cb + u0[i] * sb); up = u0.map((x, i) => x * cb - r0[i] * sb);
      }

      /** the sound of the last seconds, written at a fixed rate whatever the refresh rate */
      function record(dt) {
        due += dt * RATE;
        const v = [bass, tune, sung, hits.kick];
        for (let n = Math.min(COLS, Math.floor(due)); n > 0; n--) { col = (col + 1) % COLS; for (let r = 0; r < 4; r++) sound[r * COLS + col] = v[r]; }
        due -= Math.floor(due);
        for (let r = 0; r < 4; r++) sound[r * COLS + (col + 1) % COLS] = v[r];
      }

      return {
        resize(w, h) {
          const sw = Math.ceil(w / 3), sh = Math.ceil(h / 3);
          if (!main) { main = glc.target(w, h); gas = glc.target(sw, sh); } else { main.resize(w, h); gas.resize(sw, sh); }
          bloom.resize(w, h);
        },
        update(dt, audio) {
          dt = Math.min(dt, 0.05);
          const ba = audio.bands;
          hits.update(dt, ba);
          tension.update(dt, ba, hits.now.hit);
          const quietFor = still;
          // real silence, heard at once: a skipped track leaves only a fraction of a second
          const pcm = audio.engine.timeData;
          let loud = 0;
          if (pcm) for (let i = pcm.length - 1024; i < pcm.length; i += 4) loud = Math.max(loud, Math.abs(pcm[i]));
          still = loud < 0.0025 ? still + dt : 0;
          clock += dt;
          listenForNewSong(dt, ba, Math.max(quietFor, still));
          const run = 1 - ba.quiet;                             // time stands still in silence
          now += dt * run; age = now - start;
          reach += (Math.log(1 + Math.min(KEEP, Math.max(14, age)) / 2) - reach) * ease(dt, 1.0);
          grown += (clamp01(age / 16) - grown) * ease(dt, 1.5);

          key = M.chromaHue(ba.chroma, key, dt * ba.tone * 1.6);
          let step = key - skyKey;
          if (step > 0.5) step -= 1; else if (step < -0.5) step += 1;
          skyKey += step * ease(dt, 5);
          melody(dt, ba);
          const h = Math.max(hits.band[6], hits.band[7]);
          if (h > hat + 0.12) hatStep = (hatStep + 1) % 1000;
          hat = h;
          level += (ba.level * run - level) * ease(dt, 0.12);
          tight += (tension.tight - tight) * ease(dt, tension.tight > tight ? 0.6 : 0.3);
          lift += (ba.lift - lift) * ease(dt, 1.5);
          rest += (ba.quiet - rest) * ease(dt, 1.5);
          bass += (ba.low * run - bass) * ease(dt, ba.low > bass ? 0.09 : 0.22);
          const glow = 0.20 + 0.55 * level + 0.9 * hits.beat + 0.3 * sung;
          heart += (glow - heart) * ease(dt, glow > heart ? 0.03 : 0.16);
          flashTo = Math.max(flashTo * Math.exp(-dt / 0.17), 1.15 * hits.now.hit, 0.35 * hits.now.nudge, tension.drop * 1.6,
            0.55 * smooth(out)); // looking back, all of it glows // when it ends, all of it glows
          flash += (flashTo - flash) * ease(dt, 0.030);
          drift += dt * (0.02 + 0.03 * level);
          // time itself: it hurries with the music, and all but stops when the song holds its breath
          spin = (spin + dt * Math.max(0, cam.turn.go((0.035 + 0.15 * level + 0.06 * lift) * (1 - 0.85 * tight) * (1 - 0.8 * rest) + 0.22 * Math.max(0, -fall), 0.9, dt) + 0.07 * flash * (1 - tight))) % (2 * Math.PI);

          for (const w of waves) { w.r += w.speed * dt; w.power *= Math.exp(-dt / 1.1); }
          while (waves.length && waves[0].r > 1.7) waves.shift();
          sowStars(dt, ba);
          record(dt);
          packWaves();
          leaving = Math.min(1, leaving + dt / 5);
          for (const s of sky.songs) s.went = Math.min(1, s.went + dt / 7);
          look(dt, ba);
        },
        render(target) {
          gl.activeTexture(gl.TEXTURE3);
          gl.bindTexture(gl.TEXTURE_2D, soundTex);
          gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, COLS, 4, gl.RED, gl.FLOAT, sound);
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
          setSpace(pGas).f('uDrift', drift).f('uHeart', heart).f('uLevel', level).f('uGrown', grown).f('uSkyKey', skyKey).f('uFloor', floor * 0.6 * (1 - smooth(out))).f('uFall', fall).f('uThin', mix(0.40, 1, smooth(out)));
          glc.draw(pGas, gas);
          pCopy.use().tex('uSrc', gas.tex, 0);
          glc.draw(pCopy, main);

          gl.enable(gl.BLEND);
          gl.blendFunc(gl.ONE, gl.ONE);
          gl.bindVertexArray(vao);
          setSpace(pFar).f('uPx', Math.max(1, glc.height / 900)).bind();
          gl.drawArrays(gl.POINTS, 0, 5200);
          if (sky.songs.length) {
            const place = new Float32Array(SONGS * 4), tilt = new Float32Array(SONGS * 4);
            sky.songs.forEach((s, i) => {
              const k = smooth(clamp01((s.went - 0.35) / 0.65));
              const f = 9, x = s.x * f * glc.width / glc.height / zoom, y = (s.y - 0.10 * (1 - out)) * f / zoom; // where it hangs, as seen from here
              const at = eye.map((e, a) => e + ahead[a] * f + right[a] * x + up[a] * y);
              place.set([...at, s.size * mix(1.8, 1, k)], i * 4);
              tilt.set([s.tilt[0] - 0.8 * (1 - k), s.tilt[1], 3.8 * k, s.slot], i * 4);
            });
            setSpace(pPast).f4v('uPlace', place).f4v('uTilt', tilt).tex('uAtlas', sky.atlas.tex, 0).bind();
            gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, sky.songs.length);
          }
          setStars(0).bind();
          gl.drawArrays(gl.POINTS, 0, COUNT);
          gl.disable(gl.BLEND);

          bloom.render(main.tex, glc.width, glc.height, 0.60);
          pShow.use().tex('uSrc', main.tex, 0).tex('uBloom', bloom.tex, 1);
          glc.draw(pShow, target);
        },
        dispose() {
          for (const p of [pStar, pGas, pCopy, pPast, pFar, pShow]) p.dispose();
          if (main) { main.dispose(); gas.dispose(); }
          bloom.dispose();
          gl.deleteTexture(starTex);
          gl.deleteTexture(soundTex);
          gl.deleteVertexArray(vao);
        },
      };
    },
  });
})();
