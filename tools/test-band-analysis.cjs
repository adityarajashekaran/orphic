/* Kick and snare detector tests on signals whose true events are known exactly, run
 * through the real js/band-analysis.js.   npm run test:audio
 * Every case runs at several refresh rates: the answer must not change.
 * `node tools/test-band-analysis.cjs 2/4` runs the second quarter only. */
const { drums, kicks } = require('./band-harness.cjs');
const TAU = 2 * Math.PI, SECS = 8, WARM = 0.9;
const LATE = 0.055; // a kick must be reported within this long, plus one frame

let SR = 48000;
const silence = () => new Float32Array(SECS * SR);
function note(p, t, dur, hz, amp, { harmonics = 1, attack = 0.01 } = {}) {
  const o = Math.round(t * SR);
  for (let i = 0; i < dur * SR && o + i < p.length; i++) {
    const s = i / SR;
    let v = 0;
    for (let h = 1; h <= harmonics; h++) v += Math.sin(TAU * hz * h * s) / h;
    p[o + i] += amp * Math.min(1, s / attack) * Math.min(1, (dur - s) / 0.02) * v;
  }
}
function kick(p, t, amp = 0.7, tail = 0.07, stop = Infinity) { // 160 -> 50 Hz sweep, like a real one
  const o = Math.round(t * SR);
  for (let i = 0, ph = 0; i < Math.min(stop, tail * 5) * SR && o + i < p.length; i++) {
    const s = i / SR;
    ph += TAU * (50 + 110 * Math.exp(-s / 0.02)) / SR;
    p[o + i] += amp * Math.sin(ph) * Math.exp(-s / tail);
  }
}
function hat(p, t) {
  const o = Math.round(t * SR);
  for (let i = 0, last = 0, seed = 1; i < 0.1 * SR && o + i < p.length; i++) {
    seed = (seed * 16807) % 2147483647;
    const n = seed / 1073741823.5 - 1;
    p[o + i] += 0.15 * (n - last) * Math.exp(-i / SR / 0.02); last = n;
  }
}
function drawSnare(p, t) {
  const o = Math.round(t * SR);
  for (let i = 0, seed = 5; i < 0.25 * SR && o + i < p.length; i++) {
    const s = i / SR; seed = (seed * 16807) % 2147483647;
    p[o + i] += 0.3 * Math.sin(TAU * 200 * s) * Math.exp(-s / 0.05)
              + 0.25 * (seed / 1073741823.5 - 1) * Math.exp(-s / 0.06);
  }
}
/** kick pairs `gap` seconds apart; `cut`: the second chokes the first, as a
 *  retriggered drum sample does */
function pairs(gap, tail, { second = 1, cut, under } = {}) {
  return () => {
    const pcm = silence(), truth = [];
    if (under) under(pcm);
    for (let t = 1.03; t < SECS - 0.5; t += 1.23) {
      truth.push(t, t + gap);
      kick(pcm, t, 0.7, tail, cut ? gap : Infinity);
      kick(pcm, t + gap, 0.7 * second, tail);
    }
    return { pcm, truth };
  };
}
/** kicks every `gap` seconds over whatever `under` draws */
function beat(gap, under, { amp, tail, gain = 1 } = {}) {
  return () => {
    const pcm = silence(), truth = [];
    if (under) under(pcm);
    for (let t = 1.03; t < SECS - 0.2; t += gap) { truth.push(t); kick(pcm, t, amp, tail); }
    for (let i = 0; i < pcm.length; i++) pcm[i] *= gain;
    return { pcm, truth };
  };
}
/** snares every `gap` seconds from `from`, on top of another case; they must
 *  be reported as snares, and only they. `stray`: how many may read as kicks too */
function snares(from, gap, make, stray = 0) {
  return () => {
    const c = make(), snare = [];
    for (let t = from; t < SECS - 0.3; t += gap) { snare.push(t); drawSnare(c.pcm, t); }
    return { ...c, snare, ...(stray && { may: snare, stray }) };
  };
}
const held = (amp, hz = 55, o) => p => note(p, 0, SECS, hz, amp, o);
const bare = () => ({ pcm: silence(), truth: [] });
const only = (draw, truth = [], may = []) => () => { const pcm = silence(); draw(pcm); return { pcm, truth, may }; };

const CASES = {
  // sustained bass alone: not a kick. A loud note out of dead silence may count once
  // where it starts (`may`), nothing after it ever does
  'held 41 Hz note': only(p => note(p, 1, 7, 41, 0.4)),
  'held 55 Hz note': only(p => note(p, 1, 7, 55, 0.4)),
  'held 110 Hz note': only(p => note(p, 1, 7, 110, 0.4), [], [1]),
  'held bass fifth': only(p => { note(p, 1, 7, 55, 0.2); note(p, 1, 7, 82.4, 0.2); }, [], [1]),
  'held saw bass': only(p => note(p, 1, 7, 49, 0.35, { harmonics: 8 }), [], [1]),
  'detuned bass': only(p => { note(p, 1, 7, 50, 0.3); note(p, 1, 7, 54, 0.1); }),
  'plucked bassline': only(p => { for (let n = 1; n < 8; n++) note(p, n, 0.8, [55, 65.4, 49, 73.4][n % 4], 0.3); }),
  'bass wobble, as loud as a kick': only(p => {
    note(p, 1, 7, 45, 0.6, { harmonics: 2 });
    for (let i = SR; i < p.length; i++) p[i] *= 0.5 - 0.5 * Math.cos(TAU * 4.6 * (i / SR - 1));
  }),
  'soft bass notes between kicks': beat(0.9, p => { for (let t = 1.48; t < SECS - 0.5; t += 0.9) note(p, t, 0.3, 55, 0.15, { harmonics: 3 }); }), // (a sharp pluck as big as the kick can still pass)
  // kicks alone
  'four on the floor': beat(0.47),
  'with hats': beat(0.5, p => { for (let t = 0.28; t < SECS; t += 0.5) hat(p, t); }),
  'long 808 tails': beat(0.61, null, { tail: 0.5 }),
  '174 bpm eighths': beat(0.172),
  '8 per second roll': beat(0.125, null, { tail: 0.03 }),
  'quiet (-20 dB)': beat(0.47, null, { gain: 0.1 }),
  'very quiet (-40 dB), as a player turned right down sends it': beat(0.47, null, { gain: 0.01 }),
  'very quiet (-40 dB), snares too': () => { const c = snares(1.53, 1, beat(1))(); for (let i = 0; i < c.pcm.length; i++) c.pcm[i] *= 0.01; return c; },
  // two kicks close together (the second lands while the first still booms)
  'doubles 107 ms (trap, 140 bpm)': pairs(0.107, 0.15),
  'doubles 130 ms': pairs(0.13, 0.15),
  'doubles 165 ms, long tail': pairs(0.165, 0.3),
  'doubles 130 ms, first cut off': pairs(0.13, 0.3, { cut: true }),
  'doubles 165 ms, first cut off': pairs(0.165, 0.5, { cut: true }),
  'doubles 180 ms, softer second': pairs(0.18, 0.15, { second: 0.75 }),
  'doubles 165 ms over held bass': pairs(0.165, 0.15, { under: p => note(p, 0, SECS, 55, 0.2) }),
  // snares: never a kick (cases without any must report none)
  // (known weakness: with nothing else playing, one now and then reads as a kick too)
  'snares alone': snares(1.2, 0.5, bare, 2),
  'snare over held bass': snares(1.2, 0.5, only(p => note(p, 0, SECS, 49, 0.3, { harmonics: 4 }))),
  'kick then snare 200 ms later': snares(1.23, 0.94, beat(0.94, null, { tail: 0.12 })),
  'kick, snare and held bass': snares(1.28, 0.94, beat(0.94, held(0.2, 49), { tail: 0.12 })),
  'boom clap at 120 bpm': snares(1.53, 1, beat(1)),
  'hats alone': only(p => { for (let t = 1; t < SECS; t += 0.25) hat(p, t); }),
  // kicks DURING sustained bass
  'kicks over soft bass': beat(0.47, held(0.2)),
  'kicks over medium bass': beat(0.47, held(0.3)),
  'kicks over loud bass': beat(0.47, held(0.4)),
  'kicks over saw bass': beat(0.47, held(0.35, 49, { harmonics: 8 })),
};
const CLOCKS = [
  { fps: 30 }, { fps: 60 }, { fps: 90 }, { fps: 120 }, { fps: 144 },
  { fps: 60, jitter: 0.5, chunk: 0.01 }, { fps: 120, jitter: 0.5, chunk: 0.01 }, // as live capture behaves
];

const [PART, PARTS] = (process.argv[2] || '1/1').split('/').map(Number);
let turn = 0;
const mine = () => turn++ % PARTS === PART - 1;
let failed = 0;
function check(name, clock, got, truth, may = [], stray = may.length) {
  const late = (k, t) => k.t >= t - 0.012 && k.t < t + LATE + 1 / clock.fps;
  const fires = got.filter(k => k.t > WARM);
  for (const t of may) { const i = fires.findIndex(k => late(k, t)); if (i >= 0 && stray-- > 0) fires.splice(i, 1); }
  const used = new Set();
  let hits = 0;
  for (const t of truth) {
    const i = fires.findIndex((k, j) => !used.has(j) && late(k, t));
    if (i >= 0) { used.add(i); hits++; }
  }
  const ok = hits === truth.length && used.size === fires.length;
  if (!ok) {
    failed++;
    console.log(`FAIL ${name} ${JSON.stringify(clock)}: caught ${hits}/${truth.length}, false ${fires.length - used.size}`);
  }
  return ok;
}

for (const [name, make] of Object.entries(CASES)) {
  if (!mine()) continue;
  SR = 48000;
  const { pcm, truth, may, stray, snare = [] } = make();
  const ok = CLOCKS.map(c => {
    const got = drums(pcm, { ...c, sr: SR });
    const k = check(name, c, got.kicks, truth, may, stray), s = check(`${name} (snares)`, c, got.snares, snare);
    return k && s;
  }).every(Boolean);
  if (ok) console.log(`ok   ${name}`);
}
for (SR of [44100, 96000]) { // other output devices
  if (!mine()) continue;
  const { pcm, truth } = CASES['kicks over medium bass']();
  if (check(`${SR} Hz device`, { fps: 60 }, kicks(pcm, { sr: SR }), truth)) console.log(`ok   ${SR} Hz device`);
}
SR = 48000;
if (mine()) { // soft kicks between main ones: heard, but marked as soft (below 0.4)
  const pcm = silence(), soft = t => (t - 1) % 1 > 0.4;
  for (let t = 1; t < SECS - 0.6; t++) { kick(pcm, t); kick(pcm, t + 0.5, 0.3); }
  const wrong = kicks(pcm).filter(k => k.t > 2 && (k.s < 0.4) !== soft(k.t)).length;
  if (wrong) failed++;
  console.log(`${wrong ? 'FAIL' : 'ok  '} soft kicks between main ones (${wrong} judged wrong)`);
}
if (mine()) { // a quiet section straight after a loud one: its drums are just as clear
  for (const db of [-8, -12]) { // (scored from a second after the drop)
    const pcm = silence(), k = [], s = [];
    for (let t = 0.5; t < SECS - 0.6; t++) { kick(pcm, t); drawSnare(pcm, t + 0.5); if (t > 5) { k.push(t); s.push(t + 0.5); } }
    for (let i = 4 * SR; i < pcm.length; i++) pcm[i] *= 10 ** (db / 20);
    const got = drums(pcm), late = a => a.filter(x => x.t > 5.3);
    const ok = check(`${-db} dB quieter section`, { fps: 60 }, late(got.kicks), k)
             & check(`${-db} dB quieter section (snares)`, { fps: 60 }, late(got.snares), s);
    if (ok) console.log(`ok   ${-db} dB quieter section`);
  }
}
if (mine()) { // strummed and picked guitar with no drums: next to nothing may fire
  const { make } = require('./guitar.cjs'), got = { kicks: 0, snares: 0 };
  for (let id = 9000; id < 9008; id++) { const d = drums(make(id), { sr: 44100 }); got.kicks += d.kicks.length; got.snares += d.snares.length; }
  const ok = got.kicks + got.snares <= 4;
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} guitar without drums (${got.kicks} kicks, ${got.snares} snares in 112 s)`);
}

if (mine()) { // a plucked bass with no drums: a few notes may pass for kicks, not most
  const { makeBass, SEC } = require('./guitar.cjs');
  let heard = 0;
  for (let i = 1; i <= 6; i++) heard += drums(makeBass(i), { sr: 44100 }).kicks.length;
  const ok = heard <= 35; // (79 before a doubtful kick needed a beat around it)
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} plucked bass without drums (${heard} kicks in ${6 * SEC} s)`);
}
if (mine()) { // the synthetic stand-in must stay off for real audio, on for screenshot mode
  const bassFast = t => Math.max(0, Math.sin(t * 4)) * 0.8;
  const real = kicks(silence(), { bassFast }).length, synth = kicks(silence(), { bassFast, synthetic: true }).length;
  const ok = real === 0 && synth > 0;
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} synthetic stand-in (real audio ${real}, screenshot mode ${synth})`);
}
console.log(failed ? `${failed} FAILED` : 'all passed');
process.exit(failed ? 1 : 0);
