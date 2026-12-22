// Adds training mixes for songs that have none yet: the song itself, its drums alone, its bass
// alone, and its drums over other songs' backing (and theirs over its). Existing lines stay.
const fs = require('fs'), F = __dirname + '/jobs.txt', names = Object.keys(require('./songs.json'));
const lines = fs.existsSync(F) ? fs.readFileSync(F, 'utf8').trim().split('\n') : [], known = names.filter(n => lines.includes(`${n},${n},0`));
const G = require('./gold.json'), Q = require('./snares.json'), drumless = n => !G[n].T.length && !Q[n].snares.length;
let seed = 7 + lines.length;
const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, db = () => (rnd() * 9 - 3).toFixed(1);
for (const n of names) {
  if (known.includes(n) || lines.includes(`-,${n},nodrums`)) continue;
  if (drumless(n)) { // nothing here is a drum: alone, and under other songs' drums
    lines.push(`-,${n},nodrums`);
    for (const o of [...known].sort(() => rnd() - 0.5).slice(0, 8)) lines.push(`${o},${n},${db()}`);
    console.log('added', n, '(no drums)');
    continue;
  }
  lines.push(`${n},${n},0`, `${n},-,0`, `-,${n},0`, `-,${n},nodrums`);
  for (const o of [...known].sort(() => rnd() - 0.5).slice(0, 5)) lines.push(`${n},${o},${db()}`, `${o},${n},${db()}`);
  known.push(n);
  console.log('added', n);
}
fs.writeFileSync(F, lines.join('\n') + '\n');
