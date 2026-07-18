/* ORPHIC scene — BAND CHOIR · spectrum voices
 * Eight dimensional orbs, one per octave-ish band of the spectrum, bass left
 * and large, treble right and small. Each orb listens ONLY to its slice: a
 * kick punches the bass orb (spring overshoot + shockwave ring), a sustained
 * low hum swells it warm and steady, hi-hats fizz the treble rims with
 * sparkle glints, vocals light the mids. No beat clock anywhere — every
 * motion is that band firing. Per-band adaptive whitening (each band judged
 * against its own recent peak) keeps quiet treble as alive as loud bass, and
 * a hum-vs-hit discriminator (envelope rise rate × band tonality) routes
 * transients to punch and drones to glow. Orbs sit on soft physics: when one
 * swells it shoves its neighbours aside and they drift home.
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
  // slow expressive size per role: mids (vocals/melody) swell the most
  const SWELL = [0.06, 0.07, 0.09, 0.12, 0.12, 0.09, 0.05, 0.04];
  // base radii as a fraction of frame height, scaled to fill in resize()
  const RAD = [0.150, 0.125, 0.105, 0.090, 0.078, 0.068, 0.058, 0.050];

  const SCENE_FRAG = M.FRAG_HEADER + M.GLSL_LIB + `
  uniform vec2 uRes;
  uniform float uTime, uQuiet, uBurst, uWarm;
  uniform float uCx[8], uCy[8], uCr[8];
  uniform float uEnv[8], uPun[8], uHum[8], uFiz[8], uSpk[8];
  uniform float uP1[8], uP2[8];
  uniform vec4 uRings[4];   // x, y, radius, alpha
  uniform float uRBand[4], uRSeed[4];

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
               * (0.75 + wash * 0.85);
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
      float rw = R * (0.055 - 0.030 * clamp(es + pu, 0.0, 1.0)) + 0.0035;
      float rim = exp(-abs(d) / rw);
      col += mix(base, vec3(1.0), 0.20 + pu * 0.42)
             * rim * (0.28 + es * 0.9 + pu * 2.2 + hu * 0.45);

      // outer halo swells with smoothed energy — the "light" of the orb
      float glow = exp(-max(d, 0.0) / (R * (0.18 + es * 0.26 + hu * 0.20 + pu * 0.10)));
      col += base * glow * (1.0 - inside) * (0.07 + es * 0.32 + hu * 0.32 + pu * 0.45);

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
    float z = 1.0 - uKick * 0.010;
    float ab = uKick * 0.0030;
    vec3 col;
    col.r = texture(uTex, 0.5 + cc * (z - ab)).r;
    col.g = texture(uTex, 0.5 + cc * z).g;
    col.b = texture(uTex, 0.5 + cc * (z + ab)).b;
    col += texture(uBloom, 0.5 + cc * z).rgb * 0.55;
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

      // shared per-band analysis (same instance class the scope scene uses)
      const ba = M.BandAnalysis();
      const spark = new Float32Array(N);

      // ---- physics state (height-normalised units: y 0..1, x 0..aspect) ----
      const hx = new Float32Array(N), hy = new Float32Array(N);
      const px = new Float32Array(N), py = new Float32Array(N);
      const vx = new Float32Array(N), vy = new Float32Array(N);
      const rad = new Float32Array(N), baseR = new Float32Array(N);
      const rr = new Float32Array(N), rv = new Float32Array(N); // radius spring
      const ph1 = new Float32Array(N), ph2 = new Float32Array(N);
      for (let i = 0; i < N; i++) { ph1[i] = i * 2.39996; ph2[i] = i * 1.71; }
      const rings = []; // {x, y, band, age, seed}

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
        for (let b = 0; b < N; b++) {
          if (ba.accentNow[b]) {
            // the hit STRIKES the orb: velocity impulse -> visible bounce
            rv[b] += (PUNCH_SCALE[b] / 0.30) * 9.0 * ba.accStrength[b] * baseR[b];
            if (b >= 5) spark[b] = Math.min(1, ba.accStrength[b]);
          }
          spark[b] *= Math.exp(-dt / 0.13);
        }
        // shockwave + neighbourhood shove: reserved for REAL kicks — a
        // walking-bass note (strength ~0.6) pulses the orb but no ring
        if (ba.kickNow && ba.kickStrength > 0.85 && rings.length < 4 &&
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
        const duck = ba.duck;
        for (let i = 0; i < N; i++) {
          // GROOVE: each orb's outline lobes travel at a speed riding its
          // own band's musical line (slow envelope = the bassline rolling,
          // the melody swelling) — continuous flow, never a jerk
          const sp = (0.22 + ba.envSlow[i] * 1.7 + ba.env[i] * 0.5) * (1 - q * 0.7);
          ph1[i] += dt * sp * (i % 2 === 0 ? 1 : -1) * (1 + i * 0.07);
          ph2[i] += dt * sp * 0.7 * (i % 2 === 0 ? -1 : 1);

          // displayed energy: in silence the choir relaxes to a slow
          // staggered breathe — never frozen, never black
          const breathe = 0.10 + 0.07 * Math.sin(t * 0.55 + i * 0.8);
          // sidechain: non-bass orbs dim while a bass hit lands
          const dk = i >= 2 ? 1 - 0.35 * duck : 1;
          uEnvA[i] = Math.max(ba.shown[i] * dk * (1 - q), breathe * q);
          uPunA[i] = ba.punch[i] * (1 - q);
          uHumA[i] = Math.max(ba.hum[i] * (1 - q), breathe * q * 0.5);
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
          let target = baseR[i] * (0.86 + 0.20 * Math.min(uEnvA[i], 0.65)
                                   + SWELL[i] * ba.envSlow[i] * (1 - q)
                                   + 0.08 * uHumA[i]
                                   + (PUNCH_SCALE[i] / 0.30) * 0.20 * uPunA[i]);
          if (i >= 2) target *= 1 - 0.10 * duck;
          const k = i <= 1 ? 260 : 170, c = i <= 1 ? 11 : 23;
          rv[i] += (k * (target - rr[i]) - c * rv[i]) * dt;
          rr[i] += rv[i] * dt;
          // overshoot is the point, runaway is not
          rad[i] = Math.min(baseR[i] * 1.55, Math.max(baseR[i] * 0.6, rr[i]));
        }
        // soft packing: weak home spring + collision repulsion, heavy bass
        // barely budges, light treble scatters and drifts back
        for (let i = 0; i < N; i++) {
          let ax = (hx[i] - px[i]) * 9, ay = (hy[i] - py[i]) * 9;
          for (let j = 0; j < N; j++) {
            if (j === i) continue;
            const dx = px[i] - px[j], dy = py[i] - py[j];
            const dd = Math.max(1e-4, Math.hypot(dx, dy));
            const minD = (rad[i] + rad[j]) * 0.90;
            if (dd < minD) {
              const push = (minD - dd) * 55 * (baseR[j] * baseR[j]) /
                           (baseR[i] * baseR[i] + baseR[j] * baseR[j]);
              ax += dx / dd * push; ay += dy / dd * push;
            }
          }
          vx[i] = (vx[i] + ax * dt) * Math.exp(-dt * 4.0);
          vy[i] = (vy[i] + ay * dt) * Math.exp(-dt * 4.0);
          px[i] += vx[i] * dt; py[i] += vy[i] * dt;
        }
        // rings expand with slight deceleration and fade
        for (let k = rings.length - 1; k >= 0; k--) {
          const g = rings[k];
          g.age += dt;
          if (g.age > 0.75) rings.splice(k, 1);
        }
        ringV.fill(0); ringB.fill(0); ringS.fill(0);
        for (let k = 0; k < rings.length; k++) {
          const g = rings[k], a = g.age;
          ringV[k * 4] = g.x; ringV[k * 4 + 1] = g.y;
          ringV[k * 4 + 2] = rad[g.band] + 0.40 * a - 0.14 * a * a;
          ringV[k * 4 + 3] = Math.pow(1 - a / 0.75, 1.8) * 0.4;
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
          ba.update(dt, audio);
          applyEvents(dt);
          physics(dt, t, audio.f);
          for (let i = 0; i < N; i++) uCrA[i] = rad[i];
          pScene.use()
            .v2('uRes', sceneT.w, sceneT.h)
            .f('uTime', t).f('uQuiet', audio.f.quiet).f('uBurst', audio.f.burst)
            .f('uWarm', ba.warm)
            .fv('uCx', px).fv('uCy', py).fv('uCr', uCrA)
            .fv('uEnv', uEnvA).fv('uPun', uPunA).fv('uHum', uHumA)
            .fv('uFiz', uFizA).fv('uSpk', uSpkA)
            .fv('uP1', ph1).fv('uP2', ph2)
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
