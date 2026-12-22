/* ORPHIC — which notes are sounding, and which were just struck (used by band-analysis.js).
 *
 * Works from the PEAKS of the spectrum. One FFT bin is wider than a semitone below
 * ~200 Hz, so adding up bins smears a note over its neighbours; the exact top of a
 * peak, found between bins, lands within a few cents. Overtones that would read as
 * other notes (the 3rd harmonic is a fifth up, the 5th a major third) are discounted.
 *
 *   chroma[12]     0..1  how present each pitch class is (C = 0), loudest = 1
 *   noteOnset[12]  0..1  strength, for exactly one frame, when that note is struck
 */
(function () {
  'use strict';
  const M = window.ORPHIC = window.ORPHIC || {};

  const LOW = 100, HIGH = 2600; // Hz: below, notes blur together; above, it is mostly overtones
  const STEP = 1 / 60;          // s: work on a steady clock, whatever the display does
  const STAND = 12;             // byte steps (~3.3 dB) a peak must stand above its surroundings
  const OVERTONE = 0.7;          // the n-th overtone of a note is about this / n as strong
  const POWER = 0.7;            // how much louder notes outrank quieter ones
  const FADE = 900;             // Hz: notes above this count less, overtones outnumber them there
  const RISE = 2.0;             // a struck note grows by this factor...
  const BACK = [0.05, 0.14];    // ...over what it was this long ago (s)
  const AUDIBLE = 0.5;          // ...and ends up at least this present
  const REFR = 0.14;            // s before the same note may be struck again

  M.makeNotes = function () {
    const chroma = new Float32Array(12), noteOnset = new Float32Array(12), raw = new Float64Array(12);
    const since = new Float32Array(12).fill(1), past = [];
    let owed = 0, clock = 0, loudest = 0;

    return {
      chroma, noteOnset,
      update(dt, fd, binHz) {
        noteOnset.fill(0);
        owed += dt; clock += dt;
        if (owed < STEP * 0.9) return;
        const step = owed; owed = 0;

        // ---- peaks: exact frequency and amplitude ----
        const peaks = [], a = Math.max(8, Math.floor(LOW / binHz)), z = Math.min(fd.length - 9, Math.ceil(HIGH / binHz));
        for (let i = a; i <= z; i++) {
          const v = fd[i], l = fd[i - 1], r = fd[i + 1];
          if (v < 40 || v < l || v <= r) continue;
          const around = (fd[i - 6] + fd[i - 5] + fd[i - 4] + fd[i + 4] + fd[i + 5] + fd[i + 6]) / 6;
          if (v - around < STAND) continue;
          const curve = l - 2 * v + r, off = curve < 0 ? 0.5 * (l - r) / curve : 0;
          const top = v - 0.25 * (l - r) * off;
          peaks.push({ hz: (i + off) * binHz, amp: Math.pow(10, top * (70 / 255) / 20) });
        }
        // ---- take away what the overtones of lower notes would explain ----
        raw.fill(0);
        for (const p of peaks) {
          let overtone = 0;
          for (const q of peaks) {
            if (q.hz >= p.hz * 0.4) break; // (peaks run from low to high)
            const n = Math.round(p.hz / q.hz);
            if (n < 10 && (n & (n - 1)) && Math.abs(p.hz / q.hz / n - 1) < 0.012) overtone = Math.max(overtone, q.amp * OVERTONE / n);
          }
          const own = p.amp - overtone;
          if (own < p.amp * 0.05) continue;
          const semis = 69 + 12 * Math.log2(p.hz / 440), near = Math.round(semis), miss = semis - near;
          // (high notes count less: up there, overtones outnumber notes)
          raw[((near % 12) + 12) % 12] += Math.pow(own, POWER) * Math.exp(-miss * miss * 8) * Math.min(1, FADE / p.hz);
        }
        // ---- presence, relative to the loudest note of the moment ----
        let max = 0;
        for (let n = 0; n < 12; n++) max = Math.max(max, raw[n]);
        loudest = Math.max(max, loudest * Math.pow(0.5, step / 1.5));
        const up = 1 - Math.exp(-step / 0.05), down = 1 - Math.exp(-step / 0.4);
        for (let n = 0; n < 12; n++) {
          const want = max > 1e-6 ? raw[n] / max : 0;
          chroma[n] += (want - chroma[n]) * (want > chroma[n] ? up : down);
          since[n] += step;
          let before = 0, seen = false;
          for (const h of past) {
            const age = clock - h.t;
            if (age >= BACK[0] && age <= BACK[1]) { before = Math.max(before, h.v[n]); seen = true; }
          }
          const now = raw[n];
          if (!seen || since[n] < REFR || now < loudest * AUDIBLE || now < before * RISE) continue;
          since[n] = 0;
          noteOnset[n] = Math.min(1, 0.4 + 0.6 * now / loudest);
        }
        past.push({ t: clock, v: Float64Array.from(raw) });
        while (past.length && clock - past[0].t > BACK[1] + 0.05) past.shift();
      },
    };
  };
})();
