/* Real-song check of js/band-analysis.js (the real file, via band-harness).
 * For signals with exactly known answers see test-band-analysis.cjs; songs have
 * no such truth, so this compares against an OFFLINE reference that can look
 * ahead: moments where the low end sits clearly higher for the next 50ms than
 * at any point in the 100ms before. Treat it as a comparison, not a score.
 *
 * Get a song into the right format (mono f32le 44100Hz):
 *   ffmpeg -y -i song.m4a -ac 1 -ar 44100 -f f32le song.pcm
 * Run:  node tools/validate-band-analysis.cjs song1.pcm song2.pcm ...
 *       --engine <file>   check another version of band-analysis.js
 * Healthy: 60 and 120fps agree on nearly every kick; most fires near a
 * reference event. The in-app view of the same data is the "band scope" scene. */
const fs = require('fs');
const { play, kicks } = require('./band-harness.cjs');
const SR = 44100, SKIP = 3; // seconds of warm-up to ignore

function reference(pcm) {
  // 1ms grid of low-band RMS over a short 10ms window
  const a = 1 - Math.exp(-2 * Math.PI * 150 / SR), step = SR / 1000;
  const cum = new Float64Array(pcm.length + 1);
  for (let i = 0, lp = 0, lp2 = 0; i < pcm.length; i++) {
    lp += (pcm[i] - lp) * a; lp2 += (lp - lp2) * a;
    cum[i + 1] = cum[i] + lp2 * lp2;
  }
  const rms = (from, to) => { // ms
    const x = Math.max(0, Math.round(from * step)), y = Math.min(pcm.length, Math.round(to * step));
    return y > x ? Math.sqrt((cum[y] - cum[x]) / (y - x)) : 0;
  };
  const ms = Math.floor(pcm.length / step), jump = new Float32Array(ms);
  for (let t = 100; t < ms - 50; t++) {
    const after = rms(t, t + 50);
    if (after < 0.02) continue;
    let before = 0;
    for (let k = 0; k < 4; k++) before = Math.max(before, rms(t - 100 + k * 25, t - 75 + k * 25));
    jump[t] = after / Math.max(before, 0.004);
  }
  const out = [];
  for (let t = 100; t < ms; t++) {
    if (jump[t] < 1.25) continue;
    let top = true;
    for (let k = -80; k <= 80 && top; k++) if (jump[t + k] > jump[t]) top = false;
    if (top) { out.push(t / 1000); t += 80; }
  }
  return out;
}

const args = process.argv.slice(2);
const e = args.indexOf('--engine');
const file = e >= 0 ? args.splice(e, 2)[1] : undefined;
const pct = (n, d) => `${Math.round(100 * n / Math.max(1, d))}%`;
const near = (t, list) => list.some(x => Math.abs(x - t) < 0.07);

for (const song of args) {
  const b = fs.readFileSync(song);
  const pcm = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + (b.length & ~3)));
  const at = fps => kicks(pcm, { sr: SR, fps, file }).map(k => k.t).filter(t => t > SKIP);
  const ref = reference(pcm).filter(t => t > SKIP), k60 = at(60), k120 = at(120);
  const secs = pcm.length / SR - SKIP;
  const onsets = new Float32Array(8), held = new Uint8Array(8), env = new Float32Array(8);
  let frames = 0;
  play(pcm, { sr: SR, file, spectrum: true }, (t, bands) => {
    if (t <= SKIP) return;
    frames++;
    for (let i = 0; i < 8; i++) {
      const on = bands.onset[i] > 0.35;
      if (on && !held[i]) onsets[i]++;
      held[i] = on; env[i] += bands.env[i];
    }
  });
  console.log(`\n=== ${song} ===`);
  console.log(`  kicks: ${k60.length} at 60fps, ${k120.length} at 120fps; agree ${pct(k60.filter(t => near(t, k120)).length + k120.filter(t => near(t, k60)).length, k60.length + k120.length)}`);
  console.log(`  reference: ${ref.length} low-end jumps; caught ${pct(ref.filter(t => near(t, k60)).length, ref.length)}, fires near one ${pct(k60.filter(t => near(t, ref)).length, k60.length)}`);
  console.log(`  onsets/s per band: ${[...onsets].map(n => (n / secs).toFixed(1)).join(' ')}   mean env: ${[...env].map(n => (n / frames).toFixed(2)).join(' ')}`);
}
