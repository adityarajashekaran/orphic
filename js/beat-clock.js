/* ORPHIC — tempo and beat position, from hits that were actually heard (used by
 * band-analysis.js). It PREDICTS: use it for slow, tempo-locked ornament, and the
 * hits themselves (lowTransient, snareTransient, onset) for anything that must land.
 *
 *   bpm        0 until a tempo is found
 *   beatPhase  0..1 from one beat to the next
 *   beatConf   0..1 how strongly recent hits agree with it
 *   beat       1 on the frame a beat is predicted, then a quick decay
 */
(function () {
  'use strict';
  const M = window.ORPHIC = window.ORPHIC || {};

  const RATE = 100;          // the hit history is kept on a 100 Hz grid...
  const MEMORY = 8;          // ...this many seconds long
  const EVERY = 0.5;         // s between tempo estimates
  const SLOW = 65, FAST = 185; // bpm considered
  const USUAL = 118, SPREAD = 0.75; // people tap near this; octaves away it takes more evidence
  const HOLD = 1.15;         // a new tempo must score this much better to replace the current one...
  const PATIENCE = 4;        // ...this many estimates running

  M.makeBeatClock = function () {
    const LEN = MEMORY * RATE, all = new Float32Array(LEN), drums = new Float32Array(LEN);
    let head = 0, owed = 0, timer = 0, period = 0, phase = 0, steer = 0, sinceBeat = 9, doubt = 0, kicks = 0, snares = 0;
    const out = { bpm: 0, beatPhase: 0, beatConf: 0, beat: 0 };
    const look = (a, back) => a[(head - 1 - back + 2 * LEN) % LEN];

    /** how well hits repeat every `lag` grid steps (fractional), over the memory */
    function repeats(a, lag, energy) {
      const n = Math.floor(LEN - lag - 2);
      if (n < LEN * 0.25) return 0;
      const whole = Math.floor(lag), part = lag - whole;
      let s = 0;
      for (let i = 0; i < n; i++) {
        const v = look(a, i);
        if (v) s += v * (look(a, i + whole) * (1 - part) + look(a, i + whole + 1) * part);
      }
      return s / energy * LEN / n;
    }
    function score(lag, eAll, eDrums) {
      const r = (a, e) => (repeats(a, lag, e) + 0.6 * repeats(a, 2 * lag, e) + 0.4 * repeats(a, 4 * lag, e)) / 2;
      const prior = Math.log2(60 * RATE / lag / USUAL) / SPREAD;
      const heard = eDrums > 1 ? 0.5 * r(all, eAll) + 0.5 * r(drums, eDrums) : r(all, eAll);
      return heard * Math.exp(-0.5 * prior * prior);
    }
    function estimate() {
      let eAll = 1e-6, eDrums = 1e-6;
      for (let i = 0; i < LEN; i++) { eAll += all[i] * all[i]; eDrums += drums[i] * drums[i]; }
      if (eAll < 1) { out.beatConf *= 0.7; if (out.beatConf < 0.05) { period = 0; out.bpm = 0; } return; }
      const a = 60 * RATE / FAST, z = 60 * RATE / SLOW;
      let best = 0, bestLag = 0;
      for (let lag = a; lag <= z; lag += 0.5) { const s = score(lag, eAll, eDrums); if (s > best) { best = s; bestLag = lag; } }
      for (let d = 0.25; d > 0.03; d /= 2) for (const l of [bestLag - d, bestLag + d]) { const s = score(l, eAll, eDrums); if (s > best) { best = s; bestLag = l; } }
      if (!bestLag || best < 0.08) { out.beatConf *= 0.8; return; }
      const now = period * RATE, held = period ? score(now, eAll, eDrums) : 0;
      if (period && Math.abs(bestLag / now - 1) < 0.04) { period += (bestLag / RATE - period) * 0.4; doubt = 0; }
      else if (!period || (best > held * HOLD && ++doubt >= PATIENCE)) { period = bestLag / RATE; doubt = 0; align(1); }
      else if (best <= held * HOLD) doubt = 0;
      out.bpm = 60 / period;
      out.beatConf += (Math.min(1, best * 1.6) - out.beatConf) * 0.5;
      align(0.35);
    }
    /** move the beat towards where the hits really fall */
    function align(amount) {
      const lag = period * RATE, bins = 24, sum = new Float32Array(bins);
      for (let i = 0; i < LEN; i++) {
        const v = look(all, i) * 0.4 + look(drums, i);
        if (v) sum[Math.floor((((-i / lag) % 1) + 1) % 1 * bins) % bins] += v * Math.exp(-i / LEN); // recent hits count most
      }
      let top = 0;
      const at = b => sum[(b + bins) % bins] + 0.6 * (sum[(b + 1) % bins] + sum[(b - 1 + bins) % bins]);
      for (let b = 1; b < bins; b++) if (at(b) > at(top)) top = b;
      const l = sum[(top - 1 + bins) % bins], c = sum[top], r = sum[(top + 1) % bins];
      const hits = (top + 0.5 + (r - l) / (l + c + r + 1e-6)) / bins; // where hits fall, counted from now
      let off = (1 - hits) - phase; // the phase now, if hits are to fall on 0
      off -= Math.round(off);
      if (amount === 1) { phase = (phase + off + 1) % 1; steer = 0; }
      else steer = off * amount; // eased in by update(): a jump could skip a beat, or double it
    }

    return {
      out,
      /** hits this frame: `kick` and `snare` strengths, and the strongest hit of any kind */
      update(dt, kick, snare, any, quiet) {
        kicks = Math.max(kicks, kick); snares = Math.max(snares, snare);
        let pending = any;
        owed += dt * RATE;
        while (owed >= 1) {
          owed--;
          const d = Math.max(kicks, snares); kicks = snares = 0;
          all[head] = pending; drums[head] = d; pending = 0;
          // a hit is never exactly on the grid: let it reach its neighbours
          if (all[head] || d) for (let k = 1; k <= 3; k++) {
            const w = Math.exp(-k * k / 5), i = (head - k + LEN) % LEN;
            all[i] = Math.max(all[i], all[head] * w); drums[i] = Math.max(drums[i], d * w);
          }
          head = (head + 1) % LEN;
        }
        timer += dt;
        if (timer >= EVERY) { timer = 0; estimate(); }
        out.beat *= Math.pow(0.5, dt / 0.09);
        if (period && !quiet) {
          sinceBeat += dt;
          const most = 0.4 * dt / period, turn = Math.max(-most, Math.min(most, steer)); // (always forwards)
          steer -= turn;
          phase += dt / period + turn;
          if (phase >= 1) { phase -= Math.floor(phase); if (sinceBeat > period * 0.5) { out.beat = 1; sinceBeat = 0; } }
          out.beatPhase = phase;
        }
      },
    };
  };
})();
