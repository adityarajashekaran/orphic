// False hits where there are no drums at all. node drumless.cjs <wm dir made by mkdirm.cjs|now> [song ...]
// 'kept' = the hits fall away from every real drum, so Demucs bleed can't explain them.
const fs = require('fs'), w = process.argv[2], d = w === 'now' ? __dirname + '/../..' : __dirname + '/wm_' + w;
const { play } = require(d + '/tools/band-harness.cjs'), { rd } = require('./dsp.cjs'), lab = require('./lab.cjs'), { make, SEC } = require('../guitar.cjs');
const songs = process.argv.length > 3 ? process.argv.slice(3) : ['ppc','prayer','golden','badguy','humble','atw','limit','tarantula','billiejean','bluemonday','sevennation','showmelove'];
const count = (p, skip) => { let k = 0, soft = 0, s = 0; play(p, { sr: 44100 }, (t, b) => { if (skip.some(x => t > x - .04 && t < x + .13)) return; if (b.lowTransient >= .4) k++; else if (b.lowTransient) soft++; if (b.snareTransient) s++; }); return [k, soft, s]; };
const tot = {}, add = (n, v) => { const o = tot[n] ||= [0, 0, 0]; v.forEach((x, i) => o[i] += x); };
for (const n of songs) {
  const m = rd('previews/' + n + '.pcm'), q = rd('demucs/' + n + '.drums.pcm'), hits = lab(n).all.map(x => x.t);
  const back = m.map((v, i) => v - (q[i] || 0)); add('song without drums', count(back, hits));
}
for (let i = 9000; i < 9024; i++) add('made-up guitar (24 clips)', count(make(i), []));
if (process.env.JSON) console.log(JSON.stringify(tot)); else for (const n in tot) console.log(w.padEnd(10), n.padEnd(28), `kicks ${tot[n][0]}  soft ${tot[n][1]}  snares ${tot[n][2]}`);
