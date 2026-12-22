// Scores a model against the hand taps, by what band choir's big orb would do.
//   node tapscore.cjs <dir made by mkdirm.cjs, or "now"> [song,song]
// punch = big hit, nudge = soft hit. Also played after a section 8 dB louder, and duller, as real songs change.
const fs = require('fs'), path = require('path'), { rd } = require('./dsp.cjs'), lab = require('./lab.cjs'), taps = require('./taps.cjs');
const dir = process.argv[2] || 'now', { play } = require(dir === 'now' ? '../band-harness.cjs' : `./wm_${dir}/tools/band-harness.cjs`);
const done = JSON.parse(fs.readFileSync(path.join(__dirname, '../kick-taps.json'))).done, names = process.argv[3]?.split(',') || Object.keys(done).filter(n => done[n]);
const SR = 44100, duller = p => { const a = 1 - Math.exp(-2 * Math.PI * 1200 / SR); let l = 0; return p.map(v => { l += a * (v - l); return l + (v - l) * .6; }); };
const events = (pcm, from = 0) => {
  const out = []; let k = 9, s = 9, last = 0;
  play(pcm, { sr: SR, fps: 60 }, (t, b) => {
    const dt = t - last; last = t; k += dt; s += dt; const a = b.lowTransient, c = b.snareTransient || 0, v = Math.max(s > .075 ? a : 0, k > .075 ? c : 0);
    if (a >= .4) k = 0; if (c) s = 0; if (v && t >= from) out.push({ t: t - from, v, snare: !!c });
  });
  return out;
};
const score = (ev, T) => {
  const all = [...T.snares.map(t => ({ t, s: 1 })), ...T.kicks.map(t => ({ t, s: 0 }))].filter(x => x.t > .12 && x.t < 29.8), hit = (x, e) => e.t > x.t - .03 && e.t < x.t + .12;
  const r = { snares: 0, S: 0, kicks: 0, K: 0, punch: 0, nudge: 0, wrong: 0, missed: [], extra: [] };
  for (const x of all) { const e = ev.filter(e => hit(x, e)), ok = x.s ? e.some(e => e.v >= .4) : e.length > 0; r[x.s ? 'S' : 'K']++; if (ok) r[x.s ? 'snares' : 'kicks']++; else r.missed.push((x.s ? 's' : 'k') + x.t.toFixed(2)); if (!x.s && e.some(e => e.snare) && !all.some(y => y.s && Math.abs(y.t - x.t) < .1)) r.wrong++; }
  for (const e of ev) if (e.t > .25 && e.t < 29.8 && !all.some(x => hit(x, e))) { r[e.v >= .4 ? 'punch' : 'nudge']++; r.extra.push(e.t.toFixed(2) + (e.v >= .4 ? '' : '~')); }
  return r;
};
module.exports = { events, score };
const sum = {}, KEYS = ['snares', 'S', 'kicks', 'K', 'punch', 'nudge', 'wrong'];
const line = r => `snares ${r.snares}/${r.S}  kicks ${r.kicks}/${r.K}  false punches ${r.punch}  false nudges ${r.nudge}  kicks shown as snares ${r.wrong}`;
for (const n of names) {
  const p = rd(`${__dirname}/previews/${n}.pcm`), T = taps(n, lab(n).all); if (!T) continue;
  const loud = new Float32Array(10 * SR + p.length); for (let i = 0; i < 10 * SR; i++) loud[i] = p[(18 * SR + i) % p.length]; for (let i = 0; i < p.length; i++) loud[10 * SR + i] = p[i] * .398;
  const R = { normal: score(events(p), T), 'after louder': score(events(loud, 10), T), duller: score(events(duller(p)), T) };
  for (const c in R) { sum[c] ||= Object.fromEntries(KEYS.map(k => [k, 0])); for (const k of KEYS) sum[c][k] += R[c][k]; }
  if (process.env.JSON) continue; const r = R.normal; console.log(n.padEnd(11), line(r)); if (process.env.V) console.log('   missed', r.missed.join(' ') || '-', '\n   extra ', r.extra.join(' ') || '-');
}
if (process.env.JSON) console.log(JSON.stringify(sum)); else for (const c in sum) console.log('ALL ' + c.padEnd(13), line(sum[c]));
