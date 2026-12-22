/* Tests for everything the audio engine measures besides drum hits (those are in
 * test-band-analysis.cjs), on signals whose answer is known.   npm run test:audio */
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
let failed = 0;
function test(name, ok, detail) {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name} (${detail})`);
}
const show = a => a.map(v => v.toFixed(2)).join(' ');

// ---- lift: where this passage sits in the song ----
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
{ // a song ending, a gap, another starting: no jumps
  let last = 0.5, jump = 0;
  play(band(40, t => (t < 14 ? 1 : t < 22 ? 4 : t < 30 ? 0 : 2)), { sr: SR, spectrum: true }, (t, b) => { jump = Math.max(jump, Math.abs(b.lift - last)); last = b.lift; });
  test('lift never jumps', jump < 0.06, `largest step in one frame ${jump.toFixed(3)}`);
}

console.log(failed ? `${failed} FAILED` : 'all passed');
process.exit(failed ? 1 : 0);
