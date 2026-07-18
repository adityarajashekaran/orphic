/* ORPHIC — shared per-band music analysis (used by band-choir + band-scope).
 * Eight octave-ish bands, three channels per band:
 *   env / envSlow  continuous energy (fast + groove-speed envelopes),
 *                  per-band auto-gain with headroom (steady loudness idles
 *                  dim; only surges above the band's own norm reach the top)
 *   onset / accent discrete events. Upper bands: band-limited spectral flux
 *                  vs a drift-proof sign-tracking reference with ABSOLUTE
 *                  floors (a quiet band can never fire on a leaked crumb of
 *                  a loud sound elsewhere). Accent bar = 0.85 x median of
 *                  the band's recent hits, so a steady kick pattern ALL
 *                  lands and only weak flickers get filtered.
 *   kick           bands 0+1 fire as ONE coupled event from a time-domain
 *                  detector: 20ms two-pole-lowpassed RMS at sub-frame
 *                  positions vs a trailing ~0.8s mean + absolute floor.
 *                  Validated against PCM ground truth (Feel Good Inc):
 *                  event-for-event match, ~0ms effective latency, where the
 *                  FFT path was 80ms late and missed 2/3 of kicks.
 * Everything self-calibrates per song; the absolute floors are the anchor
 * that keeps relative sensitivity from inventing events out of silence.
 */
(function () {
  'use strict';
  const M = window.ORPHIC;

  const N = 8;
  const EDGES = [30, 90, 180, 350, 700, 1400, 3000, 6000, 12000];
  const REL = [0.42, 0.38, 0.32, 0.26, 0.20, 0.16, 0.12, 0.10];
  const PUNCH_REL = [0.16, 0.15, 0.14, 0.13, 0.12, 0.11, 0.10, 0.09];
  const FLUX_ABS = 0.006, KICK_ABS = 0.020;
  // absolute energy floor for events, per band: high enough that a quiet
  // band can't fire on a leaked crumb of a loud transient elsewhere, low
  // enough that genuinely quieter registers (rock treble, jazz air) still
  // get their events — measured across hip-hop/EDM/rock/jazz masters
  const RAW_ABS = [0.12, 0.12, 0.11, 0.11, 0.09, 0.08, 0.07, 0.055];

  M.BandAnalysis = function () {
    const raw = new Float32Array(N), avg = new Float32Array(N).fill(0.15);
    const env = new Float32Array(N), envSlow = new Float32Array(N);
    const tonal = new Float32Array(N), punch = new Float32Array(N);
    const fluxMed = new Float32Array(N).fill(0.01);
    const refr = new Float32Array(N);
    const shown = new Float32Array(N), hum = new Float32Array(N);
    const onsetNow = new Uint8Array(N), accentNow = new Uint8Array(N);
    const accStrength = new Float32Array(N);
    const hitBuf = Array.from({ length: N }, () => []);
    let prevSpec = null, binOf = null, binN = null;
    let kickRef = 0.01, kickRefr = 0, prevBassFast = 0;
    let duck = 0, warm = 0;

    return {
      N, env, envSlow, tonal, punch, shown, hum,
      onsetNow, accentNow, accStrength,
      kickNow: 0, kickStrength: 0, kickRms: 0, kickRef: 0,
      duck: 0, warm: 0,

      update(dt, audio) {
        const engine = audio.engine, f = audio.f;
        const fd = engine.freqData, td = engine.timeData;
        if (!fd) return;
        if (!binOf || prevSpec.length !== fd.length) {
          const binHz = engine.binHz || 44100 / 4096;
          binOf = new Int8Array(fd.length).fill(-1);
          binN = new Float32Array(N);
          for (let i = 1; i < fd.length; i++) {
            const hz = i * binHz;
            for (let b = 0; b < N; b++) {
              if (hz >= EDGES[b] && hz < EDGES[b + 1]) { binOf[i] = b; binN[b]++; break; }
            }
          }
          prevSpec = new Uint8Array(fd.length);
        }
        const sr = (engine.binHz || 10.77) * (td ? td.length : 4096);

        // ---- time-domain kick detector (drives bands 0+1 as one event) ----
        this.kickNow = 0; this.kickStrength = 0;
        kickRefr -= dt;
        if (td && td.length >= 2048) {
          const ka = 1 - Math.exp(-2 * Math.PI * 150 / sr);
          const RMSW = Math.round(sr * 0.02);
          const L = 2048, o = td.length - L;
          let lp = 0, lp2 = 0, run = 0;
          const sub = Math.max(1, Math.round(sr * 0.0042));
          // prefix energy of the two-pole-lowpassed tail, then 20ms RMS at
          // ~4ms sub-positions across the newest frame of samples
          let best = 0;
          const ring = new Float32Array(L);
          for (let i = 0; i < L; i++) {
            lp += (td[o + i] - lp) * ka;
            lp2 += (lp - lp2) * ka;
            run += lp2 * lp2;
            ring[i] = run;
          }
          for (let p = 0; p < 5; p++) {
            const end = L - 1 - p * sub;
            if (end - RMSW < 0) break;
            best = Math.max(best, Math.sqrt((ring[end] - ring[end - RMSW]) / RMSW));
          }
          this.kickRms = best;
          this.kickRef = kickRef;
          const bar = Math.max(kickRef * 1.6, KICK_ABS);
          if (kickRefr <= 0 && best > bar) {
            this.kickNow = 1; kickRefr = 0.18;
            this.kickStrength = Math.min(1.3, Math.max(0.5, 0.55 + 0.5 * Math.log2(best / bar)));
          }
          const tail = Math.sqrt(Math.max(0, ring[L - 1] - ring[L - 1 - RMSW]) / RMSW);
          kickRef += (tail - kickRef) * (1 - Math.exp(-dt / 0.8));
          kickRef = Math.max(0.004, kickRef);
        }
        // fallback for synthetic/driver audio (steady sines carry no
        // transients): a bassFast level-crossing acts as the kick event; the
        // shared refractory keeps real audio from double-firing
        if (kickRefr <= 0 && prevBassFast < 0.55 && f.bassFast >= 0.55) {
          this.kickNow = 1; kickRefr = 0.18;
          this.kickStrength = Math.min(1.3, 0.6 + f.bassFast * 0.5);
        }
        prevBassFast = f.bassFast;

        // ---- spectral side: one pass over the bins ----
        const sum = new Float32Array(N), flux = new Float32Array(N);
        const linSum = new Float32Array(N), logSum = new Float32Array(N);
        for (let i = 1; i < fd.length; i++) {
          const b = binOf[i];
          if (b < 0) continue;
          const v = fd[i];
          sum[b] += v;
          const d = v - prevSpec[i];
          if (d > 0) flux[b] += d;
          linSum[b] += Math.exp(v * 0.027); logSum[b] += v * 0.027;
          prevSpec[i] = v;
        }

        const kA = 1 - Math.exp(-dt / 0.010);
        const kSlowA = 1 - Math.exp(-dt / 0.35), kSlowR = 1 - Math.exp(-dt / 0.70);
        const kTonal = 1 - Math.exp(-dt / 0.40), kAvg = 1 - Math.exp(-dt / 3.0);

        const fxArr = new Float32Array(N), relFx = new Float32Array(N);
        for (let b = 0; b < N; b++) {
          const n = Math.max(1, binN[b]);
          raw[b] = sum[b] / (n * 255);
          avg[b] += (raw[b] - avg[b]) * kAvg;
          const rel = raw[b] / Math.max(avg[b], 0.02);
          const norm = Math.pow(Math.min(1, Math.max(0, (rel - 0.65) / 1.15)), 1.3)
                       * Math.min(1, raw[b] / 0.02);
          env[b] += (norm - env[b]) * (norm > env[b] ? kA : 1 - Math.exp(-dt / REL[b]));
          envSlow[b] += (norm - envSlow[b]) * (norm > envSlow[b] ? kSlowA : kSlowR);
          const flat = Math.exp(logSum[b] / n) / Math.max(1e-6, linSum[b] / n);
          tonal[b] += (Math.max(0, Math.min(1, (0.85 - flat) / 0.35)) - tonal[b]) * kTonal;
          fxArr[b] = flux[b] / (n * 255);
          // absolute floor in the denominator: quiet bands can't win
          // ownership of a broadband transient with a leaked crumb
          relFx[b] = fxArr[b] / Math.max(fluxMed[b] * 2.0, FLUX_ABS);
        }

        // ---- events ----
        onsetNow.fill(0); accentNow.fill(0); accStrength.fill(0);
        if (this.kickNow) {
          onsetNow[0] = onsetNow[1] = 1;
          accentNow[0] = accentNow[1] = 1;
          accStrength[0] = this.kickStrength;
          accStrength[1] = this.kickStrength * 0.85;
          // drama scales with how far the hit rose above the groove: a
          // walking-bass quarter note barely ducks, a real kick slams
          duck = Math.min(1, Math.max(duck, (this.kickStrength - 0.45) * 1.15));
        }
        // upper bands: flux onsets with ownership per REGISTER — mids
        // (2-4) and treble (5-7) each crown their own winner. A single
        // global rank lets a loud register hog every slot (a guitar wall
        // outranks cymbals on every frame and the treble goes dead).
        let topM = 2, topT = 5;
        for (let b = 3; b <= 4; b++) if (relFx[b] > relFx[topM]) topM = b;
        for (let b = 6; b <= 7; b++) if (relFx[b] > relFx[topT]) topT = b;
        for (let b = 2; b < N; b++) {
          refr[b] -= dt;
          const threshold = Math.max(fluxMed[b] * 2.0, FLUX_ABS);
          if (refr[b] <= 0 && (b === topM || b === topT) && raw[b] > RAW_ABS[b]
              && fxArr[b] > threshold) {
            refr[b] = 0.16;
            onsetNow[b] = 1;
            const strength = Math.min(1.3, 0.4 + 0.4 * (fxArr[b] / threshold));
            const buf = hitBuf[b];
            buf.push(strength);
            if (buf.length > 12) buf.shift();
            const sorted = buf.slice().sort((x, y) => x - y);
            // bar BELOW the typical hit: a steady pattern all lands; only
            // clearly-weaker-than-typical flickers are demoted to notes
            const bar = Math.max(0.72, 0.85 * sorted[Math.floor(sorted.length / 2)]);
            if (strength >= bar) { accentNow[b] = 1; accStrength[b] = strength; }
          }
          fluxMed[b] += (fxArr[b] > fluxMed[b] ? 1 : -1) * fluxMed[b] * 0.006;
          fluxMed[b] = Math.max(0.0005, fluxMed[b]);
        }

        // punch envelopes: accents load them, notes get a modest flicker
        for (let b = 0; b < N; b++) {
          if (accentNow[b]) punch[b] = Math.min(1.3, Math.max(punch[b], accStrength[b]));
          else if (onsetNow[b]) punch[b] = Math.max(punch[b], 0.30);
          punch[b] *= Math.exp(-dt / PUNCH_REL[b]);
        }
        duck *= Math.exp(-dt / 0.10);
        this.duck = duck;

        // display channels: contrast-coded energy (the spectrum's shape),
        // and hum = sustained tonal glow
        let meanEnv = 0;
        for (let b = 0; b < N; b++) meanEnv += env[b];
        meanEnv /= N;
        for (let b = 0; b < N; b++) {
          shown[b] = Math.max(0, Math.min(1, env[b] * 0.55 + (env[b] - meanEnv) * 0.6 + 0.10));
          hum[b] = Math.min(1, envSlow[b] * tonal[b] * 2.5);
        }
        warm += ((env[0] + env[1]) * 0.5 * (1 - f.quiet) - warm) * (1 - Math.exp(-dt / 1.0));
        this.warm = warm;
      },
    };
  };
})();
