/* ORPHIC — hits per frequency band (used by band-analysis.js).
 *
 * Answers "which parts of the spectrum just got struck, and how hard?" for any
 * sound: a hi-hat, a piano note, a guitar strum, a spoken "t". Runs on the drum
 * detector's fixed 2 ms audio clock, so the display's refresh rate cannot change
 * the answer, and hears a hit 10-25 ms after it starts.
 *
 * One hit usually touches several bands, each a few ms apart. They are gathered
 * and reported TOGETHER, once, so a scene can tell a snare (many bands) from a
 * hat (the top ones) in a single frame.
 */
(function () {
  'use strict';
  const M = window.ORPHIC = window.ORPHIC || {};

  const WINDOW = [10, 8, 6, 5, 4, 3, 3, 3]; // hops averaged per band: low notes need a full cycle
  const BACK = 50;       // hops: a hit must beat the band's loudest moment since this long ago...
  const GAP = 6;         // ...until this many hops (plus the window) ago
  const RISE = 5;        // dB it must beat it by
  const JOIN = 3.5;      // dB that is enough for a band to belong to a hit another band started
  const FULL_RISE = 18;  // dB rise that counts as full strength
  const GATHER = 7;      // hops to wait for the other bands
  const REFR = 35;       // hops before the same band may fire again
  const NEAR = 24;       // dB: ignore anything this far below the band's own recent peak
  const LEVEL_T = 3;     // s, half-life of that peak
  const LEAK = 2.5;      // a band must hold this many times what its neighbours spill into it
  const FLOOR = -78;     // dB: nothing quieter is an event

  /** hop: seconds between calls to push(). */
  M.makeOnsets = function (edges, hop) {
    const B = edges.length - 1, HOPS = BACK + 32;
    const state = new Float64Array(4 * B), pow = new Float64Array(HOPS * B), db = new Float64Array(HOPS * B).fill(-120);
    const peak = new Float64Array(B).fill(-120), since = new Int32Array(B).fill(REFR), found = new Float64Array(B), top = new Float64Array(B).fill(-120), mean = new Float64Array(B);
    const kPeak = 6.02 * hop / LEVEL_T; // dB lost per hop
    let idx = 0, open = -1;

    // how much of a tone in the middle of band j gets through band b's gentle filters
    const spill = new Float64Array(B * B);
    for (let b = 0; b < B; b++) for (let j = 0; j < B; j++) {
      const f = Math.sqrt(edges[j] * edges[j + 1]), h = (f / edges[b]) ** 2, l = (f / edges[b + 1]) ** 2;
      if (j !== b) spill[b * B + j] = (h / (1 + h)) ** 2 / (1 + l) ** 2;
    }

    return {
      /** strength per band of the hit that completed during the latest push, else 0 */
      out: new Float32Array(B),
      /** The next n samples of td. True when a hit completed. */
      push(td, from, n, sr) {
        for (let b = 0; b < B; b++) {
          const kh = 1 - Math.exp(-2 * Math.PI * edges[b] / sr), kt = 1 - Math.exp(-2 * Math.PI * Math.min(edges[b + 1], sr * 0.45) / sr);
          let h1 = state[4 * b], h2 = state[4 * b + 1], t1 = state[4 * b + 2], t2 = state[4 * b + 3], sum = 0;
          for (let i = Math.max(0, from); i < from + n; i++) { // two-pole high-pass, two-pole low-pass
            h1 += (td[i] - h1) * kh; const x = td[i] - h1;
            h2 += (x - h2) * kh;
            t1 += (x - h2 - t1) * kt;
            t2 += (t1 - t2) * kt;
            sum += t2 * t2;
          }
          state[4 * b] = h1; state[4 * b + 1] = h2; state[4 * b + 2] = t1; state[4 * b + 3] = t2;
          pow[idx * B + b] = sum / n;
          let m = 0;
          for (let k = 0; k < WINDOW[b]; k++) m += pow[((idx - k + HOPS) % HOPS) * B + b];
          mean[b] = m / WINDOW[b];
        }
        let started = false;
        for (let b = 0; b < B; b++) {
          const now = 10 * Math.log10(mean[b] + 1e-12);
          db[idx * B + b] = now;
          peak[b] = Math.max(now, peak[b] - kPeak);
          since[b]++;
          let leaked = 0, before = -120;
          for (let j = 0; j < B; j++) leaked += mean[j] * spill[b * B + j];
          for (let k = GAP + WINDOW[b]; k <= BACK; k++) before = Math.max(before, db[((idx - k + HOPS) % HOPS) * B + b]);
          const rise = now - before;
          if (since[b] < REFR || now < FLOOR || now < peak[b] - NEAR || mean[b] < leaked * LEAK || rise < JOIN) continue;
          found[b] = Math.max(found[b], rise); top[b] = Math.max(top[b], now);
          if (rise >= RISE) started = true;
        }
        idx = (idx + 1) % HOPS;
        if (started && open < 0) open = 0;
        if (open < 0) { found.fill(0); top.fill(-120); return false; }
        if (++open < GATHER) return false;
        for (let b = 0; b < B; b++) {
          // how sharply it rose. Between two equal ones, the band the sound really sits in wins
          const side = Math.max(b ? found[b - 1] && top[b - 1] : 0, b < B - 1 ? found[b + 1] && top[b + 1] : 0) - top[b];
          this.out[b] = found[b] ? Math.max(0.35, Math.min(1, 0.35 + 0.65 * (found[b] - JOIN) / (FULL_RISE - JOIN)) - Math.max(0, Math.min(0.1, (side - 4) / 80))) : 0;
        }
        for (let b = 0; b < B; b++) {
          if (found[b]) since[b] = 0;
          top[b] = -120;
        }
        found.fill(0); open = -1;
        return true;
      },
    };
  };
})();
