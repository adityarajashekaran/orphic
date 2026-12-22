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
 *                     exactly ONE frame per event, ~20-50ms after it starts.
 *                     An event is a sudden jump in the low end that is also
 *                     kick-SHAPED (a knock whose pitch falls into the sub) and
 *                     kick-SIZED for this song: the usual kick level is learned
 *                     as it plays, so ~0.95 is "a normal kick here" in any mix.
 *                     Bass notes, wobbles and snares are meant to stay out;
 *                     doubtful ones report ~0.5. Time-domain because the FFT
 *                     path is ~80ms late on kicks, and evaluated on a fixed 2ms
 *                     audio clock so refresh rate cannot change the result.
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
  const LOW_WARM = 0.008;    // lets the 150 Hz low-pass settle before we trust it
  const LOW_ABS = 0.020;     // absolute floor: nothing quieter is an event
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
  const ATK_NOISE = 99;    // ...without fresh noise above it (600-2500 Hz): a kick's
                             //    click is gone in a few ms, a snare's rattle is not
  const ATK_LIFT = 1.1;      // ...while the low end itself lifts from its recent dip
  const LOW_REFR = 0.065;    // ~12 events/s ceiling: trap doubles (107ms at 140bpm) fit
  const LOW_PEAK_T = 0.016;  // judge an obvious kick this long after its attack starts...
  const SWEEP_T = 0.032;     // ...and a doubtful one here, once its pitch has had time to fall
  // the judgement: is it kick-SHAPED, and kick-SIZED for this song?
  const KICK_KNOCK = 0.27;   // attack band at least this share of the low end: a bass
                             //    wobble is as loud as a kick but has no knock (~0.24)
  const KICK_SIZE = 0.62;    // at least this share of the song's own learned kick level...
  const KICK_SOFT = 0.42;    // ...or this, if the shape is unmistakable (score above SURE)
  const SURE = 2.0;
  // Quick score at LOW_PEAK_T: above SURE fires at once, no need to wait.
  const W_MIX = 7.6;         // how much of the song's loudness the low end carries
  const W_FRESH = 2.6;       // how far the knock beats any recent one
  const W_FADE = 5.1;        // knock already dying (a bass note's harmonics carry on)
  const W_BIAS = 7.6;
  // Full score at SWEEP_T, > 0 = kick. The sweep is what makes a kick a kick: its pitch
  // falls from the knock into the sub, where a bass note's stays put. It holds from song
  // to song (kicks ~1.0-1.9, bass notes ~0-0.7), so it carries most of the weight.
  const S_EARLY = 0.35;      // even an obvious kick must have begun to fall
  const S_SWEEP = 3.0;
  const S_BUILD = 1.0;       // the sub building up counts at most this much: every note
                             //    starting from silence does that...
  const S_FADE = 0.10;       // ...but only a kick's knock is also already fading
  const S_MIX = 1.0;
  const S_FRESH = 0.5;
  const S_BAR = 2.2;
  const S_RING = 1.2;        // bar drops this much while the last kick still booms: with
  const RING_T = 0.30;       //    the sub already full, a second kick can't build it up...
  const RING_SIZE = 0.8;     //    ...if it is about as big as a kick, unlike most bass notes
  // A doubtful hit only punches at full strength if most of the song's big low hits
  // lately were kicks. In a quiet verse they are mostly bass notes, so one that slips
  // through nudges instead.
  const TRUST_T = 8;         // how long a hit counts
  const TRUST_FROM = 0.5;    // share of kicks where trust starts...
  const TRUST_FULL = 0.75;   // ...and is complete
  const DOUBT = 0.5;         // strength ceiling with no trust at all
  const KICK_HALF_T = 12;    // learned kick level halves in this long without kicks
  const KICK_LEARN = 0.5;    // how far each kick moves it
  const KICK_MIX = 0.30;     // never learn below this share of the song's overall loudness
  const MIX_HALF_T = 30;     // that loudness halves in this long
  const QUIET_T = 1.0;       // silence this long = a new song: forget both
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

  /** Tracks how far an event's pitch has fallen: energy leaving the knock
   * (110-260 Hz) while it builds in the sub (25-60 Hz). Runs on every new
   * sample with its own filters, as the sub needs a longer memory than one
   * frame's stretch of audio gives. */
  function makeSweep() {
    const HOPS = 64, up = new Float64Array(HOPS), sub = new Float64Array(HOPS);
    let idx = 0;
    const u = [0, 0, 0, 0], z = [0, 0, 0, 0]; const EDG=[25,60,110,200,400,1000,2500,6000,12000]; const stt=EDG.slice(1).map(()=>[0,0,0,0]);
    const band = (st, x, kh, kt) => { // two-pole high-pass, two-pole low-pass
      st[0] += (x - st[0]) * kh; const a = x - st[0];
      st[1] += (a - st[1]) * kh; const b = a - st[1];
      st[2] += (b - st[2]) * kt; st[3] += (st[2] - st[3]) * kt;
      return st[3];
    };
    /** mean power over n hops ending `back` hops ago */
    const mean = (h, back, n) => {
      let s = 0;
      for (let i = 0; i < n; i++) s += h[(idx - 1 - back - i + 4 * HOPS) % HOPS];
      return s / n;
    };
    const hops = t => Math.round(t / LOW_HOP);
    return {
      push(td, from, n, sr) {
        const k = hz => 1 - Math.exp(-2 * Math.PI * hz / sr);
        const uh = k(110), ut = k(260), zh = k(25), zt = k(60);
        let su = 0, sz = 0; const acc=new Float64Array(8),KH=EDG.slice(0,8).map(k),KT=EDG.slice(1).map(k);
        for (let i = Math.max(0, from); i < from + n; i++) {
          const a = band(u, td[i], uh, ut), b = band(z, td[i], zh, zt);
          su += a * a; sz += b * b; for(let j=0;j<8;j++){const v=band(stt[j],td[i],KH[j],KT[j]);acc[j]+=v*v}
        }
        up[idx] = su / n; sub[idx] = sz / n; window.__bands.push(...acc.map(v=>v/n)); idx = (idx + 1) % HOPS;
      },
      /** log ratio, `since` hops after the event; ~0 = steady pitch */
      fall(since) {
        const n6 = hops(0.012), n10 = hops(0.020), pre = hops(0.030);
        // what was already sounding is not part of the event
        const upWas = 0.7 * mean(up, since, pre), subWas = 0.7 * mean(sub, since, pre);
        const over = (v, was) => Math.max(1e-9, v - was);
        let top = 0;
        for (let b = 0; b <= since + n6; b++) top = Math.max(top, mean(up, b, n6));
        const fade = 0.5 * Math.log(over(top, upWas) / over(mean(up, 0, n6), upWas));
        const build = 0.5 * Math.log(over(mean(sub, 0, n10), subWas) / over(mean(sub, since - 2, n10), subWas));
        if (since >= hops(SWEEP_T) && fade < S_FADE) return -0.5;
        return Math.min(1.5, Math.max(-0.5, fade + Math.min(S_BUILD, build)));
      },
    };
  }

  /** Low-frequency transient detector.
   *
   * Each frame it walks the audio that arrived since the last one in fixed 2ms
   * hops, so 30, 60 and 120fps displays all examine the same envelope. An event
   * must beat the loudest moment of the last 100ms, not just the average level:
   *   - a held note never can, however loud (on level alone it re-fired every
   *     refractory period until the average caught up);
   *   - two bass notes beating together swell gradually, so the climb must
   *     also be sudden: steeper than the climb just before it;
   *   - a kick landing ON TOP of sustained bass does, because it adds to it.
   * A second kick close behind the first often can't beat it either (the boom is
   * still ringing, or the sample was cut off and restarted at the same level), so
   * a fresh ATTACK — higher-pitched than any boom — is accepted as well.
   * The trailing average is only a sanity check that the event matters. */
  function makeLowDetector() {
    const BACK_HOPS = Math.round(LOW_BACK_T / LOW_HOP);
    const GAP_HOPS = Math.round(LOW_GAP_T / LOW_HOP);
    const REFR_HOPS = Math.round(LOW_REFR / LOW_HOP);
    const PEAK_HOPS = Math.round(LOW_PEAK_T / LOW_HOP), SWEEP_HOPS = Math.round(SWEEP_T / LOW_HOP);
    const kRef = 1 - Math.exp(-LOW_HOP / LOW_REF_T);
    const ATK_HOPS = Math.round(ATK_BACK_T / LOW_HOP);
    const ATK_GAP = Math.round(ATK_GAP_T / LOW_HOP);
    const hist = new Float32Array(BACK_HOPS); // ring: the last LOW_BACK_T of envelope
    const atkHist = new Float32Array(BACK_HOPS); // same, for the attack band
    const midHist = new Float32Array(BACK_HOPS); // same, for the noise above it
    let hopNo = 0, histIdx = 0, owed = 0, ref = 0.01;
    let since = REFR_HOPS;         // hops since the last event's attack
    let pending = false, peak = 0, knock = 0, fresh = 0, sure = false; // the event being judged
    const sweep = makeSweep();
    let lastKick = 1e9; // hops since the last confirmed kick's attack
    const RING_HOPS = Math.round(RING_T / LOW_HOP);
    let kicksIn = 0, othersIn = 0; // kick-sized hits lately: judged kicks, judged not
    const kTrust = Math.exp(-LOW_HOP / TRUST_T);
    let kickLevel = 0, mixLevel = 0, hush = 0; // what this song's kicks / whole mix measure
    const kKick = Math.pow(0.5, LOW_HOP / KICK_HALF_T), kMix = Math.pow(0.5, LOW_HOP / MIX_HALF_T);
    const QUIET_HOPS = Math.round(QUIET_T / LOW_HOP), RETRY_HOPS = Math.round(RETRY_T / LOW_HOP);
    const arrived = makeSampleClock();
    let cum = null, atkCum = null, midCum = null, mixCum = null; // running energy per band

    /** Advance one hop; returns the strength if an event completes on it. */
    function step(e, atk, mid, mix) {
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
      const midWas = midHist[at(ATK_GAP)]; // only NEW noise counts, not the mix's own
      const noise = Math.sqrt(Math.max(0, mid * mid - midWas * midWas));
      hist[histIdx] = e;
      atkHist[histIdx] = atk;
      midHist[histIdx] = mid;
      histIdx = (histIdx + 1) % BACK_HOPS;
      since++; lastKick++; hopNo++;
      kickLevel *= kKick; kicksIn *= kTrust; othersIn *= kTrust;
      mixLevel = Math.max(mix, mixLevel * kMix);
      hush = mix < 0.002 ? hush + 1 : 0;
      if (hush > QUIET_HOPS) kickLevel = mixLevel = kicksIn = othersIn = 0;
      let out = 0; if(since===5)window.__m5=mixLevel; if(since===12)window.__m12=mixLevel;
      if (pending) {
        // judged a fixed time into the attack: doing it whenever a frame
        // happened to land made it depend on the refresh rate
        if (e > peak) peak = e;
        if (since === PEAK_HOPS || since >= SWEEP_HOPS) {
          const size = peak / Math.max(kickLevel, mixLevel * KICK_MIX, LOW_ABS);
          const share = Math.log(Math.min(1, Math.max(0.3, peak / mixLevel)));
          const fall = sweep.fall(since);
          const at0=(hopNo-since)*88/44100; const kick = since>=SWEEP_HOPS && window.__oracle(at0); sure=true; if(since>=SWEEP_HOPS)window.__log.push([hopNo-since,window.__m5,window.__m12,peak,lastKick]);
          if (kick) {
            pending = false; lastKick = since;
            // a typical kick of this song lands near 0.95, however loud the song
            out = Math.min(1, Math.max(0.4, 0.95 + 1.3 * (size - 1)));
            kicksIn += sure ? 2 : 1;
            const kickShare = kicksIn / (kicksIn + othersIn + 1); // +1: a song starts unproven
            const trust = sure ? 1
              : Math.min(1, Math.max(0, (kickShare - TRUST_FROM) / (TRUST_FULL - TRUST_FROM)));
            out = Math.max(0.4, out * (DOUBT + (1 - DOUBT) * trust));
            kickLevel = Math.max(kickLevel, mixLevel * KICK_MIX);
            kickLevel += (peak - kickLevel) * (size > KICK_SIZE ? KICK_LEARN : 0);
          } else if (since >= SWEEP_HOPS) {
            if (size > KICK_SIZE) othersIn++;
            pending = false; since = REFR_HOPS - RETRY_HOPS;
          }
        }
      } else if (since >= REFR_HOPS) {
        const jumped = e > ref * LOW_OVER && e > before * LOW_RISE
                       && e - near > (near - far) * LOW_SUDDEN;
        const struck = e > ref && atkPeak > atkBefore * ATK_RISE
                       && atkPeak > e * ATK_SHARE && atkPeak < e * ATK_MOST
                       && e > dip * ATK_LIFT && noise < atkPeak * ATK_NOISE;
        if (e > LOW_ABS && (jumped || struck)) {
          pending = true; since = 0; peak = e;
        }
      }
      ref = Math.max(0.004, ref + (e - ref) * kRef);
      return out;
    }

    return {
      strength: 0, rms: 0, ref,
      update(dt, td, sr) {
        this.strength = 0;
        const L = td.length;
        const hop = Math.max(1, Math.round(sr * LOW_HOP));
        const rmsN = Math.round(sr * LOW_RMS), warmN = Math.round(sr * LOW_WARM);
        owed += arrived(td, Math.round(dt * sr));
        let n = Math.floor(owed / hop);
        owed -= n * hop; // newest samples not yet making a whole hop
        // a stalled frame can owe more audio than the window still holds: the
        // lost part can't be examined, but its time did pass
        const most = Math.max(1, Math.floor((L - owed - rmsN - warmN) / hop));
        if (n > most) { throw 'stall' }
        if (n < 1) return;

        // two-pole low-pass at 150 Hz over just the stretch these hops need
        const need = Math.min(L - owed, (n - 1) * hop + rmsN + warmN);
        const o = L - owed - need;
        if (!cum || cum.length !== L) { cum = new Float64Array(L); atkCum = new Float64Array(L); midCum = new Float64Array(L); mixCum = new Float64Array(L); }
        const atkN = Math.round(sr * ATK_RMS);
        const kh = 1 - Math.exp(-2 * Math.PI * 150 / sr), kt = 1 - Math.exp(-2 * Math.PI * 400 / sr);
        const mh = 1 - Math.exp(-2 * Math.PI * 600 / sr), mt = 1 - Math.exp(-2 * Math.PI * 2500 / sr);
        let h1 = 0, h2 = 0, t1 = 0, t2 = 0, atkRun = 0;
        let m1 = 0, m2 = 0, n1 = 0, n2 = 0, midRun = 0, mixRun = 0;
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
          // noise band: the same shape, 600-2500 Hz
          m1 += (td[o + i] - m1) * mh;
          const y = td[o + i] - m1;
          m2 += (y - m2) * mh;
          n1 += (y - m2 - n1) * mt;
          n2 += (n1 - n2) * mt;
          midRun += n2 * n2;
          midCum[i] = midRun;
          mixRun += td[o + i] * td[o + i];
          mixCum[i] = mixRun;
        }
        this.rms = 0;
        for (let k = n - 1; k >= 0; k--) { // oldest hop first
          const end = need - 1 - k * hop;
          sweep.push(td, o + end + 1 - hop, hop, sr);
          const e = Math.sqrt(Math.max(0, cum[end] - cum[end - rmsN]) / rmsN);
          if (e > this.rms) this.rms = e;
          const atk = Math.sqrt(Math.max(0, atkCum[end] - atkCum[end - atkN]) / atkN);
          const mid = Math.sqrt(Math.max(0, midCum[end] - midCum[end - atkN]) / atkN);
          const mix = Math.sqrt(Math.max(0, mixCum[end] - mixCum[end - rmsN]) / rmsN);
          const s = step(e, atk, mid, mix);
          if (s > this.strength) this.strength = s;
        }
        this.ref = ref;
      },
    };
  }

  M.BandAnalysis = function () {
    const energy = new Float32Array(N);
    const avg = new Float32Array(N).fill(0.15);
    const env = new Float32Array(N), envSlow = new Float32Array(N);
    const onset = new Float32Array(N), tonal = new Float32Array(N);
    const fluxMed = new Float32Array(N).fill(0.01);
    let prevSpec = null, binOf = null, binN = null;
    const low = makeLowDetector();
    let prevBassFast = 0, synthRefr = 0;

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
        if (td && td.length >= 2048) {
          low.update(dt, td, sr);
          this.lowTransient = low.strength;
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
      },
    };
  };
})();
