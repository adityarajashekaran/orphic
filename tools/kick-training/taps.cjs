// Hand taps are the ground truth: big = snare or clap, small = kick. Only songs marked
// finished on the tap page count, so a half-tapped one can't teach "no drums here".
// Taps are a little late and uneven, so each moves to the drum attack nearest to it.
const { existsSync, readFileSync } = require('fs'), path = require('path');
const FILE = path.join(__dirname, '../kick-taps.json');
module.exports = (name, attacks) => {
  const all = existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : {};
  if (!all.done?.[name]) return null;
  const snap = list => [...new Set((list || []).map(t => {
    const near = attacks.reduce((b, a) => (Math.abs(a.t - t) < Math.abs(b - t) ? a.t : b), Infinity);
    return Math.abs(near - t) < 0.12 ? near : t;
  }))].sort((a, b) => a - b);
  return { snares: snap(all[name]), kicks: snap(all.small?.[name]) };
};
