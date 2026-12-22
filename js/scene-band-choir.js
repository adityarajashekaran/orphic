/* ORPHIC scene — BAND CHOIR · spectrum voices
 * Eight dimensional orbs, one per octave-ish band of the spectrum, bass left
 * and large, treble right and small. The big one is the BEAT: snares
 * punch it hardest (spring overshoot + shockwave ring), kicks less, unless the
 * song has no snares, and soft in-between kicks only nudge it. Every other orb listens only to its slice: a sustained low
 * hum swells it warm and steady, hi-hats fizz the treble rims with sparkle
 * glints, vocals light the mids. No beat clock anywhere — every
 * motion is that band firing. Per-band adaptive whitening (each band judged
 * against its own recent peak) keeps quiet treble as alive as loud bass, and
 * a hum-vs-hit discriminator (envelope rise rate × band tonality) routes
 * transients to punch and drones to glow. Orbs sit on soft physics: when one
 * swells it shoves its neighbours aside and they drift home.
 * When the song holds back, the choir draws together and tightens; when it
 * returns they spring apart, and a real DROP lands as one: all eight swell and
 * a wave of their colours crosses the frame.
 */
(function () {
  'use strict';
  const M = window.ORPHIC;

  const N = 8;
  // analysis (bands, envelopes, events) lives in js/band-analysis.js and is
  // shared with the band-scope debug scene — this file is the LOOK.
  // how much an onset is allowed to grow the orb — treble shimmers, never balloons
  const PUNCH_SCALE = [0.30, 0.28, 0.22, 0.16, 0.11, 0.07, 0.05, 0.04];
  const FIZZ_W = [0, 0, 0, 0.15, 0.35, 0.6, 0.85, 1.0];
  // how much orb 1's GENERAL energy is dialed down (brightness, size, solo
  // bass-note pops). Its full energy is reserved for piggybacking a kick, so
  // a kick lights both low orbs fully and reads as one dominant low event.
  const ORB1_GAIN = 0.5;
  // slow expressive size per role: mids (vocals/melody) swell the most.
  // orb 1 (bass body) sits in a consistently high-energy spot, so its swell
  // is trimmed to keep it subordinate to orb 0, the kick anchor.
  const SWELL = [0.06, 0.02, 0.09, 0.12, 0.12, 0.09, 0.05, 0.04];
  // base radii as a fraction of frame height, scaled to fill in resize().
  // orb 0 (kick) is the clear largest — the foundation — and orb 1 is pulled
  // in so the always-on bassline can't dynamically overshadow the kick.
  const RAD = [0.178, 0.106, 0.105, 0.090, 0.078, 0.068, 0.058, 0.050];

  const SCENE_FRAG = M.FRAG_HEADER + M.GLSL_LIB + `
  uniform vec2 uRes;
  uniform float uTime, uQuiet, uBurst, uWarm;
  uniform float uTense;     // 0..1: the song is holding back, the choir draws in
  uniform vec3 uWave;       // a drop's wave: radius, thickness, alpha
  uniform float uLift;      // -0.5 the song's thinnest passage .. 0.5 its fullest
  uniform float uCx[8], uCy[8], uCr[8];
  uniform float uEnv[8], uPun[8], uHum[8], uFiz[8], uSpk[8];
  uniform float uP1[8], uP2[8];
  uniform vec4 uRings[4];   // x, y, radius, alpha
  uniform float uRBand[4], uRSeed[4];
  uniform vec4 uGhost[3];   // outgoing kicks: x, y, radius, alpha
  uniform float uGP1[3], uGP2[3];

  // compressed warm→cool ramp, ember → rose → orchid → ice, deliberately
  // skipping green. Bass owns saturation, treble owns lightness.
  const vec3 CPAL[8] = vec3[8](
    vec3(1.00, 0.42, 0.12), vec3(1.00, 0.36, 0.20),
    vec3(0.98, 0.32, 0.36), vec3(0.93, 0.30, 0.56),
    vec3(0.74, 0.36, 0.82), vec3(0.55, 0.46, 0.98),
    vec3(0.42, 0.62, 1.00), vec3(0.58, 0.86, 1.00));

  void main() {
    float aspect = uRes.x / uRes.y;
    vec2 p = vec2(vUV.x * aspect, vUV.y);
    // slow virtual camera: parallax slides highlights across the orbs
    vec2 cam = vec2(sin(uTime * 0.07), cos(uTime * 0.09)) * 0.012;

    // deep tinted-navy backdrop with a slow aurora wash, warmed subliminally
    // by sustained low end — never pure black, additive light needs a bed
    vec2 bp = p * 1.4 + vec2(uTime * 0.015, -uTime * 0.007);
    float wash = fbm(bp) * 0.6 + fbm(bp * 0.47 + 31.7 - uTime * 0.01) * 0.4;
    vec3 col = mix(vec3(0.020, 0.028, 0.062), vec3(0.055, 0.032, 0.030), uWarm * 0.55)
               * (0.75 + wash * 0.85) * (1.0 + 1.1 * uLift);
    col += vec3(0.05, 0.07, 0.13) * pow(wash, 3.0) * 0.5;

    float aa = 1.5 / uRes.y;
    for (int i = 0; i < 8; i++) {
      float R = uCr[i];
      vec2 c = vec2(uCx[i], uCy[i]) + cam * (0.4 + float(i) * 0.14);
      vec2 q = p - c;
      float d0 = length(q);
      if (d0 > R * 2.8 + 0.10) continue;
      float e = uEnv[i], pu = uPun[i], hu = uHum[i], fz = uFiz[i];
      float ang = atan(q.y, q.x);

      // outline: slow 2/3-lobe harmonic idle (each orb its own phases,
      // lobes travel the rim), a noise layer that blooms when the band
      // fires, and a fine fizz layer for treble. Capped so it always
      // still reads as a circle.
      float def = (0.035 + 0.045 * e) * sin(ang * 2.0 + uP1[i])
                + (0.022 + 0.038 * e) * sin(ang * 3.0 - uP2[i]);
      def += (vnoise(vec2(cos(ang), sin(ang)) * 1.8
                     + vec2(uP1[i] * 0.35, float(i) * 7.31)) - 0.5)
             * (0.05 + 0.30 * pu + 0.10 * e);
      def += sin(ang * 13.0 + uTime * 9.0 + float(i) * 11.0) * 0.024 * fz
           + sin(ang * 21.0 - uTime * 13.0 + float(i) * 5.0) * 0.015 * fz;
      // held tight, the outline shivers
      def += sin(ang * 9.0 + uTime * 23.0 + float(i) * 3.0) * 0.016 * uTense;
      def = clamp(def, -0.30, 0.30);
      float r = R * (1.0 + def);
      float d = d0 - r;
      vec3 base = CPAL[i];

      // interior: off-centre gradient (disc → orb), brightened by hum so
      // sustained drones glow from within rather than punching
      vec2 focal = c + vec2(-0.30, 0.33) * R + cam * 1.5;
      float g = clamp(1.0 - length(p - focal) / (R * 1.65), 0.0, 1.0);
      float inside = smoothstep(aa, -aa, d);
      // sustained energy is clamped everywhere below — white-hot levels are
      // reachable ONLY through pu. If it flashes white, it was a hit.
      float es = min(e, 0.6);
      vec3 inner = mix(base * 0.15, base * 0.80 + vec3(0.12), g * g);
      col += inner * inside * (0.34 + es * 0.55 + hu * 0.50 + pu * 0.55);

      // rim light that sharpens and whitens when the band fires
      float rw = R * (0.055 - 0.030 * clamp(es + pu + uTense * 0.7, 0.0, 1.0)) + 0.0035;
      float rim = exp(-abs(d) / rw);
      col += mix(base, vec3(1.0), 0.20 + pu * 0.42)
             * rim * (0.28 + es * 0.9 + pu * 2.2 + hu * 0.45 + uTense * 0.35);

      // outer halo swells with smoothed energy — the "light" of the orb
      // (fading to nothing where this orb stops being drawn, or a bright halo ends in an edge)
      float glow = smoothstep(1.0, 0.6, d0 / (R * 2.8 + 0.10)) * exp(-max(d, 0.0) / (R * ((0.18 + es * 0.26 + hu * 0.20) * (1.0 + 0.6 * uLift) + pu * 0.10)));
      col += base * glow * (1.0 - inside) * ((0.07 + es * 0.32 + hu * 0.32) * (1.0 + uLift) + pu * 0.45);

      // orb 0 (the kick) DETONATES: a white-hot core flash + an outsized
      // halo blast, both keyed to pu (which for band 0 only loads on a real
      // kick) and quadratic so only the peak of a hit blows white
      // orb 0 flashes white-hot at its CORE on the kick — kept inside the
      // orb (no separate halo disc, which read as a hard-edged circle)
      if (i == 0) {
        float k2 = pu * pu;
        col += vec3(1.0, 0.92, 0.78) * inside * k2 * 0.55;
      }

      // treble sparkle: glints twinkle continuously with the fizz level
      // (texture) and burst bright on accents (uSpk spikes)
      if (uSpk[i] > 0.03) {
        for (int j = 0; j < 3; j++) {
          float hj = hash12(vec2(float(i) * 13.1 + float(j) * 7.7, floor(uTime * 7.0)));
          // each glint has its own twinkle phase so they shimmer, not blink
          float tw = 0.5 + 0.5 * sin(uTime * (9.0 + hj * 8.0) + hj * 40.0);
          vec2 sp = c + vec2(cos(hj * 6.28318), sin(hj * 6.28318)) * R;
          vec2 dq = p - sp;
          float star = exp(-length(dq) * 260.0)
                     + exp(-abs(dq.x) * 320.0 - abs(dq.y) * 1000.0) * 0.5
                     + exp(-abs(dq.y) * 320.0 - abs(dq.x) * 1000.0) * 0.5;
          col += vec3(0.85, 0.95, 1.0) * star * uSpk[i] * tw * 1.4;
        }
      }
    }

    // outgoing kicks: when a new kick takes orb 0 over mid-boom, the old
    // body leaves as this fading shell — same lobes, same place, so it peels
    // away from the orb rather than popping. Band-coloured, never white:
    // white-hot belongs to the kick that is landing now.
    for (int k = 0; k < 3; k++) {
      vec4 gh = uGhost[k];
      if (gh.w < 0.01) continue;
      vec2 q = p - gh.xy - cam * 0.4;
      float ang = atan(q.y, q.x);
      float r = gh.z * (1.0 + 0.055 * sin(ang * 2.0 + uGP1[k])
                            + 0.040 * sin(ang * 3.0 - uGP2[k]));
      float d = length(q) - r;
      float rim = exp(-abs(d) / (gh.z * 0.05 + 0.0035));
      float body = smoothstep(aa, -aa, d);
      col += CPAL[0] * (rim * 0.95 + body * 0.16) * gh.w;
    }

    // THE DROP: one wide, soft wave through the whole choir, taking each orb's
    // colour as it crosses that part of the frame. No edge and no white-out
    if (uWave.z > 0.005) {
      vec2 q = p - vec2(aspect * 0.5, 0.5);
      float ang = atan(q.y, q.x);
      float dr = length(q) - uWave.x * (1.0 + 0.035 * sin(ang * 3.0 + uTime * 0.7) + 0.025 * sin(ang * 5.0 - uTime));
      float at = clamp(vUV.x, 0.0, 1.0) * 7.0;
      int a = int(min(at, 6.0));
      vec3 hue = mix(CPAL[a], CPAL[a + 1], at - float(a));
      float crest = exp(-dr * dr / (uWave.y * uWave.y));
      float wake = dr < 0.0 ? exp(dr / (uWave.y * 5.0)) : 0.0; // the light it leaves behind
      col += (mix(hue, vec3(1.0), 0.22) * crest * 0.95 + hue * wake * 0.22) * uWave.z;
    }

    // shockwave rings from bass onsets — they inherit a lobed outline so
    // they read as pressure waves, not compass circles
    for (int k = 0; k < 4; k++) {
      vec4 rg = uRings[k];
      if (rg.w < 0.01) continue;
      vec2 q = p - rg.xy;
      float ang = atan(q.y, q.x);
      float rr = rg.z * (1.0 + 0.05 * sin(ang * 2.0 + uRSeed[k])
                             + 0.035 * sin(ang * 3.0 - uRSeed[k] * 1.7));
      float dr = length(q) - rr;
      float th = mix(0.011, 0.0035, clamp(rg.z * 2.0, 0.0, 1.0));
      vec3 rcol = mix(CPAL[int(uRBand[k])], vec3(1.0), 0.3);
      col += rcol * exp(-dr * dr / (th * th)) * rg.w;
      // faint chromatic fringe on the wavefront
      col.r += exp(-pow(dr - th, 2.0) / (th * th)) * rg.w * 0.20;
      col.b += exp(-pow(dr + th, 2.0) / (th * th)) * rg.w * 0.20;
    }

    col *= 1.0 + uBurst * 0.6;
    fragColor = vec4(col, 1.0);
  }`;

  const SHOW_FRAG = M.FRAG_HEADER + M.GLSL_LIB + `
  uniform sampler2D uTex, uBloom;
  uniform float uKick, uT;
  void main() {
    vec2 cc = vUV - 0.5;
    // whole-frame micro-pulse + transient chromatic split on bass hits:
    // small but simultaneous is what makes a kick FELT
    // a subtle zoom-punch + chroma split on the kick — no whole-frame flash
    // and no screen ripple (both read as an epileptic hard-edged circle)
    float z = 1.0 - uKick * 0.010;
    float ab = uKick * 0.0028;
    vec2 uv0 = 0.5 + cc * z;
    vec3 col;
    col.r = texture(uTex, uv0 - cc * ab).r;
    col.g = texture(uTex, uv0).g;
    col.b = texture(uTex, uv0 + cc * ab).b;
    col += texture(uBloom, uv0).rgb * (0.55 + uKick * 0.12);
    col *= 1.0 - dot(cc, cc) * 0.55;
    col = aces(col);
    col += (hash12(gl_FragCoord.xy + fract(uT) * 817.0) - 0.5) * 0.022; // grain kills banding
    fragColor = vec4(col, 1.0);
  }`;

  M.registerScene({
    name: 'band choir · spectrum voices',
    modes: ['music', 'ambient'],
    create(glc) {
      const pScene = glc.program(SCENE_FRAG);
      const pShow = glc.program(SHOW_FRAG);
      const bloom = M.makeBloom(glc, { div: 3, passes: 3 });
      let sceneT = null;

      // shared per-band analysis, computed once per frame in main.js and
      // handed in via audio.bands (assigned at the top of update)
      let ba = null;
      const spark = new Float32Array(N);

      // ---- this scene's INTERPRETATION of the neutral engine data ----
      // (the engine reports measurements; deciding what's an "accent", which
      // orbs a kick drives, when to duck, and how to shape the display for
      // dim-idle contrast all live HERE, not in the shared engine)
      const PUNCH_REL = [0.10, 0.11, 0.14, 0.13, 0.12, 0.11, 0.10, 0.09];
      const RAW_ABS = [0.12, 0.12, 0.11, 0.11, 0.09, 0.08, 0.07, 0.055];
      const accentNow = new Uint8Array(N), accStrength = new Float32Array(N);
      const punch = new Float32Array(N), shownArr = new Float32Array(N);
      const humArr = new Float32Array(N), de = new Float32Array(N);
      const hitBuf = Array.from({ length: N }, () => []);
      const refr = new Float32Array(N);
      let duck = 0, warm = 0, kickNow = 0, kickStrength = 0;
      let nudge = 0;
      const beat = M.makeBeat();
      // SECTIONS: a chorus stays bigger than its verse. Everything scales
      // together, hits included, so a punch keeps its proportions in both.
      const SIZE_THIN = 0.86, SIZE_FULL = 1.06; // (any fuller and orb 0 runs off the frame)
      let size = 1;
      // HOLDING BACK, then the drop. The longer the song holds back the tighter
      // the choir stands, and it lets go the moment the music returns.
      const DRAW_IN = 0.45, SHRINK = 0.15; // share of their spacing, of their size
      const BIG_DROP = 0.68;  // of bands.drop: smaller jumps are just a new passage
      const DROP_WAIT = 0.25; // s: how long a drop may wait for a hit to land on
      const WAVE_LIFE = 1.5;  // s
      let tense = 0, letGo = 0, dropDue = 0, dropAge = 0, wave = null, glow = 0, width = 1;
      const waveV = new Float32Array(3);
      let kickOwn = 0; // 0..1: how much a kick has taken orb 1 over right now

      /** Read the neutral per-band measurements and decide what they MEAN for
       *  this scene: kick→two low orbs, per-register accent ownership, punch
       *  envelopes, sidechain duck, and the dim-idle contrast display. */
      function interpret(dt, f) {
        // the big orb follows the BEAT people tap: main kicks AND snares.
        // Soft in-between kicks only nudge it.
        beat.update(dt, ba);
        nudge = beat.nudge;
        kickNow = beat.hit > 0 ? 1 : 0;
        if (kickNow) kickStrength = beat.hit; // (kept until the next hit)
        accentNow.fill(0); accStrength.fill(0);
        // low pair, one-way coupling: a kick (orb 0) is a broadband low thump
        // that spans sub into bass-body, so it drags orb 1 up with it — and
        // the beat is the ONLY path that ever fires orb 0. A bass NOTE (orb 1) does
        // not imply a kick, so orb 1 can fire on its own without touching orb 0.
        refr[1] -= dt;
        if (kickNow) {
          accentNow[0] = accentNow[1] = 1;
          accStrength[0] = kickStrength;
          accStrength[1] = kickStrength;   // orb 1 piggybacks the kick at FULL
          // after a kick, orb 1 rests for 0.4s before it may fire its own bass
          // note again — a clear downtime so it doesn't pop straight back in
          refr[1] = 0.4;
          // the kick completely takes orb 1 over for its duration — during
          // this it shows nothing of its own, just mimics orb 0's kick
          kickOwn = Math.max(kickOwn, 0.82 + 0.18 * kickStrength);
          duck = Math.min(1, Math.max(duck, (kickStrength - 0.45) * 1.15));
        } else if (refr[1] <= 0 && ba.energy[1] > RAW_ABS[1] && ba.onset[1] > 0.35) {
          refr[1] = 0.16;
          const strength = Math.min(1.3, 0.5 + ba.onset[1] * 0.8);
          const buf = hitBuf[1];
          buf.push(strength);
          if (buf.length > 12) buf.shift();
          const sorted = buf.slice().sort((x, y) => x - y);
          const bar = Math.max(0.72, 0.85 * sorted[Math.floor(sorted.length / 2)]);
          // orb 1's OWN bass notes fire at half strength — its general energy
          // is dialed down so the kick (which lights it fully) dominates. orb
          // 0 deliberately left untouched — the link only runs upward.
          if (strength >= bar) { accentNow[1] = 1; accStrength[1] = strength * ORB1_GAIN; }
        }
        // upper bands: ownership per register (mids 2-4, treble 5-7), then an
        // accent bar just below the band's own typical hit so a steady
        // pattern all lands and only weak flickers demote to notes
        let topM = 2, topT = 5;
        for (let b = 3; b <= 4; b++) if (ba.onset[b] > ba.onset[topM]) topM = b;
        for (let b = 6; b <= 7; b++) if (ba.onset[b] > ba.onset[topT]) topT = b;
        for (let b = 2; b < N; b++) {
          refr[b] -= dt;
          if (refr[b] <= 0 && (b === topM || b === topT)
              && ba.energy[b] > RAW_ABS[b] && ba.onset[b] > 0.35) {
            refr[b] = 0.16;
            const strength = Math.min(1.3, 0.5 + ba.onset[b] * 0.8);
            const buf = hitBuf[b];
            buf.push(strength);
            if (buf.length > 12) buf.shift();
            const sorted = buf.slice().sort((x, y) => x - y);
            const bar = Math.max(0.72, 0.85 * sorted[Math.floor(sorted.length / 2)]);
            if (strength >= bar) { accentNow[b] = 1; accStrength[b] = strength; }
          }
        }
        for (let b = 0; b < N; b++) {
          if (accentNow[b]) punch[b] = Math.min(1.3, Math.max(punch[b], accStrength[b]));
          punch[b] *= Math.exp(-dt / PUNCH_REL[b]);
        }
        duck *= Math.exp(-dt / 0.10);
        kickOwn *= Math.exp(-dt / 0.13); // hand orb 1 back its independence
        // dim-idle display curve: the neutral env sits ~0.5 at a band's own
        // average; this scene wants "at your average = dim", so only surges
        // above the band's norm brighten. Contrast-code against the mean so
        // the display reads as the spectrum's SHAPE.
        let meanDe = 0;
        for (let b = 0; b < N; b++) {
          const rel = ba.env[b] * 2;
          de[b] = Math.pow(Math.min(1, Math.max(0, (rel - 0.65) / 1.15)), 1.3);
          meanDe += de[b];
        }
        meanDe /= N;
        for (let b = 0; b < N; b++) {
          shownArr[b] = Math.max(0, Math.min(1, de[b] * 0.55 + (de[b] - meanDe) * 0.6 + 0.10));
          humArr[b] = Math.min(1, ba.envSlow[b] * ba.tonal[b] * 2.5);
        }
        // orb 1 (bass body) rides at ~half its general brightness/size so the
        // always-on bassline stays quiet; and while a kick owns it, its own
        // energy is blanked entirely (1 - kickOwn) so it purely mimics the
        // kick — its full energy is reserved for that coupled moment
        const own1 = Math.max(0, 1 - kickOwn);
        shownArr[1] *= ORB1_GAIN * own1; humArr[1] *= ORB1_GAIN * own1;
        warm += ((ba.env[0] + ba.env[1]) * 0.5 * (1 - f.quiet) - warm) * (1 - Math.exp(-dt / 1.0));
      }

      // ---- physics state (height-normalised units: y 0..1, x 0..aspect) ----
      const hx = new Float32Array(N), hy = new Float32Array(N);
      const px = new Float32Array(N), py = new Float32Array(N);
      const vx = new Float32Array(N), vy = new Float32Array(N);
      const rad = new Float32Array(N), baseR = new Float32Array(N);
      const rr = new Float32Array(N), rv = new Float32Array(N); // radius spring
      const ph1 = new Float32Array(N), ph2 = new Float32Array(N);
      for (let i = 0; i < N; i++) { ph1[i] = i * 2.39996; ph2[i] = i * 1.71; }
      const rings = []; // {x, y, band, age, seed}
      const ghosts = []; // outgoing kicks: {r, age, p1, p2}
      const GHOST_LIFE = 0.32, RING_ON = 0.38; // s; RING_ON ≈ one bounce of orb 0
      let sinceKick = 9, lastHit = 0;
      const ghostV = new Float32Array(12), ghostP1 = new Float32Array(3), ghostP2 = new Float32Array(3);

      // uniform staging
      const uEnvA = new Float32Array(N), uPunA = new Float32Array(N);
      const uHumA = new Float32Array(N), uFizA = new Float32Array(N);
      const uSpkA = new Float32Array(N), uCrA = new Float32Array(N);
      const ringV = new Float32Array(16), ringB = new Float32Array(4), ringS = new Float32Array(4);

      function layout(aspect) {
        // spectrum arc: neighbours overlap ~15% of the smaller radius so
        // additive light forms connective tissue; row scaled to fill width
        const span = [];
        let total = RAD[0] + RAD[N - 1];
        for (let i = 0; i < N - 1; i++) {
          span[i] = RAD[i] + RAD[i + 1] - 0.30 * Math.min(RAD[i], RAD[i + 1]);
          total += span[i];
        }
        width = aspect;
        const scale = Math.min(1.3, (aspect - 0.22) / total);
        let x = (aspect - total * scale) / 2 + RAD[0] * scale;
        for (let i = 0; i < N; i++) {
          baseR[i] = RAD[i] * scale;
          hx[i] = x;
          const ti = i / (N - 1);
          hy[i] = 0.52 - 0.05 * Math.sin(Math.PI * ti) + (i % 2 === 0 ? -1 : 1) * 0.022;
          if (i < N - 1) x += span[i] * scale;
          px[i] = hx[i]; py[i] = hy[i]; vx[i] = vy[i] = 0;
          rr[i] = baseR[i] * 0.86; rv[i] = 0;
        }
      }

      /** Turn this frame's accents (from the shared analysis) into physical
       *  events: spring impulses, shockwave rings, treble sparks. */
      function applyEvents(dt) {
        // HANDOVER: a kick landing while the last one still booms is a NEW
        // kick, not more of the old. The old body peels off as a fading ghost
        // and the orb restarts small, so the second hit has room to punch
        // instead of being lost in (or cancelled by) the first one's bounce.
        sinceKick += dt;
        // a soft kick: a small swell, no handover, ring or duck
        if (nudge) { rv[0] += 9.0 * nudge * baseR[0]; punch[0] = Math.max(punch[0], nudge); }
        if (kickNow) {
          // (a clearly smaller hit rides on top instead: it must not cut a big one short)
          if (sinceKick < RING_ON && kickStrength > lastHit * 0.7) {
            // (nothing worth peeling off once the old boom has shrunk back)
            if (rad[0] > baseR[0] * 1.2 * size) {
              if (ghosts.length === 3) ghosts.shift();
              ghosts.push({ r: rad[0], age: 0, p1: ph1[0], p2: ph2[0] });
            }
            rr[0] = Math.min(rr[0], baseR[0] * 0.90);
            rv[0] = 0;
          }
          // a hit always pushes out: never let a shrinking bounce cancel it
          rv[0] = Math.max(0, rv[0]); rv[1] = Math.max(0, rv[1]);
          sinceKick = 0; lastHit = kickStrength;
        }
        for (let b = 0; b < N; b++) {
          if (accentNow[b]) {
            // the hit STRIKES the orb: velocity impulse -> visible bounce
            let imp = (PUNCH_SCALE[b] / 0.30) * 9.0 * accStrength[b] * baseR[b];
            // the KICK booms ORB 0 harder than any hit — gated on kickNow so
            // orb 1's own bass notes stay normal, and orb-0-only so the kick
            // anchor out-booms its coupled neighbour
            if (kickNow && b === 0) imp *= 1.5;
            rv[b] += imp;
            if (b >= 5) spark[b] = Math.min(1, accStrength[b]);
          }
          spark[b] *= Math.exp(-dt / 0.13);
        }
        // the drop is confirmed a moment after the music returns, so it lands on the
        // next hit: on the beat, never between two
        if (ba.drop >= BIG_DROP) { dropDue = ba.drop; dropAge = 0; }
        if (dropDue && (kickNow || (dropAge += dt) > DROP_WAIT)) {
          for (let b = 0; b < N; b++) {
            rv[b] = Math.max(0, rv[b]) + (b < 2 ? 7 : 13) * dropDue * baseR[b];
            punch[b] = Math.max(punch[b], 0.8 * dropDue);
            if (b >= 5) spark[b] = 1;
            // apart, then they drift home: the light ones scatter, the bass stands
            vx[b] += (hx[b] - hx[0]) * 0.16 * dropDue;
            vy[b] += (b % 2 === 0 ? -1 : 1) * 0.045 * b * dropDue;
          }
          wave = { age: 0, power: dropDue };
          dropDue = 0;
        }
        // shockwave + neighbourhood shove: reserved for REAL kicks — a
        // walking-bass note (strength ~0.6) pulses the orb but no ring
        if (kickNow && kickStrength > 0.85 && rings.length < 4 &&
            !rings.some((g) => g.age < 0.12)) {
          rings.push({ x: px[0], y: py[0], band: 0, age: 0, seed: ph1[0] });
          for (let j = 1; j < N; j++) {
            const dx = px[j] - px[0], dy = py[j] - py[0];
            const dd = Math.max(0.05, Math.hypot(dx, dy));
            const imp = 0.05 / (dd * dd) * 0.01;
            vx[j] += dx / dd * imp; vy[j] += dy / dd * imp;
          }
        }
      }

      function physics(dt, t, f) {
        const q = f.quiet;
        size = SIZE_THIN + (SIZE_FULL - SIZE_THIN) * (ba.lift * (1 - q) + 0.5 * q);
        // (the curve makes small dips in the music show too)
        const pull = Math.pow(Math.max(0, ba.hold, ba.trend * (1 - ba.lift)), 0.75) * (1 - q);
        const was = tense;
        tense += (pull - tense) * (1 - Math.exp(-dt / (pull > tense ? 0.55 : 0.10)));
        // letting go: a firm push home for a moment, instead of the usual drift
        letGo = Math.min(1, letGo * Math.exp(-dt / 0.45) + Math.max(0, was - tense) * 2.5);
        const homing = 9 + 30 * letGo, drag = 4 + 5 * letGo;
        if (wave && (wave.age += dt) > WAVE_LIFE) wave = null;
        const lit = wave && wave.age < 0.5 ? wave.power : 0;
        glow += (lit - glow) * (1 - Math.exp(-dt / (lit > glow ? 0.10 : 1.2)));
        waveV.fill(0);
        if (wave) {
          const a = wave.age / WAVE_LIFE;
          waveV[0] = 0.10 + width * 0.66 * a * (2 - a); // slows as it spreads
          waveV[1] = 0.025 + 0.075 * a;
          waveV[2] = Math.pow(1 - a, 1.6) * wave.power * 0.75;
        }
        for (let i = 0; i < N; i++) {
          // while a kick owns orb 1, freeze its own motion/swell so it shows
          // nothing of its own (own1 = 1 for every other orb, always)
          const own1 = i === 1 ? Math.max(0, 1 - kickOwn) : 1;
          // GROOVE: each orb's outline lobes travel at a speed riding its
          // own band's musical line (slow envelope = the bassline rolling,
          // the melody swelling) — continuous flow, never a jerk
          const sp = (0.22 + ba.envSlow[i] * 1.7 + ba.env[i] * 0.5) * (1 - q * 0.7) * own1;
          ph1[i] += dt * sp * (i % 2 === 0 ? 1 : -1) * (1 + i * 0.07);
          ph2[i] += dt * sp * 0.7 * (i % 2 === 0 ? -1 : 1);

          // displayed energy: in silence the choir relaxes to a slow
          // staggered breathe — never frozen, never black
          const breathe = 0.10 + 0.07 * Math.sin(t * 0.55 + i * 0.8);
          // sidechain: non-bass orbs recede while a kick lands, so the low
          // boom dominates the frame by contrast (the cheapest impact)
          const dk = i >= 2 ? 1 - 0.42 * duck : 1;
          uEnvA[i] = Math.max(shownArr[i] * dk * (1 - q), breathe * q);
          uPunA[i] = punch[i] * (1 - q);
          uHumA[i] = Math.max(humArr[i] * (1 - q), breathe * q * 0.5);
          // TEXTURE: fizz rides the band's real activity (not the
          // contrast-coded display) — hats are constant, so their shimmer
          // is constant, breathing with intensity instead of blinking
          uFizA[i] = (ba.env[i] * 0.6 + ba.envSlow[i] * 0.8) * FIZZ_W[i] * (1 - q)
                     + spark[i] * 0.5;
          uSpkA[i] = (spark[i] + uFizA[i] * 0.30) * (1 - q);

          // radius: sustained energy is CAPPED (the constant layer may
          // simmer but never spike); punches arrive as spring impulses plus
          // a short target bump, so only hits produce fast size motion.
          // Bass spring is stiff + lightly damped: the bounce must complete
          // between hits arriving every ~0.28s in a busy mix.
          // SWELL: slow expressive size from the groove line — biggest for
          // the vocal/melody mids, a gentle sway for the bassline
          // orb 0 rests large and present (the foundation is always there,
          // it just detonates on the kick); the others rest small and grow
          const rest = i === 0 ? 0.98 : 0.86;
          let target = baseR[i] * (rest + 0.20 * Math.min(uEnvA[i], 0.65)
                                   + SWELL[i] * ba.envSlow[i] * (1 - q) * own1
                                   + 0.08 * uHumA[i]
                                   + (PUNCH_SCALE[i] / 0.30) * 0.20 * uPunA[i]);
          if (i >= 2) target *= 1 - 0.13 * duck;
          const k = i <= 1 ? 260 : 170, c = i <= 1 ? 11 : 23;
          rv[i] += (k * (target - rr[i]) - c * rv[i]) * dt;
          rr[i] += rv[i] * dt;
          // overshoot is the point, runaway is not — only orb 0 gets the
          // taller ceiling so the kick anchor booms biggest
          const ceil = i === 0 ? 1.7 : 1.55;
          rad[i] = size * (1 - SHRINK * tense) * Math.min(baseR[i] * ceil, Math.max(baseR[i] * 0.6, rr[i]));
        }
        // soft packing: weak home spring + collision repulsion, heavy bass
        // barely budges, light treble scatters and drifts back
        for (let i = 0; i < N; i++) {
          const homeX = hx[i] + (width / 2 - hx[i]) * DRAW_IN * tense;
          let ax = (homeX - px[i]) * homing, ay = (hy[i] - py[i]) * homing;
          for (let j = 0; j < N; j++) {
            if (j === i) continue;
            const dx = px[i] - px[j], dy = py[i] - py[j];
            const dd = Math.max(1e-4, Math.hypot(dx, dy));
            const minD = (rad[i] + rad[j]) * 0.90 * (1 - 0.46 * tense);
            if (dd < minD) {
              const push = (minD - dd) * 55 * (baseR[j] * baseR[j]) /
                           (baseR[i] * baseR[i] + baseR[j] * baseR[j]);
              ax += dx / dd * push; ay += dy / dd * push;
            }
          }
          vx[i] = (vx[i] + ax * dt) * Math.exp(-dt * drag);
          vy[i] = (vy[i] + ay * dt) * Math.exp(-dt * drag);
          px[i] += vx[i] * dt; py[i] += vy[i] * dt;
        }
        // rings expand with slight deceleration and fade
        for (let k = rings.length - 1; k >= 0; k--) {
          const g = rings[k];
          g.age += dt;
          if (g.age > 0.75) rings.splice(k, 1);
        }
        for (let k = ghosts.length - 1; k >= 0; k--) {
          ghosts[k].age += dt;
          if (ghosts[k].age > GHOST_LIFE) ghosts.splice(k, 1);
        }
        ghostV.fill(0);
        for (let k = 0; k < ghosts.length; k++) {
          const g = ghosts[k], a = g.age / GHOST_LIFE;
          ghostV[k * 4] = px[0]; ghostV[k * 4 + 1] = py[0];
          ghostV[k * 4 + 2] = g.r * (1 + 0.42 * a * (2 - a)); // eases outward, clear of the new body
          ghostV[k * 4 + 3] = (1 - a) * (1 - a);
          ghostP1[k] = g.p1; ghostP2[k] = g.p2;
        }
        ringV.fill(0); ringB.fill(0); ringS.fill(0);
        for (let k = 0; k < rings.length; k++) {
          const g = rings[k], a = g.age;
          ringV[k * 4] = g.x; ringV[k * 4 + 1] = g.y;
          ringV[k * 4 + 2] = rad[g.band] + 0.46 * a - 0.16 * a * a;
          ringV[k * 4 + 3] = Math.pow(1 - a / 0.75, 1.8) * 0.62;
          ringB[k] = g.band; ringS[k] = g.seed;
        }
      }

      return {
        resize(w, h) {
          if (!sceneT) sceneT = glc.target(w, h); else sceneT.resize(w, h);
          bloom.resize(w, h);
          layout(w / h);
        },
        update(dt, audio, t) {
          if (!sceneT) return;
          ba = audio.bands;
          if (!ba) return;
          interpret(dt, audio.f);
          applyEvents(dt);
          physics(dt, t, audio.f);
          for (let i = 0; i < N; i++) uCrA[i] = rad[i];
          pScene.use()
            .v2('uRes', sceneT.w, sceneT.h)
            .f('uTime', t).f('uQuiet', audio.f.quiet).f('uBurst', audio.f.burst)
            .f('uWarm', warm).f('uLift', (ba.lift - 0.5) * (1 - audio.f.quiet) - 0.12 * tense + 0.35 * glow)
            .f('uTense', tense).v3('uWave', waveV[0], waveV[1], waveV[2])
            .fv('uCx', px).fv('uCy', py).fv('uCr', uCrA)
            .fv('uEnv', uEnvA).fv('uPun', uPunA).fv('uHum', uHumA)
            .fv('uFiz', uFizA).fv('uSpk', uSpkA)
            .fv('uP1', ph1).fv('uP2', ph2)
            .f4v('uGhost', ghostV).fv('uGP1', ghostP1).fv('uGP2', ghostP2)
            .f4v('uRings', ringV).fv('uRBand', ringB).fv('uRSeed', ringS);
          glc.draw(pScene, sceneT);
          bloom.render(sceneT.tex, sceneT.w, sceneT.h, 0.5);
        },
        render(out, audio, t) {
          if (!sceneT) return;
          const kick = Math.min(1, uPunA[0] * 0.75 + uPunA[1] * 0.45);
          pShow.use()
            .f('uKick', kick).f('uT', t)
            .tex('uTex', sceneT.tex, 0)
            .tex('uBloom', bloom.tex, 1);
          glc.draw(pShow, out);
        },
        dispose() {
          if (sceneT) sceneT.dispose();
          bloom.dispose();
          pScene.dispose(); pShow.dispose();
        },
      };
    },
  });
})();
