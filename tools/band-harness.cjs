/* Shared by the audio tools: loads the REAL js/band-analysis.js (never a copy)
 * and plays PCM through it the way the app does, at any frame rate. */
const fs = require('fs'), path = require('path');

const FFT = 4096;
const ENGINE = path.join(__dirname, '../js/band-analysis.js');
const MODEL = path.join(__dirname, '../js/kick-model.js');
const PARTS = ['band-onsets.js', 'band-notes.js', 'beat-clock.js'].map(f => path.join(__dirname, '../js', f));

function loadBandAnalysis(file = ENGINE, model = MODEL) {
  const window = { ORPHIC: {} };
  for (const src of [model, ...PARTS, file]) new Function('window', fs.readFileSync(src, 'utf8'))(window);
  return window.ORPHIC.BandAnalysis();
}

const win = new Float64Array(FFT), cos = new Float64Array(FFT / 2), sin = new Float64Array(FFT / 2);
for (let i = 0; i < FFT; i++)
  win[i] = 0.42 - 0.5 * Math.cos(2 * Math.PI * i / FFT) + 0.08 * Math.cos(4 * Math.PI * i / FFT);
for (let i = 0; i < FFT / 2; i++) {
  cos[i] = Math.cos(2 * Math.PI * i / FFT); sin[i] = -Math.sin(2 * Math.PI * i / FFT);
}
const re = new Float64Array(FFT), im = new Float64Array(FFT);

/** Same output as AnalyserNode.getByteFrequencyData with smoothing 0 (and, in `specDb`,
 *  getFloatFrequencyData). */
function byteSpectrum(td, fd, specDb) {
  for (let i = 0; i < FFT; i++) { re[i] = td[i] * win[i]; im[i] = 0; }
  for (let i = 1, j = 0; i < FFT; i++) {
    let bit = FFT >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { const t = re[i]; re[i] = re[j]; re[j] = t; } // input is real
  }
  for (let len = 2; len <= FFT; len <<= 1) {
    const h = len >> 1, st = FFT / len;
    for (let i = 0; i < FFT; i += len) for (let k = 0; k < h; k++) {
      const c = cos[k * st], s = sin[k * st], a = i + k, b = a + h;
      const vr = re[b] * c - im[b] * s, vi = re[b] * s + im[b] * c;
      re[b] = re[a] - vr; im[b] = im[a] - vi; re[a] += vr; im[a] += vi;
    }
  }
  for (let i = 0; i < fd.length; i++) {
    const db = 20 * Math.log10(Math.hypot(re[i], im[i]) / FFT + 1e-12);
    if (specDb) specDb[i] = db;
    fd[i] = Math.max(0, Math.min(255, Math.floor(255 * (db + 100) / 70)));
  }
}

/** Play `pcm` and call onFrame(seconds, bands) every frame.
 *  opts: sr, fps, file (engine to load), model (its kick model), spectrum (false skips the FFT when
 *  only the kick detector matters), bassFast(t), synthetic,
 *  sides ([left, right] PCM, when `pcm` is their mix),
 *  jitter (0..1 random frame-time variation), chunk (seconds: live capture
 *  delivers audio in bursts, so the newest sample can lag the frame clock) */
function play(pcm, opts, onFrame) {
  const { sr = 48000, fps = 60, file, spectrum = false, bassFast, synthetic, jitter = 0, chunk = 0, model } = opts;
  const bands = loadBandAnalysis(file, model);
  const engine = { freqData: new Uint8Array(FFT / 2), timeData: null, specDb: new Float32Array(FFT / 2), binHz: sr / FFT };
  const sides = opts.sides && opts.sides.map(p => { const o = new Float32Array(FFT + p.length + sr); o.set(p, FFT); return o; });
  if (sides) { engine.leftData = new Uint8Array(FFT / 2); engine.rightData = new Uint8Array(FFT / 2); }
  const f = { bassFast: 0 }, secs = pcm.length / sr;
  const padded = new Float32Array(FFT + pcm.length + sr); // silence either side
  padded.set(pcm, FFT);
  let seed = 7;
  for (let t = 0; t < secs;) {
    seed = (seed * 16807) % 2147483647;
    const dt = Math.min(0.05, (1 + jitter * (2 * seed / 2147483647 - 1)) / fps);
    t += dt;
    const end = Math.floor((chunk ? Math.floor(t / chunk) * chunk : t) * sr);
    engine.timeData = padded.subarray(end, end + FFT); // the FFT samples before `end`
    if (spectrum) byteSpectrum(engine.timeData, engine.freqData, engine.specDb);
    if (sides) sides.forEach((s, i) => byteSpectrum(s.subarray(end, end + FFT), i ? engine.rightData : engine.leftData));
    if (bassFast) f.bassFast = bassFast(t);
    bands.update(dt, { engine, f, synthetic });
    onFrame(t, bands);
  }
}

/** Times and strengths of every kick and every snare. */
function drums(pcm, opts = {}) {
  const kicks = [], snares = [];
  play(pcm, opts, (t, b) => {
    if (b.lowTransient > 0) kicks.push({ t, s: b.lowTransient });
    if (b.snareTransient > 0) snares.push({ t, s: b.snareTransient });
  });
  return { kicks, snares };
}
const kicks = (pcm, opts) => drums(pcm, opts).kicks;

module.exports = { play, drums, kicks };
