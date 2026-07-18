/* ORPHIC — shared per-band audio MEASUREMENT engine (audio.bands).
 *
 * This layer is deliberately UNOPINIONATED: it reports what the sound is
 * doing, per frequency band, as neutral data. It makes no visual decisions —
 * no "accents", no "a kick drives these circles", no ducking, no display
 * curves. Each scene reads these measurements and decides what they MEAN.
 * (If a scene needs a measurement not here, add it here as neutral data —
 * keep interpretation in the scene.)
 *
 * Eight log-spaced bands, edges below (band 0 = sub/kick … 7 = air). Per
 * frame, per band b:
 *   energy[b]   0..1  raw band level (unnormalised; bass-dominated, honest)
 *   env[b]      0..1  auto-gained level, fast attack / slow release — "how
 *                     active is this band now" with treble as legible as bass
 *   envSlow[b]  0..1  auto-gained level, groove-speed — the musical line
 *   onset[b]    0..1  transient strength this frame: band-limited spectral
 *                     flux vs a drift-proof reference with an ABSOLUTE floor,
 *                     so a quiet band never reports a transient on a leaked
 *                     crumb of a loud sound elsewhere. Reports on EVERY band a
 *                     transient touches — de-confliction/ownership is a scene
 *                     decision, not ours.
 *   tonal[b]    0..1  tonality (0 noisy → 1 pure tone), from spectral flatness
 * Scalar:
 *   lowTransient 0..1 low-latency TIME-DOMAIN low-frequency (kick) transient
 *                     strength this frame, 0 when none. Time-domain because the
 *                     FFT path is ~80ms late on kicks; validated event-for-
 *                     event against PCM ground truth across genres.
 *   lowRms, lowRef    the detector's raw envelope and its trailing reference
 *                     (exposed for the band-scope debug view)
 *
 * Auto-gain = each band scored against its own ~3s running average, so every
 * band's dynamics are comparable regardless of the spectrum's tilt. Absolute
 * floors anchor the relative measures so nothing is invented out of silence.
 */
(function () {
  'use strict';
  const M = window.ORPHIC;

  const N = 8;
  const EDGES = [30, 90, 180, 350, 700, 1400, 3000, 6000, 12000];
  // envelope release per band (s): low bands linger, air snaps back
  const REL = [0.42, 0.38, 0.32, 0.26, 0.20, 0.16, 0.12, 0.10];
  const FLUX_ABS = 0.006, KICK_ABS = 0.020;

  M.BandAnalysis = function () {
    const energy = new Float32Array(N);
    const avg = new Float32Array(N).fill(0.15);
    const env = new Float32Array(N), envSlow = new Float32Array(N);
    const onset = new Float32Array(N), tonal = new Float32Array(N);
    const fluxMed = new Float32Array(N).fill(0.01);
    let prevSpec = null, binOf = null, binN = null;
    let kickRef = 0.01, kickRefr = 0, prevBassFast = 0;

    return {
      N, EDGES, energy, env, envSlow, onset, tonal,
      lowTransient: 0, lowRms: 0, lowRef: 0,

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

        // ---- time-domain low-frequency transient (kick) measurement ----
        this.lowTransient = 0;
        kickRefr -= dt;
        if (td && td.length >= 2048) {
          const ka = 1 - Math.exp(-2 * Math.PI * 150 / sr);
          const RMSW = Math.round(sr * 0.02);
          const L = 2048, o = td.length - L;
          const sub = Math.max(1, Math.round(sr * 0.0042));
          let lp = 0, lp2 = 0, run = 0, best = 0;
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
          this.lowRms = best; this.lowRef = kickRef;
          const bar = Math.max(kickRef * 1.6, KICK_ABS);
          if (kickRefr <= 0 && best > bar) {
            kickRefr = 0.11;
            this.lowTransient = Math.min(1, Math.max(0.4, 0.45 + 0.5 * Math.log2(best / bar)));
          }
          const tail = Math.sqrt(Math.max(0, ring[L - 1] - ring[L - 1 - RMSW]) / RMSW);
          kickRef += (tail - kickRef) * (1 - Math.exp(-dt / 0.8));
          kickRef = Math.max(0.004, kickRef);
        }
        // fallback for synthetic/driver audio (steady sines carry no
        // transients): a bassFast level-crossing stands in as a low transient
        if (kickRefr <= 0 && prevBassFast < 0.55 && f.bassFast >= 0.55) {
          kickRefr = 0.11;
          this.lowTransient = Math.min(1, 0.55 + f.bassFast * 0.45);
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

        const kSlowA = 1 - Math.exp(-dt / 0.35), kSlowR = 1 - Math.exp(-dt / 0.70);
        const kA = 1 - Math.exp(-dt / 0.010);
        const kTonal = 1 - Math.exp(-dt / 0.40), kAvg = 1 - Math.exp(-dt / 3.0);

        for (let b = 0; b < N; b++) {
          const n = Math.max(1, binN[b]);
          energy[b] = sum[b] / (n * 255);
          avg[b] += (energy[b] - avg[b]) * kAvg;
          // auto-gain: neutral linear map, band's own average → ~0.5
          const g = Math.min(1, (energy[b] / Math.max(avg[b], 0.02)) * 0.5)
                    * Math.min(1, energy[b] / 0.02);
          env[b] += (g - env[b]) * (g > env[b] ? kA : 1 - Math.exp(-dt / REL[b]));
          envSlow[b] += (g - envSlow[b]) * (g > envSlow[b] ? kSlowA : kSlowR);
          // tonality from spectral flatness (geo/arith mean of linear power)
          const flat = Math.exp(logSum[b] / n) / Math.max(1e-6, linSum[b] / n);
          tonal[b] += (Math.max(0, Math.min(1, (0.85 - flat) / 0.35)) - tonal[b]) * kTonal;
          // onset: flux above a drift-proof, absolutely-floored reference,
          // mapped to 0..1 (ratio 1 = at floor → 0, ratio 3 = strong → 1)
          const fx = flux[b] / (n * 255);
          const ratio = fx / Math.max(fluxMed[b] * 2.0, FLUX_ABS);
          onset[b] = Math.min(1, Math.max(0, (ratio - 1.0) * 0.5));
          fluxMed[b] += (fx > fluxMed[b] ? 1 : -1) * fluxMed[b] * 0.006;
          fluxMed[b] = Math.max(0.0005, fluxMed[b]);
        }
      },
    };
  };
})();
