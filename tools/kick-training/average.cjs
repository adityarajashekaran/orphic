// average.cjs A B weightOfB OUT [song left out|none]: two snare models into one
const fs = require('fs'), [A, B, w, O, h = 'none'] = process.argv.slice(2);
const file = t => `${__dirname}/models/snare${t}_${h}_0.json`, load = t => JSON.parse(fs.readFileSync(file(t))), a = load(A), b = load(B), out = {};
for (const k of ['early', 'late']) {
  const x = a[k], y = b[k];
  if (JSON.stringify(x.bins) !== JSON.stringify(y.bins)) throw new Error('these models listen at different times');
  out[k] = { at: x.at, bins: x.bins, w: [...x.w, ...y.w], b: [...x.b, ...y.b], v: [...x.v.map(v => v * (1 - w)), ...y.v.map(v => v * w)], c: x.c * (1 - w) + y.c * w };
}
fs.writeFileSync(file(O), JSON.stringify(out));
