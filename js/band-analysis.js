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
 *   lowTransient 0..1 low-latency TIME-DOMAIN kick strength, non-zero for
 *                     exactly ONE frame per event, usually 20-50ms after it
 *                     starts. A sudden low hit is nominated here and judged by
 *                     a small learned model (kick-model.js), so bass notes,
 *                     wobbles and snares are meant to stay out. The song's own
 *                     kick level is learned as it plays: ~0.92 is "a normal kick
 *                     here" in any mix, and a hit the model doubts reports less.
 *                     Time-domain because the FFT path is ~80ms late on kicks,
 *                     and evaluated on a fixed 2ms audio clock so refresh rate
 *                     cannot change the result.
 *                     Below 0.4 = a SOFT kick: far weaker than this song's main
 *                     ones, the in-between hits people don't tap along to.
 *   snareTransient 0..1 the same for snares and claps: one frame per hit, own
 *                     model, also on the time-domain clock. A drum that is kick
 *                     AND snare can report both, a few ms apart.
 *   lift         0..1 where this passage sits in the song: 0 = its thinnest, 1 =
 *                     its fullest, 0.5 = the middle, or nothing to compare yet.
 *                     Holds through a whole chorus, where env settles back to
 *                     ~0.5 within seconds. Moves over a second or two, so it is
 *                     for moods, never for hits.
 *   lowRms, lowRef    the detector's raw envelope (this frame's peak) and its
 *                     trailing reference (exposed for the band-scope view)
 *
 * Tests: `npm run test:audio` (known signals), and on real songs
 * tools/validate-band-analysis.cjs. Both run THIS file, not a copy.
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
  const FLUX_ABS = 0.006;

  // ---- low transient (kick) detector, all times in seconds ----
  const LOW_HOP = 0.002;     // envelope grid: detection runs per hop, not per frame
  const LOW_RMS = 0.020;     // envelope window — one full cycle at 50 Hz
  const LOW_WARM = 0.008;    // lets the 150 Hz low-pass settle first, when there's room
  const LOW_ABS = 0.008;     // absolute floor: nothing quieter is an event
  const LOW_OVER = 1.25;     // must stand this far above the trailing reference...
  const LOW_RISE = 1.2;      // ...AND this far above the LOUDEST moment
  const LOW_BACK_T = 0.100;  //    from this long ago...
  const LOW_GAP_T = 0.024;   //    until this long ago (leaves room for the attack)
  const LOW_SUDDEN = 1.5;    // ...and climbing this many times faster than just before
  // second way in, for a kick landing while the last one still booms: its
  // ATTACK (knock, ~150-400 Hz) stands out even when the low end is already full
  const ATK_RMS = 0.010;     // attack envelope window
  const ATK_RISE = 1.3;      // attack must beat its own recent loudest by this...
  const ATK_BACK_T = 0.060;  //    from this long ago...
  const ATK_GAP_T = 0.036;   //    until this long ago; an attack stays valid this long,
                             //    because a sweeping kick knocks first and booms after
  const ATK_SHARE = 0.25;    // ...and be a real part of the low end, not a stray tick
  const ATK_MOST = 1.3;      // ...but not all of it: a kick has a body underneath
  const ATK_LIFT = 1.1;      // ...while the low end itself lifts from its recent dip
  const LOW_REFR = 0.065;    // ~15 events/s ceiling: fast rolls (85ms apart) fit
  // The triggers above only nominate. Whether an event IS a kick is decided by two
  // small networks in kick-model.js: one 10 ms in, which may only say yes when it is
  // sure, and one 24 ms in, which settles the rest.
  const SURE = 2.5;          // early score that fires at once
  const LIKELY = 0.3;        // late score that counts as a kick...
  const CERTAIN = 1.8;       // ...and the score where it punches at full strength
  // Soft kicks: compared with this song's usual kick, both the knock and the body are weak
  const SOFT = 0.75;         // ...under this share of it
  const SOFT_OUT = 0.3;      // reported strength (a main kick never goes below 0.4)
  // snares and claps
  const SNARE_RISE = 1.3;    // nominate when the crack (400 Hz-6 kHz) beats its recent loudest by this
  const SNARE_WEAK = 1.10;   // ...or, under busy vocals, by only this: but a clear one restarts it
  const SNARE_FLOOR = 0.03;  // ...and is at least this share of the song's loudness
  const SNARE_LIKELY = 0.4;  // late score that counts as a snare
  const SNARE_REFR = 0.080;  // no two snares closer than this
  // a hard guitar strum can sound like a snare. With no beat going, it probably is one
  const SNARE_ALONE = 3;     // late score needed then
  const BEAT_T = 4;          // s; a beat is going if there was a sure drum within this
  const SNARE_HALF_T = 1.5;  // s, half-life of the loudness snares are judged against
  const KICK_LEARN = 0.3;    // how far each kick moves the song's learned kick level
  // how fast the memory of the song's loudness fades. Longer (30 s) judged a quiet
  // section against the loud one before it, and threw out its clearest drums
  const MIX_HALF_T = 3;      // s, half-life
  const QUIET_T = 1.0;       // silence this long = a new song: forget it
  const RETRY_T = 0.008;     // after a rejected event, listen again this soon
  const LOW_REF_T = 0.8;     // trailing reference time constant

  /** How many samples arrived since the last frame, measured from the audio
   * itself: find the previous window's last samples inside the new window.
   * Frame time is only an estimate — capture delivers audio in ~10ms bursts, so
   * trusting dt would skip or repeat slivers of sound, which look like jumps.
   * Falls back to the estimate in silence, after a stall longer than the
   * window, or for synthetic audio that isn't a continuous stream. */
  function makeSampleClock() {
    const TAIL = 32, tail = new Float32Array(TAIL);
    return function (td, expected) {
      const L = td.length;
      let live = false, best = -1;
      for (let j = 0; j < TAIL; j++) if (tail[j] !== 0) { live = true; break; }
      if (live) {
        for (let d = 0; d <= L - TAIL; d++) {
          const o = L - TAIL - d;
          let j = 0;
          while (j < TAIL && td[o + j] === tail[j]) j++;
          if (j === TAIL && (best < 0 || Math.abs(d - expected) < Math.abs(best - expected))) best = d;
        }
      }
      for (let j = 0; j < TAIL; j++) tail[j] = td[L - TAIL + j];
      return best >= 0 ? best : expected;
    };
  }

  /** What an event sounds like: the energy in eight bands, just before it and as
   * it unfolds, relative to how loud the song is. Runs on every new sample with
   * its own filters, as sub bass needs a longer memory than one frame of audio. */
  function makeKickEar() {
    const { edges, early, late, snare } = M.KICK_MODEL;
    const B = edges.length - 1, HOPS = 64;
    const power = new Float64Array(HOPS * B), state = new Float64Array(4 * B), sum = new Float64Array(B);
    let idx = 0;
    /** power in bands lo..hi, `back` hops ago */
    const at = (back, lo, hi) => {
      let p = 0;
      for (let b = lo, h = (idx - 1 - back + 2 * HOPS) % HOPS; b <= hi; b++) p += power[h * B + b];
      return p;
    };
    /** score (> 0: more likely this drum than not), `since` hops into the event */
    function score(net, since, level) {
      let total = net.c;
      const x = [], floor = (level * 0.003) ** 2;
      for (const [from, to] of net.bins) { // hops relative to the trigger
        for (let b = 0; b < B; b++) {
          let p = 0;
          for (let h = from + 1; h <= to; h++) p += power[((idx - 1 - since + h + 2 * HOPS) % HOPS) * B + b];
          x.push(0.5 * Math.log(Math.max(p / (to - from), 1e-10) + floor) - Math.log(level + 1e-4));
        }
      }
      for (let n = 0; n < net.w.length; n++) {
        let a = net.b[n];
        for (let i = 0; i < x.length; i++) a += net.w[n][i] * x[i];
        total += net.v[n] * Math.tanh(a);
      }
      return total;
    }
    return {
      earlyAt: early.at, lateAt: late.at,
      push(td, from, n, sr) {
        sum.fill(0);
        for (let b = 0; b < B; b++) {
          const kh = 1 - Math.exp(-2 * Math.PI * edges[b] / sr), kt = 1 - Math.exp(-2 * Math.PI * edges[b + 1] / sr);
          let [h1, h2, t1, t2] = state.subarray(4 * b, 4 * b + 4);
          for (let i = Math.max(0, from); i < from + n; i++) { // two-pole high-pass, two-pole low-pass
            h1 += (td[i] - h1) * kh; const x = td[i] - h1;
            h2 += (x - h2) * kh;
            t1 += (x - h2 - t1) * kt;
            t2 += (t1 - t2) * kt;
            sum[b] += t2 * t2;
          }
          state[4 * b] = h1; state[4 * b + 1] = h2; state[4 * b + 2] = t1; state[4 * b + 3] = t2;
          power[idx * B + b] = sum[b] / n;
        }
        idx = (idx + 1) % HOPS;
      },
      early: (since, level) => score(early, since, level),
      late: (since, level) => score(late, since, level),
      at, snare: { earlyAt: snare.early.at, lateAt: snare.late.at,
        early: (since, level) => score(snare.early, since, level),
        late: (since, level) => score(snare.late, since, level) },
      /** what a hit added to bands lo..hi: its loudest hop, less what already sounded */
      added(since, lo, hi) {
        let top = 0, was = 0;
        for (let b = 0; b <= since + 10; b++) top = Math.max(top, at(b, lo, hi));
        for (let b = since + 11; b <= since + 40; b++) was += at(b, lo, hi) / 30;
        return Math.sqrt(Math.max(1e-12, top - was));
      },
    };
  }

  /** A normal hit of this song lands near 0.92, however loud the song. A quieter
   * one still punches; only doubt about what it is makes it weaker. */
  function strength(size, usual, doubt) {
    const s = 0.92 + 0.35 * Math.log(size / (usual || size));
    return Math.max(0.4, Math.min(1, Math.max(0.8, s)) * (1 - 0.3 * doubt));
  }

  /** Snares and claps: nominated by a sudden crack, judged by the same kind of
   * model as kicks. Shares the kick detector's ear, one step per hop. */
  function makeSnareDetector(ear) {
    const BACK = 30, GAP = 5, crackHist = new Float32Array(BACK + 1);
    const REFR = Math.round(SNARE_REFR / LOW_HOP), { earlyAt, lateAt } = ear.snare;
    const kMix = Math.pow(0.5, LOW_HOP / SNARE_HALF_T), QUIET_HOPS = Math.round(QUIET_T / LOW_HOP);
    const BEAT_HOPS = Math.round(BEAT_T / LOW_HOP);
    let idx = 0, since = REFR, fired = false, weak = false, level = 0, usual = 0, peak = 0, hush = 0;
    let sinceDrum = Infinity; // hops since the latest sure drum
    const heardDrum = () => { sinceDrum = 0; };
    function step() {
      sinceDrum++;
      let crack = 0, all = 0;
      for (let b = 0; b < 3; b++) crack += ear.at(b, 4, 6) / 3;
      for (let b = 0; b < 10; b++) all += ear.at(b, 0, 7) / 10;
      crack = Math.sqrt(crack); all = Math.sqrt(all);
      level = Math.max(all, level * kMix);
      hush = all < 0.002 ? hush + 1 : 0;
      if (hush > QUIET_HOPS) { level = usual = 0; sinceDrum = Infinity; }
      let before = 0; // loudest crack from BACK to GAP hops ago
      for (let b = GAP; b <= BACK; b++) before = Math.max(before, crackHist[(idx - b + 2 * (BACK + 1)) % (BACK + 1)]);
      crackHist[idx] = crack; idx = (idx + 1) % (BACK + 1);
      since++;
      const heard = crack > 0.002 && crack > level * SNARE_FLOOR;
      const clear = heard && crack > before * SNARE_RISE;
      if (since <= lateAt && !(weak && !fired && clear)) {
        peak = Math.max(peak, crack);
        let out = 0;
        if (since === earlyAt && ear.snare.early(since, level) > SURE) {
          fired = true; out = strength(peak, usual, 0); heardDrum();
        }
        if (since === lateAt) {
          if (!fired) {
            const z = ear.snare.late(since, level);
            fired = z > (sinceDrum <= BEAT_HOPS ? SNARE_LIKELY : SNARE_ALONE);
            if (z > SNARE_ALONE) heardDrum();
            if (fired) out = strength(peak, usual, Math.max(0, (CERTAIN - z) / (CERTAIN - SNARE_LIKELY)));
          }
          if (fired) usual += (peak - usual) * (usual ? KICK_LEARN : 1);
          else since = REFR; // listen again at once
        }
        return out;
      }
      if (clear ? since >= REFR || (weak && !fired) : heard && since >= REFR && crack > before * SNARE_WEAK) {
        since = 0; peak = crack; fired = false; weak = !clear;
      }
      return 0;
    }
    return { step, heardDrum };
  }

  /** Low-frequency transient detector.
   *
   * Each frame it walks the audio that arrived since the last one in fixed 2ms
   * hops, so 30, 60 and 120fps displays all examine the same envelope. Two cheap
   * tests nominate an event, and are deliberately generous:
   *   - JUMPED: the low end suddenly beats its own recent loudest moment, which
   *     a held note never can, but a kick on top of held bass does;
   *   - STRUCK: a fresh knock, higher-pitched than any boom, for a second kick
   *     landing while the first still rings.
   * The kick ear then decides whether it really was a kick. */
  function makeLowDetector() {
    const BACK_HOPS = Math.round(LOW_BACK_T / LOW_HOP);
    const GAP_HOPS = Math.round(LOW_GAP_T / LOW_HOP);
    const REFR_HOPS = Math.round(LOW_REFR / LOW_HOP);
    const kRef = 1 - Math.exp(-LOW_HOP / LOW_REF_T);
    const ATK_HOPS = Math.round(ATK_BACK_T / LOW_HOP);
    const ATK_GAP = Math.round(ATK_GAP_T / LOW_HOP);
    const hist = new Float32Array(BACK_HOPS); // ring: the last LOW_BACK_T of envelope
    const atkHist = new Float32Array(BACK_HOPS); // same, for the attack band
    let histIdx = 0, owed = 0, ref = 0.01;
    let since = REFR_HOPS;         // hops since the last event's attack
    const ear = makeKickEar(), snares = makeSnareDetector(ear);
    let peak = 0, earlyPeak = 0, fired = false; // the event being judged
    let earlyLevel = 0, lateLevel = 0; // how big this song's kicks are at each judgement
    let mixLevel = 0, hush = 0;        // how loud the song is
    let knockLevel = 0, bodyLevel = 0; // what its main kicks add above and below 110 Hz
    const kMix = Math.pow(0.5, LOW_HOP / MIX_HALF_T);
    const QUIET_HOPS = Math.round(QUIET_T / LOW_HOP), RETRY_HOPS = Math.round(RETRY_T / LOW_HOP);
    const arrived = makeSampleClock();
    let cum = null, atkCum = null, mixCum = null; // running energy per band

    /** Advance one hop; returns the strength if an event completes on it. */
    function step(e, atk, mix) {
      // histIdx is the oldest entry; stop GAP_HOPS short of the newest
      let before = 0;
      for (let i = 0; i < BACK_HOPS - GAP_HOPS; i++) {
        const h = hist[(histIdx + i) % BACK_HOPS];
        if (h > before) before = h;
      }
      const at = back => (histIdx + BACK_HOPS - back) % BACK_HOPS;
      const near = hist[at(GAP_HOPS)], far = hist[at(2 * GAP_HOPS)]; // one and two gaps ago
      let atkBefore = 0, atkPeak = atk, dip = Infinity;
      for (let i = ATK_GAP; i <= ATK_HOPS; i++) atkBefore = Math.max(atkBefore, atkHist[at(i)]);
      for (let i = 1; i < ATK_GAP; i++) atkPeak = Math.max(atkPeak, atkHist[at(i)]);
      for (let i = 1; i <= GAP_HOPS; i++) dip = Math.min(dip, hist[at(i)]);
      hist[histIdx] = e;
      atkHist[histIdx] = atk;
      histIdx = (histIdx + 1) % BACK_HOPS;
      since++;
      mixLevel = Math.max(mix, mixLevel * kMix);
      hush = mix < 0.002 ? hush + 1 : 0;
      if (hush > QUIET_HOPS) mixLevel = earlyLevel = lateLevel = knockLevel = bodyLevel = 0;
      let out = 0;
      if (since <= ear.lateAt) {
        // judged at fixed times into the attack: doing it whenever a frame
        // happened to land made it depend on the refresh rate
        if (e > peak) peak = e;
        if (since === ear.earlyAt) {
          earlyPeak = peak;
          // (one that looks soft so far waits for the closer look)
          fired = ear.early(since, mixLevel) > SURE && ear.added(since, 2, 3) >= SOFT * knockLevel;
          if (fired) out = strength(peak, earlyLevel, 0);
        }
        if (since === ear.lateAt) {
          if (!fired) {
            const z = ear.late(since, mixLevel);
            fired = z > LIKELY;
            if (fired) out = strength(peak, lateLevel, Math.max(0, (CERTAIN - z) / (CERTAIN - LIKELY)));
          }
          if (fired) {
            const knock = ear.added(since, 2, 3), body = ear.added(since, 0, 1);
            if (out && knock < SOFT * knockLevel && body < SOFT * bodyLevel) out = SOFT_OUT;
            // rises fast, sinks slowly: soft hits in between must not drag it down
            knockLevel += (knock - knockLevel) * (knock > knockLevel ? 0.5 : 0.15);
            bodyLevel += (body - bodyLevel) * (body > bodyLevel ? 0.5 : 0.15);
            earlyLevel += (earlyPeak - earlyLevel) * (earlyLevel ? KICK_LEARN : 1);
            lateLevel += (peak - lateLevel) * (lateLevel ? KICK_LEARN : 1);
          } else since = REFR_HOPS - RETRY_HOPS;
        }
      } else if (since >= REFR_HOPS) {
        const jumped = e > ref * LOW_OVER && e > before * LOW_RISE
                       && e - near > (near - far) * LOW_SUDDEN;
        const struck = e > ref && atkPeak > atkBefore * ATK_RISE
                       && atkPeak > e * ATK_SHARE && atkPeak < e * ATK_MOST
                       && e > dip * ATK_LIFT;
        if (e > LOW_ABS && (jumped || struck)) {
          since = 0; peak = e; fired = false;
        }
      }
      ref = Math.max(0.004, ref + (e - ref) * kRef);
      return out;
    }

    return {
      strength: 0, snare: 0, rms: 0, ref,
      update(dt, td, sr) {
        this.strength = this.snare = 0;
        const L = td.length;
        const hop = Math.max(1, Math.round(sr * LOW_HOP));
        const rmsN = Math.round(sr * LOW_RMS), warmN = Math.round(sr * LOW_WARM);
        owed += arrived(td, Math.round(dt * sr));
        let n = Math.floor(owed / hop);
        owed -= n * hop; // newest samples not yet making a whole hop
        // a stalled frame can owe more audio than the window still holds: the
        // lost part can't be examined, but its time did pass. (Warm-up is a luxury:
        // at 96 kHz the window is so short that insisting on it would skip audio.)
        const most = Math.max(1, Math.floor((L - owed - rmsN) / hop));
        if (n > most) { since += n - most; n = most; }
        if (n < 1) return;

        // two-pole low-pass at 150 Hz over just the stretch these hops need
        const need = Math.min(L - owed, (n - 1) * hop + rmsN + warmN);
        const o = L - owed - need;
        if (!cum || cum.length !== L) { cum = new Float64Array(L); atkCum = new Float64Array(L); mixCum = new Float64Array(L); }
        const atkN = Math.round(sr * ATK_RMS);
        const kh = 1 - Math.exp(-2 * Math.PI * 150 / sr), kt = 1 - Math.exp(-2 * Math.PI * 400 / sr);
        let h1 = 0, h2 = 0, t1 = 0, t2 = 0, atkRun = 0;
        let mixRun = 0;
        const ka = 1 - Math.exp(-2 * Math.PI * 150 / sr);
        let lp = 0, lp2 = 0, run = 0;
        for (let i = 0; i < need; i++) {
          lp += (td[o + i] - lp) * ka;
          lp2 += (lp - lp2) * ka;
          run += lp2 * lp2;
          cum[i] = run;
          // attack band: two-pole high-pass at 150 Hz, two-pole low-pass at 400
          h1 += (td[o + i] - h1) * kh;
          const x = td[o + i] - h1;
          h2 += (x - h2) * kh;
          t1 += (x - h2 - t1) * kt;
          t2 += (t1 - t2) * kt;
          atkRun += t2 * t2;
          atkCum[i] = atkRun;
          mixRun += td[o + i] * td[o + i];
          mixCum[i] = mixRun;
        }
        this.rms = 0;
        for (let k = n - 1; k >= 0; k--) { // oldest hop first
          const end = need - 1 - k * hop;
          ear.push(td, o + end + 1 - hop, hop, sr);
          this.snare = Math.max(this.snare, snares.step());
          const e = Math.sqrt(Math.max(0, cum[end] - cum[end - rmsN]) / rmsN);
          if (e > this.rms) this.rms = e;
          const atk = Math.sqrt(Math.max(0, atkCum[end] - atkCum[end - atkN]) / atkN);
          const mix = Math.sqrt(Math.max(0, mixCum[end] - mixCum[end - rmsN]) / rmsN);
          const s = step(e, atk, mix);
          if (s > SOFT_OUT) snares.heardDrum(); // a soft kick is too unsure to count
          if (s > this.strength) this.strength = s;
        }
        this.ref = ref;
      },
    };
  }

  // lift: how full the song is now, against its own thinnest and fullest passages
  const FULL_DB = 70;        // energy 0..1 spans this many dB
  const LIFT_UP_T = 0.7, LIFT_DOWN_T = 1.8; // s; quick to rise, slow enough to ignore the beat
  const SPAN_T = 2.5;        // s a passage must last to count as thinnest or fullest
  const FORGET_T = 90;       // s; how slowly old extremes fade
  const SPAN_MIN = 10;       // dB; a song that varies less than this stays near the middle
  const SPAN_MAX = 20;       // dB; a near-silent break must not squash everything else
  const SETTLE_T = 2;        // s of sound to average before there is anything to compare with
  const GAP_T = 2.5;         // s of silence = a new song (a shorter stop is part of this one)

  /** Fullness = the average level of all eight bands, in dB. Loud masters barely get
   * louder in a chorus, but they do get fuller: highs, width and voices fill in. */
  function makeLift() {
    let now = 0, lo = 0, hi = 0, silence = Infinity, heard = 0, at = 0.5;
    /** Fed every frame; glides, so a song ending or starting never makes it jump. */
    return function lift(dt, energy) {
      let full = 0;
      for (let b = 0; b < N; b++) full += energy[b] * FULL_DB / N;
      const toward = (from, to, T) => from + (to - from) * (1 - Math.exp(-dt / T));
      if (full < 1) {
        silence += dt;
        if (silence > GAP_T) return at = toward(at, 0.5, LIFT_DOWN_T);
      } else {
        if (silence > GAP_T) heard = 0;
        silence = 0;
      }
      if (heard < SETTLE_T) { // (never trust one frame: the first ones catch a sound mid fade-in)
        if (!heard) now = full;
        heard += dt;
        now += (full - now) * Math.min(1, dt / heard);
        lo = hi = now;
        return at = toward(at, 0.5, LIFT_DOWN_T);
      }
      now = toward(now, full, full > now ? LIFT_UP_T : LIFT_DOWN_T);
      hi = toward(hi, now, now > hi ? SPAN_T : FORGET_T);
      lo = toward(lo, now, now < lo ? SPAN_T : FORGET_T);
      lo = Math.max(lo, hi - SPAN_MAX);
      const spot = 0.5 + (now - (hi + lo) / 2) / Math.max(SPAN_MIN, hi - lo);
      return at = toward(at, Math.max(0, Math.min(1, spot)), 0.3);
    };
  }

  M.BandAnalysis = function () {
    const energy = new Float32Array(N);
    const avg = new Float32Array(N).fill(0.15);
    const env = new Float32Array(N), envSlow = new Float32Array(N);
    const onset = new Float32Array(N), tonal = new Float32Array(N);
    const fluxMed = new Float32Array(N).fill(0.01);
    let prevSpec = null, binOf = null, binN = null;
    const low = makeLowDetector(), lift = makeLift();
    let prevBassFast = 0, synthRefr = 0;

    return {
      N, EDGES, energy, env, envSlow, onset, tonal,
      lowTransient: 0, snareTransient: 0, lift: 0.5, lowRms: 0, lowRef: 0,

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
        this.lowTransient = this.snareTransient = 0;
        if (td && td.length >= 2048) {
          low.update(dt, td, sr);
          this.lowTransient = low.strength;
          this.snareTransient = low.snare;
          this.lowRms = low.rms; this.lowRef = low.ref;
        }
        // Synthetic screenshot audio ONLY (main.js #shot-N): its waveform is
        // steady sines with no transients to find, so a bassFast crossing
        // stands in. Never on real audio, where it fired false, late kicks.
        if (audio.synthetic) {
          synthRefr -= dt;
          if (synthRefr <= 0 && prevBassFast < 0.55 && f.bassFast >= 0.55) {
            synthRefr = LOW_REFR;
            this.lowTransient = Math.min(1, 0.55 + f.bassFast * 0.45);
          }
          prevBassFast = f.bassFast;
        }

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
        this.lift = lift(dt, energy);
      },
    };
  };
})();
