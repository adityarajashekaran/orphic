// Drumless guitar: strummed and picked plucked strings (Karplus-Strong), some with a voice or bass.
// Nothing in here is a drum. make(id) -> 14 s of mono audio at 44.1 kHz.
const sr = 44100, TP = 2 * Math.PI, SEC = 14;
const SHAPES = [[40,47,52,56,59,64],[45,52,57,61,64],[50,57,62,66],[43,47,50,55,59,67],[48,52,55,60,64],[40,47,52,55,59,64],[45,52,57,60,64],[50,57,62,65]];
function make(id) {
  let r = id * 7919 + 101; for (let i = 0; i < 9; i++) r = r * 16807 % 2147483647;
  const R = (a = 0, b = 1) => a + (b - a) * ((r = r * 16807 % 2147483647) / 2147483647);
  const p = new Float32Array(SEC * sr);
  const bright = R(.25, .9), decay = R(.990, .9985), body = R(0, .9), bodyHz = R(90, 130), pick = R(0, .5), capo = R(0, 6) | 0;
  // one string: noise burst round a tuned, damped loop
  const string = (t, midi, amp, len, mute) => {
    const n = sr / (440 * Math.pow(2, (midi + capo - 69) / 12)), N = Math.floor(n), buf = new Float32Array(N + 1); let l = 0;
    for (let i = 0; i <= N; i++) { l += bright * ((R() * 2 - 1) - l); buf[i] = l; }
    const o = t * sr | 0, d = mute ? decay * .93 : decay; let i = 0, prev = 0;
    for (let k = 0; k < len * sr && o + k < p.length; k++) {
      const a = buf[i], b = buf[(i + 1) % (N + 1)], v = a + (b - a) * (n - N);
      p[o + k] += amp * v * Math.min(1, (len * sr - k) / 400);
      buf[i] = d * (.5 * (v + prev)); prev = v; i = (i + 1) % (N + 1);
    }
  };
  // the guitar's box answers a hard strum with a short low thump
  const thump = (t, a) => { const o = t * sr | 0; for (let i = 0; i < .25 * sr && o + i < p.length; i++) p[o + i] += a * body * .5 * Math.sin(TP * bodyHz * i / sr) * Math.min(1, i / 130) * Math.exp(-i / sr / .05); };
  const scrape = (t, a) => { const o = t * sr | 0; let l = 0; for (let i = 0; i < .012 * sr && o + i < p.length; i++) { const q = R() * 2 - 1; p[o + i] += a * pick * .4 * (q - l) * Math.exp(-i / sr / .004); l = q; } };
  const beat = R(.36, .72), style = id % 3; let chord = SHAPES[R(0, 8) | 0], k = 0;
  for (let t = .4; t < SEC - .8; t += beat / 2, k++) {
    if (k % 8 === 0) chord = SHAPES[R(0, 8) | 0];
    if (style === 1) { // picked
      string(t, chord[k % 4 === 0 ? 0 : 1 + (R(0, chord.length - 1) | 0)], .4 * R(.6, 1), 1.6); scrape(t, .3);
    } else if (k % 2 === 0 || R() < .55) { // strummed, down on the beat, up between
      const down = k % 2 === 0, a = (k % 4 === 0 ? .34 : .24) * R(.7, 1), mute = style === 2 && R() < .4, gap = R(.003, .014);
      const notes = down ? chord : chord.slice(-3).reverse();
      notes.forEach((m, j) => string(t + j * gap, m, a, mute ? .25 : 1.4, mute)); scrape(t, a); if (down) thump(t, a);
    }
  }
  if (id % 4 === 1) { const va = R(.08, .3); for (let t = 1; t < SEC - 1;) { const d = R(.2, .9), f = R(110, 330), br = R(600, 2600); const o = t * sr | 0; for (let i = 0; i < d * sr && o + i < p.length; i++) { const s = i / sr; let v = 0; for (let h = 1; h < 14; h++) { const q = (h * f - br) / 500; v += Math.sin(TP * f * h * s + .3 * Math.sin(TP * 5 * s)) * (1 / h + .5 * Math.exp(-q * q)); } p[o + i] += va * v * Math.min(1, s / .03) * Math.min(1, (d - s) / .06); } t += d + R(.05, .6); } }
  let top = 0; for (const v of p) top = Math.max(top, Math.abs(v)); const g = Math.pow(10, R(-18, -1) / 20) / top; for (let i = 0; i < p.length; i++) p[i] *= g;
  return p;
}
/** Plucked acoustic bass, alone: every note starts with a finger's knock. No drums either. */
function makeBass(id) {
  let r = id * 7919 + 1;
  const R = () => (r = r * 16807 % 2147483647) / 2147483647;
  const p = new Float32Array(SEC * sr), bright = 0.5 + R() * 0.9, knock = 0.1 + R() * 0.5, step = 0.28 + R() * 0.3;
  for (let t = 0.5; t < SEC - 1; t += step * (R() < 0.3 ? 2 : 1)) {
    const f = 41 * Math.pow(2, Math.floor(R() * 20) / 12), gain = 0.25 + R() * 0.2, ring = 0.25 + R() * 0.5, ph = R() * 6, o = Math.round(t * sr);
    let finger = 0;
    for (let i = 0; i < 1.2 * sr && o + i < p.length; i++) {
      const u = i / sr; let v = 0;
      for (let h = 1; h <= 9; h++) v += Math.sin(TP * f * h * u + ph * h) * Math.pow(h, bright * 0.5 - 1.6) * Math.exp(-u * (1 + h * 0.7) / ring);
      finger += (R() * 2 - 1 - finger) * 0.06;
      p[o + i] += gain * Math.min(1, u / 0.004) * (v + knock * 4 * finger * Math.exp(-u / 0.018));
    }
  }
  return p;
}
module.exports = { make, makeBass, SEC };
