/* Multi-genre validation of the band analysis (mirrors js/band-analysis.js
 * 1:1 -- keep them in sync when tuning). For each song: kick-event quality
 * vs a PCM ground truth (1ms-resolution low-band RMS onsets), per-band
 * accent/note rates, env statistics.
 *
 * Get songs (30s iTunes previews are fine):
 *   curl -s "https://itunes.apple.com/search?term=ARTIST+TITLE&media=music&limit=1" \
 *     | python3 -c "import json,sys; print(json.load(sys.stdin)['results'][0]['previewUrl'])"
 *   curl -s -o song.m4a <previewUrl>
 *   ffmpeg -y -i song.m4a -ac 1 -ar 44100 -f f32le song.pcm
 * Run:  node tools/validate-band-analysis.cjs song1.pcm song2.pcm ...
 * Healthy numbers: GT-matched and fires-near-GT both >85%; accents 0.5-3/s
 * per band (0 is legit for continuous wash, e.g. rock cymbals); env >0.5
 * under ~50% of the time. The in-app view of the same data is the
 * "band scope - analysis debug" scene. */
const fs = require('fs');
const SR = 44100, N = 4096, HOP = SR / 60;

function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = -2 * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const ur = re[i + k], ui = im[i + k];
        const vr = re[i + k + len / 2] * cr - im[i + k + len / 2] * ci;
        const vi = re[i + k + len / 2] * ci + im[i + k + len / 2] * cr;
        re[i + k] = ur + vr; im[i + k] = ui + vi;
        re[i + k + len / 2] = ur - vr; im[i + k + len / 2] = ui - vi;
        const ncr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = ncr;
      }
    }
  }
}
const win = new Float32Array(N);
for (let i = 0; i < N; i++)
  win[i] = 0.42 - 0.5 * Math.cos(2 * Math.PI * i / N) + 0.08 * Math.cos(4 * Math.PI * i / N);
const NB = 8;
const EDGES = [30, 90, 180, 350, 700, 1400, 3000, 6000, 12000];
const REL = [0.42, 0.38, 0.32, 0.26, 0.20, 0.16, 0.12, 0.10];
const FLUX_ABS = 0.006, KICK_ABS = 0.020;
const RAW_ABS = [0.12, 0.12, 0.11, 0.11, 0.09, 0.08, 0.07, 0.055];
const binHz = SR / N;
const binOf = new Int8Array(N / 2).fill(-1), binN = new Float32Array(NB);
for (let i = 1; i < N / 2; i++) {
  const hz = i * binHz;
  for (let b = 0; b < NB; b++)
    if (hz >= EDGES[b] && hz < EDGES[b + 1]) { binOf[i] = b; binN[b]++; break; }
}

function groundTruth(pcm) {
  let lp = 0, lp2 = 0;
  const a = 1 - Math.exp(-2 * Math.PI * 150 / SR);
  const rmsWin = Math.round(SR * 0.02), step = Math.round(SR / 1000);
  const envMs = [];
  let acc = 0;
  const buf = new Float32Array(rmsWin);
  let bi = 0;
  for (let i = 0; i < pcm.length; i++) {
    lp += (pcm[i] - lp) * a;
    lp2 += (lp - lp2) * a;
    const s = lp2 * lp2;
    acc += s - buf[bi]; buf[bi] = s; bi = (bi + 1) % rmsWin;
    if (i % step === 0) envMs.push(Math.sqrt(Math.max(0, acc / rmsWin)));
  }
  const kicks = [];
  let avg = 0.01, refr = 0;
  const kAvg = 1 - Math.exp(-1 / 800);
  for (let t = 0; t < envMs.length; t++) {
    if (refr > 0) refr--;
    if (refr === 0 && envMs[t] > avg * 1.6 && envMs[t] > 0.02) { kicks.push(t); refr = 180; }
    avg += (envMs[t] - avg) * kAvg;
  }
  return kicks;
}

function runChain(pcm) {
  // mirrors js/band-analysis.js
  const raw = new Float32Array(NB), avg = new Float32Array(NB).fill(0.15);
  const env = new Float32Array(NB), envSlow = new Float32Array(NB);
  const tonal = new Float32Array(NB);
  const fluxMed = new Float32Array(NB).fill(0.01), refr = new Float32Array(NB);
  const hitBuf = Array.from({ length: NB }, () => []);
  const prevSpec = new Uint8Array(N / 2);
  let kickRef = 0.01, kickRefr = 0;
  const dt = 1 / 60;
  const frames = [];
  const re = new Float32Array(N), im = new Float32Array(N), fd = new Uint8Array(N / 2);
  for (let s = N; s + HOP < pcm.length; s += HOP) {
    // kick detector on the newest 2048 samples of the window
    const ka = 1 - Math.exp(-2 * Math.PI * 150 / SR);
    const RMSW = Math.round(SR * 0.02);
    const L = 2048;
    let lp = 0, lp2 = 0, run = 0;
    const ring = new Float32Array(L);
    for (let i = 0; i < L; i++) {
      lp += (pcm[s - L + i] - lp) * ka;
      lp2 += (lp - lp2) * ka;
      run += lp2 * lp2;
      ring[i] = run;
    }
    const rmsAt = e => Math.sqrt((ring[e] - ring[e - RMSW]) / RMSW);
    const sub = Math.round(SR * 0.0042);
    let best = 0;
    for (let p = 0; p < 5; p++) {
      const end = L - 1 - p * sub;
      if (end - RMSW < 0) break;
      best = Math.max(best, rmsAt(end));
    }
    let kickNow = 0, kickStrength = 0;
    kickRefr -= dt;
    const kbar = Math.max(kickRef * 1.6, KICK_ABS);
    if (kickRefr <= 0 && best > kbar) {
      kickNow = 1; kickRefr = 0.18;
      kickStrength = Math.min(1.3, Math.max(0.5, 0.55 + 0.5 * Math.log2(best / kbar)));
    }
    kickRef += (rmsAt(L - 1) - kickRef) * (1 - Math.exp(-dt / 0.8));
    kickRef = Math.max(0.004, kickRef);

    // spectral side
    for (let i = 0; i < N; i++) { re[i] = pcm[s - N + i] * win[i]; im[i] = 0; }
    fft(re, im);
    for (let i = 0; i < N / 2; i++) {
      const db = 20 * Math.log10(Math.hypot(re[i], im[i]) / N + 1e-12);
      fd[i] = Math.max(0, Math.min(255, Math.round(255 * (db + 100) / 70)));
    }
    const sum = new Float32Array(NB), flux = new Float32Array(NB);
    const linSum = new Float32Array(NB), logSum = new Float32Array(NB);
    for (let i = 1; i < N / 2; i++) {
      const b = binOf[i];
      if (b < 0) continue;
      const v = fd[i];
      sum[b] += v;
      const d = v - prevSpec[i];
      if (d > 0) flux[b] += d;
      linSum[b] += Math.exp(v * 0.027); logSum[b] += v * 0.027;
      prevSpec[i] = v;
    }
    const kA = 1 - Math.exp(-dt / 0.010);
    const kSlowA = 1 - Math.exp(-dt / 0.35), kSlowR = 1 - Math.exp(-dt / 0.70);
    const kTonal = 1 - Math.exp(-dt / 0.40), kAvg = 1 - Math.exp(-dt / 3.0);
    const fxArr = new Float32Array(NB), relFx = new Float32Array(NB);
    for (let b = 0; b < NB; b++) {
      const n = Math.max(1, binN[b]);
      raw[b] = sum[b] / (n * 255);
      avg[b] += (raw[b] - avg[b]) * kAvg;
      const rel = raw[b] / Math.max(avg[b], 0.02);
      const norm = Math.pow(Math.min(1, Math.max(0, (rel - 0.65) / 1.15)), 1.3)
                   * Math.min(1, raw[b] / 0.02);
      env[b] += (norm - env[b]) * (norm > env[b] ? kA : 1 - Math.exp(-dt / REL[b]));
      envSlow[b] += (norm - envSlow[b]) * (norm > envSlow[b] ? kSlowA : kSlowR);
      const flat = Math.exp(logSum[b] / n) / Math.max(1e-6, linSum[b] / n);
      tonal[b] += (Math.max(0, Math.min(1, (0.85 - flat) / 0.35)) - tonal[b]) * kTonal;
      fxArr[b] = flux[b] / (n * 255);
      relFx[b] = fxArr[b] / Math.max(fluxMed[b] * 2.0, FLUX_ABS);
    }
    const fr = { kick: kickNow, ks: kickStrength, onset: new Uint8Array(NB), acc: new Uint8Array(NB), env: Float32Array.from(env) };
    if (kickNow) { fr.onset[0] = fr.onset[1] = 1; fr.acc[0] = fr.acc[1] = 1; }
    let top1 = 2, top2 = 5;
    for (let b = 3; b <= 4; b++) if (relFx[b] > relFx[top1]) top1 = b;
    for (let b = 6; b <= 7; b++) if (relFx[b] > relFx[top2]) top2 = b;
    for (let b = 2; b < NB; b++) {
      refr[b] -= dt;
      const threshold = Math.max(fluxMed[b] * 2.0, FLUX_ABS);
      if (refr[b] <= 0 && (b === top1 || b === top2) && raw[b] > RAW_ABS[b] && fxArr[b] > threshold) {
        refr[b] = 0.16;
        fr.onset[b] = 1;
        const strength = Math.min(1.3, 0.4 + 0.4 * (fxArr[b] / threshold));
        const buf = hitBuf[b];
        buf.push(strength);
        if (buf.length > 12) buf.shift();
        const sorted = buf.slice().sort((x, y) => x - y);
        const bar = Math.max(0.72, 0.85 * sorted[Math.floor(sorted.length / 2)]);
        if (strength >= bar) fr.acc[b] = 1;
      }
      fluxMed[b] += (fxArr[b] > fluxMed[b] ? 1 : -1) * fluxMed[b] * 0.006;
      fluxMed[b] = Math.max(0.0005, fluxMed[b]);
    }
    frames.push(fr);
  }
  return frames;
}

const nameOf = ['sub', 'bass', 'lowmid', 'mid', 'himid', 'pres', 'brill', 'air'];
for (const file of process.argv.slice(2)) {
  const pcm = new Float32Array(fs.readFileSync(file).buffer);
  const gt = groundTruth(pcm).filter(t => t > 3000);
  const frames = runChain(pcm);
  const frameEndMs = f => (N + f * HOP) / (SR / 1000);
  const fires = [];
  for (let f = 0; f < frames.length; f++)
    if (frames[f].kick && frameEndMs(f) > 3000) fires.push(frameEndMs(f));
  let matched = 0;
  for (const t of gt) if (fires.some(x => Math.abs(x - t) < 60)) matched++;
  let fmatched = 0;
  for (const x of fires) if (gt.some(t => Math.abs(x - t) < 60)) fmatched++;
  const F = frames.slice(180);
  const dur = F.length / 60;
  let line = '';
  for (const b of [2, 4, 6, 7]) {
    const acc = F.reduce((a, f) => a + f.acc[b], 0) / dur;
    line += `${nameOf[b]} ${acc.toFixed(1)}/s  `;
  }
  const envStats = [0, 3, 7].map(b => {
    const e = F.map(f => f.env[b]);
    const m = e.reduce((a, x) => a + x, 0) / e.length;
    const hi = e.filter(x => x > 0.5).length / e.length;
    return `b${b} m=${m.toFixed(2)} >0.5:${(hi * 100).toFixed(0)}%`;
  }).join('  ');
  console.log(`\n=== ${file} ===`);
  console.log(`  GT low-events: ${gt.length} (${(gt.length / dur).toFixed(1)}/s)  detector fires: ${fires.length} (${(fires.length / dur).toFixed(1)}/s)`);
  console.log(`  GT matched by a fire (±60ms): ${(matched / Math.max(1, gt.length) * 100).toFixed(0)}%   fires near a GT event: ${(fmatched / Math.max(1, fires.length) * 100).toFixed(0)}%`);
  console.log(`  upper accents: ${line}`);
  console.log(`  env: ${envStats}`);
}
