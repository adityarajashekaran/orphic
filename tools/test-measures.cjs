/* Tests for everything the audio engine measures besides drum hits (those are in
 * test-band-analysis.cjs), on signals whose answer is known.   npm run test:audio
 * `node tools/test-measures.cjs 2/3` runs the second third only. */
const { play } = require('./band-harness.cjs');
const SR = 44100, TAU = 2 * Math.PI;

/** secs of a full band: chord, bass and hiss, `level(t)` loud and pulsing at 2 Hz. */
function band(secs, level) {
  const p = new Float32Array(secs * SR), tones = [55, 110, 165, 220, 277, 330, 440, 660, 880, 1320, 1760, 2640];
  for (let i = 0, seed = 3; i < p.length; i++) {
    const t = i / SR; seed = (seed * 16807) % 2147483647;
    let v = 0.25 * (seed / 1073741823.5 - 1);
    for (const f of tones) v += Math.sin(TAU * f * t + f) / Math.sqrt(f / 55);
    p[i] = 0.1 * v * level(t) * (0.7 + 0.3 * Math.cos(TAU * 2 * t));
  }
  return p;
}
const mean = a => a.reduce((s, v) => s + v, 0) / a.length;
/** Average of read(bands) over each [from, to] window. */
function windows(pcm, spans, read, opts = {}) {
  const got = spans.map(() => []);
  play(pcm, { sr: SR, spectrum: true, ...opts }, (t, b) => spans.forEach(([a, z], i) => { if (t > a && t < z) got[i].push(read(b)); }));
  return got.map(mean);
}
const [PART, PARTS] = (process.argv[2] || '1/1').split('/').map(Number);
let turn = 0;
const mine = () => turn++ % PARTS === PART - 1;
let failed = 0;
function test(name, ok, detail) {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name} (${detail})`);
}
const show = a => a.map(v => v.toFixed(2)).join(' ');

// ---- lift: where this passage sits in the song ----
if (mine()) {
const chorus = band(40, t => (t > 14 && t < 30 ? 4 : 1)), lift = b => b.lift;
const spans = [[8, 14], [16, 18], [26, 30], [36, 40]]; // verse, chorus starts, chorus ends, verse again
const at = [30, 60, 120].map(fps => windows(chorus, spans, lift, { fps }));
test('lift holds through a whole chorus', at[1][1] > 0.85 && at[1][2] > 0.85, show(at[1]));
test('lift comes back down after it', at[1][3] < 0.3, show(at[1]));
test('lift is the same at 30, 60 and 120 fps', at.every(a => a.every((v, i) => Math.abs(v - at[1][i]) < 0.05)), at.map(show).join(' | '));
const quiet = windows(chorus.map(v => v * 0.1), spans, lift);
test('lift ignores playback volume', quiet.every((v, i) => Math.abs(v - at[1][i]) < 0.15), show(quiet));
const [steady] = windows(band(20, () => 1), [[4, 20]], lift);
test('lift stays in the middle of a level song', Math.abs(steady - 0.5) < 0.12, show([steady]));
}
if (mine()) { // a song ending, a gap, another starting: no jumps
  let last = 0.5, jump = 0;
  play(band(40, t => (t < 14 ? 1 : t < 22 ? 4 : t < 30 ? 0 : 2)), { sr: SR, spectrum: true }, (t, b) => { jump = Math.max(jump, Math.abs(b.lift - last)); last = b.lift; });
  test('lift never jumps', jump < 0.06, `largest step in one frame ${jump.toFixed(3)}`);
}

// ---- env: the same swing, however loud the music ----
if (mine()) {
  const p = band(14, t => (t % 2 < 1 ? 1 : 2)), swing = g => {
    let lo = 1, hi = 0;
    play(p.map(v => v * g), { sr: SR, spectrum: true }, (t, b) => { if (t > 8) { lo = Math.min(lo, b.env[1]); hi = Math.max(hi, b.env[1]); } });
    return hi - lo;
  };
  const s = [1, 0.4, 0.1].map(swing);
  test('bands move as much at any volume', s[0] > 0.08 && s.every(v => Math.abs(v / s[0] - 1) < 0.15), show(s));
}

// ---- onset: which bands were struck ----
/** a short burst of tone (or hiss above `hz`) every 0.6 s, over a held bass note */
function struck(hz, hiss) {
  const p = new Float32Array(8 * SR);
  for (let i = 0; i < p.length; i++) p[i] = 0.15 * Math.sin(TAU * 55 * i / SR);
  const at = [];
  for (let t = 1.2; t < 7.5; t += 0.6) {
    at.push(t);
    for (let i = 0, seed = 9, last = 0; i < 0.3 * SR; i++) {
      const s = i / SR; seed = (seed * 16807) % 2147483647;
      const n = seed / 1073741823.5 - 1, v = hiss ? n - last : Math.sin(TAU * hz * s); last = n;
      p[Math.round(t * SR) + i] += 0.12 * Math.min(1, s / 0.004, (0.3 - s) / 0.05) * Math.exp(-s / 0.08) * v;
    }
  }
  return { p, at };
}
// (a low note shares its band with the held bass, so next door is close enough)
for (const [name, hz, want, hiss] of [['a 130 Hz note', 130, 1], ['a 500 Hz note', 500, 3], ['a 2 kHz note', 2000, 5], ['a hi-hat', 0, 7, true]]) {
  if (!mine()) continue;
  const { p, at } = struck(hz, hiss), runs = [30, 60, 120, 144].map(fps => {
    const got = [];
    play(p, { sr: SR, fps }, (t, b) => { if (t > 0.8 && b.onset.some(v => v > 0)) got.push({ t, best: b.onset.indexOf(Math.max(...b.onset)), low: b.onset[0] }); });
    return got;
  });
  const late = Math.max(...runs[1].map((g, i) => g.t - at[i]));
  const ok = runs.every(r => r.length === at.length && r.every(g => (hiss ? g.best >= 5 : Math.abs(g.best - want) <= (hz < 200 ? 1 : 0)) && !g.low)) && late < 0.045;
  test(`${name} is one hit, in its own band`, ok, `${runs.map(r => r.length).join(' ')} hits of ${at.length}, up to ${(late * 1000).toFixed(0)} ms after`);
}

// ---- notes: chords by name ----
if (mine()) {
  let seed = 21, right = 0, all = 0, struckRight = 0, wrong = 0;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, shapes = [[0, 4, 7], [0, 3, 7], [0, 4, 7, 10], [0, 3, 7, 10], [0, 5, 7]];
  const CH = 0.8, N = 24, p = new Float32Array(N * CH * SR), chords = [];
  for (let c = 0; c < N; c++) {
    const root = Math.floor(rnd() * 12), notes = shapes[Math.floor(rnd() * 5)].map(i => root + i);
    chords.push(new Set(notes.map(n => n % 12)));
    for (const midi of [root + 36, ...notes.map(n => n + (rnd() < 0.5 ? 48 : 60))]) for (let h = 1, hz = 440 * 2 ** ((midi - 69) / 12); h <= 8; h++) {
      const ph = rnd() * 6;
      for (let i = 0; i < CH * SR; i++) { const t = i / SR; p[Math.round(c * CH * SR) + i] += 0.05 / h * Math.min(1, t / 0.005) * Math.exp(-t / 0.7) * Math.min(1, (CH - t) / 0.01) * Math.sin(TAU * hz * h * t + ph); }
    }
  }
  let last = -1;
  play(p, { sr: SR, spectrum: true }, (t, b) => {
    const c = Math.min(N - 1, Math.floor(t / CH)), now = chords[c], ago = chords[Math.max(0, Math.floor((t - 0.03) / CH))];
    b.noteOnset.forEach((v, n) => { if (v) { if (now.has(n) || ago.has(n)) struckRight++; else wrong++; } });
    if (c > last && t - c * CH > 0.45) { last = c; [...b.chroma].map((v, n) => [v, n]).sort((x, y) => y[0] - x[0]).slice(0, now.size).forEach(([, n]) => { if (now.has(n)) right++; }); all += now.size; }
  });
  test('chroma names the notes of a chord', right / all > 0.95, `${right} of ${all}`);
  test('noteOnset fires on struck notes only', struckRight > all * 0.6 && wrong <= struckRight * 0.05, `${struckRight} right, ${wrong} wrong`);
}

// ---- tempo ----
for (const bpm of [84, 107, 124, 150]) {
  if (!mine()) continue;
  const p = new Float32Array(16 * SR), beat = 60 / bpm;
  for (let k = 0, t = 0.5; t < 15.5; k++, t = 0.5 + k * beat) for (let i = 0, ph = 0, seed = 5 + k; i < 0.25 * SR && t * SR + i < p.length; i++) { // kick, snare, kick, snare
    const s = i / SR; seed = (seed * 16807) % 2147483647;
    ph += TAU * (50 + 110 * Math.exp(-s / 0.02)) / SR;
    p[Math.round(t * SR) + i] += (k % 2 ? 0.3 * Math.sin(TAU * 200 * s) * Math.exp(-s / 0.05) + 0.25 * (seed / 1073741823.5 - 1) * Math.exp(-s / 0.06) : 0.7 * Math.sin(ph) * Math.exp(-s / 0.07)) * Math.min(1, (0.25 - s) / 0.05);
  }
  let heard = 0; const off = [];
  play(p, { sr: SR }, (t, b) => { heard = b.bpm; if (t > 8 && b.beat === 1) { let d = ((t - 0.5) / beat) % 1; if (d > 0.5) d--; off.push(Math.abs(d * beat)); } });
  const worst = Math.max(...off);
  test(`tempo of ${bpm} bpm`, Math.abs(heard / bpm - 1) < 0.02 && worst < 0.06, `${heard.toFixed(1)}, beats within ${(worst * 1000).toFixed(0)} ms`);
}

// ---- drop, trend, rests ----
if (mine()) {
  const d = [];
  play(band(34, t => (t < 12 ? 2 : t < 20 ? 0.35 : t < 26 ? 2.4 : 2.4)), { sr: SR, spectrum: true }, (t, b) => { if (b.drop) d.push(t); });
  test('one drop, when the music comes back in full', d.length === 1 && d[0] > 20 && d[0] < 20.8, d.map(t => t.toFixed(2)).join(' ') || 'none');
  let up = 0, flat = 0;
  play(band(24, t => (t < 12 ? 0.4 : 0.4 * Math.min(8, 1 + (t - 12) * 0.9))), { sr: SR, spectrum: true }, (t, b) => { if (t > 6 && t < 12) flat = Math.max(flat, Math.abs(b.trend)); if (t > 14) up = Math.max(up, b.trend); });
  test('trend rises through a build', up > 0.7 && flat < 0.2, `level ${flat.toFixed(2)}, building ${up.toFixed(2)}`);
  let after = 0, held = 0, usual = 0, back = 1;
  play(band(40, t => (t < 14 ? 2 : t < 22 ? 0.35 : 2.4)), { sr: SR, spectrum: true }, (t, b) => {
    if (t > 22.5) after = Math.max(after, Math.abs(b.trend));
    if (t > 8 && t < 14) usual = Math.max(usual, b.hold);
    if (t > 16 && t < 21) held = Math.max(held, b.hold);
    if (t > 22.25 && t < 22.35) back = b.hold;
  });
  test('trend: a sudden step up is not a build', after < 0.15, after.toFixed(2));
  test('hold: only while the song holds back', usual < 0.1 && held > 0.6 && back < 0.15, `before ${usual.toFixed(2)}, during ${held.toFixed(2)}, just after ${back.toFixed(2)}`);
  let quiet = 0, wakes = 0, was = 0;
  play(band(10, t => (t > 4 && t < 7 ? 0 : 1)), { sr: SR, spectrum: true }, (t, b) => { if (t > 6.5 && t < 7) quiet = b.quiet; if (t > 1 && b.wake === 1 && was < 1) wakes++; was = b.wake; });
  test('rests: quiet in silence, one wake after it', quiet > 0.9 && wakes === 1, `quiet ${quiet.toFixed(2)}, ${wakes} wake`);
}

// ---- tone and busy ----
if (mine()) {
  const n = 8 * SR, chord = new Float32Array(n), hiss = new Float32Array(n), taps = hz => {
    const p = new Float32Array(n);
    for (let t = 0.5, k = 3; t < 7.8; t += 1 / hz, k++) for (let i = 0, s = k; i < 0.06 * SR && t * SR + i < n; i++) { s = (s * 16807) % 2147483647; p[Math.round(t * SR) + i] += 0.4 * (s / 1073741823.5 - 1) * Math.exp(-i / SR / 0.012) * Math.min(1, (0.06 - i / SR) / 0.02); }
    return p;
  };
  for (let i = 0, s = 5; i < n; i++) { for (const hz of [131, 165, 196, 523, 1319]) chord[i] += 0.06 * Math.sin(TAU * hz * i / SR); s = (s * 16807) % 2147483647; hiss[i] = 0.1 * (s / 1073741823.5 - 1); }
  const at = (p, key, fps) => { let sum = 0, k = 0; play(p, { sr: SR, fps, spectrum: key === 'tone' }, (t, b) => { if (t > 5 && t < 7.5) { sum += b[key]; k++; } }); return sum / k; };
  const tone = [at(chord, 'tone'), at(hiss, 'tone')], busy = [at(chord, 'busy'), at(taps(2), 'busy'), at(taps(7), 'busy'), at(taps(7), 'busy', 120)];
  test('tone: a chord against noise', tone[0] - tone[1] > 0.4, show(tone));
  test('busy: held, two a second, seven a second', busy[0] < 0.05 && busy[1] > 0.1 && busy[1] < 0.4 && busy[2] > 0.5 && Math.abs(busy[2] - busy[3]) < 0.02, show(busy));
}

// ---- left to right ----
if (mine()) {
  const n = 4 * SR, one = s => { const p = new Float32Array(n); for (let i = 0; i < n; i++) { s = (s * 16807) % 2147483647; p[i] = 0.2 * (s / 1073741823.5 - 1); } return p; };
  const a = one(3), b = one(77), none = new Float32Array(n);
  const at = (l, r) => { let got; play(l.map((v, i) => (v + r[i]) / 2), { sr: SR, spectrum: true, sides: [l, r] }, (t, x) => { got = [x.pan[4], x.width[4]]; }); return got; };
  const mid = at(a, a), left = at(a, none), right = at(none, a), wide = at(a, b);
  test('pan and width', Math.abs(mid[0]) < 0.05 && mid[1] < 0.1 && left[0] < -0.9 && right[0] > 0.9 && left[1] < 0.15 && Math.abs(wide[0]) < 0.15 && wide[1] > 0.75,
    `centre ${show(mid)}, left ${show(left)}, right ${show(right)}, wide ${show(wide)}`);
}

// ---- white: treble stands as tall as bass ----
if (mine()) {
  const p = band(12, t => (t % 1 < 0.5 ? 1 : 2.5)), lo = [], hi = [];
  play(p, { sr: SR, spectrum: true }, (t, b) => { if (t > 6) { lo.push(mean([...b.white.slice(60, 200)])); hi.push(mean([...b.white.slice(330, 470)])); } });
  const swing = a => (Math.max(...a) - Math.min(...a)) / 255;
  test('white: bass and treble move alike', swing(lo) > 0.1 && swing(hi) / swing(lo) > 0.6 && swing(hi) / swing(lo) < 1.7, `bass ${swing(lo).toFixed(2)}, treble ${swing(hi).toFixed(2)}`);
}

// ---- the drawing helpers in scene-utils.js ----
if (mine()) {
  const w = { ORPHIC: {} };
  new Function('window', require('fs').readFileSync(require('path').join(__dirname, '../js/scene-utils.js'), 'utf8'))(w);
  const M = w.ORPHIC, still = () => ({ lowTransient: 0, snareTransient: 0, attack: 0, drop: 0, energy: new Float32Array(8).fill(0.5), onset: new Float32Array(8), noteOnset: new Float32Array(12) });
  /** the song holds back from 4 s to `end` (or stops dead), hits land at `at` */
  const drops = (end, at, fps, stop) => {
    const T = M.makeTension(), got = [], left = at.slice();
    for (let i = 0; i < 16 * fps; i++) {
      const t = i / fps, away = t > 4 && t < end;
      const b = { hold: away && !stop ? 0.9 : 0, trend: 0, lift: 0.5, quiet: away && stop ? 1 : 0 };
      let hit = 0;
      while (left.length && left[0] <= t) { left.shift(); hit = 0.9; }
      T.update(1 / fps, b, hit);
      if (T.drop) got.push(t.toFixed(1));
    }
    return got.join(' ');
  };
  const steps = (a, b, s) => Array.from({ length: Math.round((b - a) / s) + 1 }, (_, i) => a + i * s);
  const beatsFrom = t => steps(0, 3.5, 0.5).concat(steps(t, 15, 0.5));
  for (const fps of [30, 60, 120]) {
    test(`drop: the first hit after a quiet spell, ${fps} fps`, drops(7, beatsFrom(7), fps) === '7.0', drops(7, beatsFrom(7), fps) || 'none');
    test(`drop: the first hit after a full stop, ${fps} fps`, drops(6, beatsFrom(6), fps, true) === '6.0', drops(6, beatsFrom(6), fps, true) || 'none');
    test(`drop: a one second stop is enough, half a second is not, ${fps} fps`, drops(5.1, beatsFrom(5.1), fps, true) === '5.1' && !drops(4.5, beatsFrom(4.5), fps, true), `${drops(5.1, beatsFrom(5.1), fps, true) || 'none'}, ${drops(4.5, beatsFrom(4.5), fps, true) || 'none'}`);
    test(`drop: not when the drums play through the break, ${fps} fps`, !drops(8, steps(0, 15, 0.5), fps), drops(8, steps(0, 15, 0.5), fps) || 'none');
    test(`drop: not on a hit long after the music returned, ${fps} fps`, !drops(7, beatsFrom(8), fps), drops(7, beatsFrom(8), fps) || 'none');
    test(`drop: not when a new song starts, ${fps} fps`, !drops(11, beatsFrom(11), fps, true), drops(11, beatsFrom(11), fps, true) || 'none');
  }
  /** plays [[time, 'k' kick | 's' snare | 'q' soft kick], ...], returns the beats */
  const beats = (list, fps) => {
    const beat = M.makeBeat(), got = [], left = list.slice();
    for (let i = 0; i < 12 * fps; i++) {
      const b = still();
      while (left.length && left[0][0] <= i / fps) { const k = left.shift()[1]; if (k === 's') b.snareTransient = 0.9; else b.lowTransient = k === 'k' ? 0.9 : 0.25; }
      beat.update(1 / fps, b);
      if (beat.hit || beat.nudge) got.push([beat.hit, beat.nudge]);
    }
    return got;
  };
  const every = (n, kind) => Array.from({ length: n }, (_, i) => [0.5 + i * 0.5, kind(i)]);
  for (const fps of [60, 120]) {
    const four = beats(every(20, () => 'k'), fps), rock = beats(every(20, i => (i % 2 ? 's' : 'k')), fps).slice(-2);
    const both = beats([[1, 'k'], [1.03, 's'], [2, 's'], [2.03, 'k'], [3, 'q']], fps);
    test(`beat: snares outrank kicks, kick-only stays full, together is one (${fps} fps)`,
      four.length === 20 && four.every(h => h[0] > 0.85) && rock[1][0] > 0.85 && rock[0][0] < 0.6
      && both.length === 3 && both[2][0] === 0 && both[2][1] > 0.2, `${show([four[19][0], rock[0][0], rock[1][0]])}, ${both.length} of 3`);
  }
  const at = fps => {
    const hits = M.makeHits({ band: 0.1 }), b = still();
    b.onset[2] = 0.6; b.onset[5] = 0.9; b.energy[7] = 0.01; b.onset[7] = 1; b.noteOnset[4] = 1;
    hits.update(1 / fps, b);
    const owner = hits.owner;
    for (let i = 0; i < fps / 10; i++) hits.update(1 / fps, still());
    return [owner, hits.band[5], hits.band[7], hits.note[4]];
  };
  const [a, c] = [at(60), at(120)];
  test('hits: fade alike at any frame rate, the loudest band owns, crumbs ignored',
    a[0] === 5 && a[2] === 0 && Math.abs(a[1] - 0.9 / Math.E) < 0.01 && a.every((v, i) => Math.abs(v - c[i]) < 0.01), show(a));
}

console.log(failed ? `${failed} FAILED` : 'all passed');
process.exit(failed ? 1 : 0);
