/* ORPHIC — shared scene helpers: audio uniforms + common GLSL chunks */
(function () {
  'use strict';
  const M = window.ORPHIC = window.ORPHIC || {};

  /** Scene registry — scene files self-register, main.js consumes. */
  M.scenes = M.scenes || [];
  M.registerScene = function (def) { M.scenes.push(def); };

  /** Set the standard audio uniform block on a program (call after prog.use()). */
  M.audioUniforms = function (prog, audio, t) {
    const f = audio.f;
    prog.f('uTime', t)
        .f('uBass', f.bass).f('uBassFast', f.bassFast)
        .f('uMid', f.mid).f('uTreble', f.treble)
        .f('uLevel', f.level)
        .f('uOnset', f.onset).f('uBeat', f.beat)
        .f('uBeatPhase', f.beatPhase)
        .f('uCentroid', f.centroid).f('uFlux', f.flux)
        .f('uPitch', f.pitchNorm).f('uVoiced', f.voiced)
        .f('uSpeech', audio.c.speechProb)
        .f('uPhaseLevel', f.phaseLevel).f('uPhaseBass', f.phaseBass)
        .f('uPhaseTreble', f.phaseTreble)
        .f('uHarmonic', f.harmonic).f('uPercussive', f.percussive)
        .f('uQuiet', f.quiet).f('uBurst', f.burst);
    return prog;
  };

  /** Bind the per-frequency textures + chroma (pairs with GLSL_SPECTRUM).
   *  Uses texture units unit0..unit0+2; call after prog.use(). */
  M.spectrumUniforms = function (prog, audio, unit0) {
    const tex = audio.tex;
    if (!tex) return prog;
    prog.tex('uSpectrum', tex.spectrum, unit0)
        .tex('uWaveform', tex.waveform, unit0 + 1)
        .tex('uSpectrogram', tex.spectrogram, unit0 + 2)
        .f('uBinLo', tex.binLo).f('uBinHi', tex.binHi)
        .fv('uChroma', audio.f.chroma);
    return prog;
  };

  /** GLSL: per-frequency audio access (pairs with spectrumUniforms()).
   *  spec(x)    linear-frequency magnitude, x 0..1 over 30 Hz..16 kHz
   *  specLog(x) log-frequency magnitude — equal screen space per octave
   *  wave(x)    time-domain waveform sample, -1..1
   *  uSpectrogram r: log-freq history (newest row at y=1), g: linear, b: peak-decay
   */
  M.GLSL_SPECTRUM = `
  uniform sampler2D uSpectrum, uWaveform, uSpectrogram;
  uniform float uBinLo, uBinHi;
  uniform float uChroma[12];
  float spec(float x) {
    return texture(uSpectrum, vec2(mix(uBinLo, uBinHi, clamp(x, 0.0, 1.0)), 0.5)).r;
  }
  float specLog(float x) {
    float f = exp(mix(log(uBinLo), log(uBinHi), clamp(x, 0.0, 1.0)));
    return texture(uSpectrum, vec2(f, 0.5)).r;
  }
  float wave(float x) {
    return texture(uWaveform, vec2(clamp(x, 0.0, 1.0), 0.5)).r * 2.0 - 1.0;
  }
  `;

  // ---- the band engine (js/band-analysis.js), made easy to draw with ----

  /** THE BEAT people tap along to, from the engine's kicks and snares.
   *  Tapping along, people put the BIG hit on the snare and a small one on the
   *  kick. So while a song has snares, kicks step back; in a kick-only track
   *  nothing outranks them and they keep their full punch. A kick and a snare
   *  struck together report a few ms apart, and are one beat.
   *    const beat = M.makeBeat();     // once, in create()
   *    beat.update(dt, audio.bands);  // every frame
   *    beat.hit      0..1, this frame only: how hard the beat just landed
   *    beat.nudge    0..1, this frame only: a soft in-between kick
   *    beat.backbeat 0..1: does this song have snares right now */
  M.makeBeat = function () {
    const SAME_BEAT = 0.075, KICK_YIELD = 0.5; // s
    const BACKBEAT_T = 8; // s: how long a song counts as having snares
    let kickAge = 1, snareAge = 1, last = 0;
    return {
      hit: 0, nudge: 0, backbeat: 0,
      update(dt, bands) {
        const kick = bands.lowTransient >= 0.4 ? bands.lowTransient : 0, snare = bands.snareTransient;
        kickAge += dt; snareAge += dt;
        this.backbeat *= Math.exp(-dt / BACKBEAT_T);
        if (snare) this.backbeat += (1 - this.backbeat) * 0.35;
        this.hit = Math.max(snareAge > SAME_BEAT ? kick * (1 - KICK_YIELD * this.backbeat) : 0,
                            kickAge > SAME_BEAT || last < snare ? snare : 0);
        if (kick) kickAge = 0;
        if (snare) snareAge = 0;
        this.nudge = !this.hit && snareAge > SAME_BEAT ? bands.lowTransient : 0;
        if (this.hit) last = this.hit;
      },
    };
  };

  /** Tension and release. `tight` (0..1) follows how far the song is holding back and
   *  is fullest when it stops altogether; it lets go within a tenth of a second.
   *  `drop` (0..1, one frame) is the first main hit out of a tight spell, and nothing
   *  else: a break the drums play through never arms it. Call update() after makeBeat's. */
  M.makeTension = function () {
    const TIGHT = 0.45;     // tight enough to count
    const ARM = 0.75;       // s, weighted by tightness, without a main hit
    const FULL = 1.8;       // ..and for the biggest drop
    const STOP_RATE = 1.2;  // a dead stop is unmistakable, so it arms sooner: in about 1 s.
                            // (Faster, or a lower ARM, fires on drums alone in a break)
    const LATE = 0.35;      // s after letting go that a hit still belongs to it
    const STOP_MAX = 5;     // s: a longer silence is the end of the song, not a pause
    const MAIN_HIT = 0.35;  // softer kicks neither release it nor break the spell
    let armed = 0, loose = 0, still = 0, sounded = 0;
    return {
      tight: 0, drop: 0,
      update(dt, bands, hit) {
        const q = bands.quiet;
        // (the curve makes small dips in the music show too)
        let pull = Math.pow(Math.max(0, bands.hold, bands.trend * (1 - bands.lift)), 0.75) * (1 - q);
        if (q > 0.3) {
          still += dt;
          if (still > STOP_MAX) sounded = armed = 0;
          else if (sounded > 2) pull = 1;
        } else { still = 0; sounded += dt; }
        this.tight += (pull - this.tight) * (1 - Math.exp(-dt / (pull > this.tight ? (still ? 0.35 : 0.55) : 0.10)));

        if (this.tight > TIGHT) { armed += dt * (still ? Math.max(this.tight, STOP_RATE) : this.tight); loose = 0; }
        else if ((loose += dt) > LATE) armed = 0;
        this.drop = 0;
        if (hit < MAIN_HIT) return;
        if (armed >= ARM) {
          this.drop = Math.min(1, 0.65 + 0.35 * (armed - ARM) / (FULL - ARM));
          this.tight *= 0.25; // it all lets go on the hit
        }
        armed = 0;
      },
    };
  };

  /** HITS THAT LINGER. The engine reports a hit for exactly one frame; this
   *  turns each kind into a value that jumps up and fades, ready to draw.
   *    const hits = M.makeHits({ kick: 0.2 });  // fade times in s, all optional
   *    hits.update(dt, audio.bands);
   *  kick, snare, attack, drop  0..1        beat, nudge  0..1, see makeBeat()
   *  band[8]   per band, ignoring crumbs too quiet to hear
   *  note[12]  per pitch class
   *  owner     the band this frame's hit belongs to, or -1: for one-off events */
  M.makeHits = function (fade) {
    const T = Object.assign({ kick: 0.14, snare: 0.14, beat: 0.14, nudge: 0.10, attack: 0.09,
                              drop: 1.2, band: 0.12, note: 0.30 }, fade);
    const LOUD_ENOUGH = [0.12, 0.12, 0.11, 0.11, 0.09, 0.08, 0.07, 0.055]; // of bands.energy
    const beat = M.makeBeat();
    return {
      kick: 0, snare: 0, beat: 0, nudge: 0, attack: 0, drop: 0, owner: -1,
      band: new Float32Array(8), note: new Float32Array(12), now: beat,
      update(dt, bands) {
        const f = (was, hit, t) => Math.max(was * Math.exp(-dt / t), hit);
        beat.update(dt, bands);
        this.beat = f(this.beat, beat.hit, T.beat);
        this.nudge = f(this.nudge, beat.nudge, T.nudge);
        this.kick = f(this.kick, bands.lowTransient, T.kick);
        this.snare = f(this.snare, bands.snareTransient, T.snare);
        this.attack = f(this.attack, bands.attack, T.attack);
        this.drop = f(this.drop, bands.drop, T.drop);
        this.owner = -1;
        let best = 0;
        for (let b = 0; b < 8; b++) {
          const hit = bands.energy[b] > LOUD_ENOUGH[b] ? bands.onset[b] : 0;
          if (hit > best) { best = hit; this.owner = b; }
          this.band[b] = f(this.band[b], hit, T.band);
        }
        for (let n = 0; n < 12; n++) this.note[n] = f(this.note[n], bands.noteOnset[n], T.note);
      },
    };
  };

  /** Upload the engine's measurements (call after prog.use(); pairs with
   *  GLSL_BANDS). `hits` from makeHits() is optional. Give a free texture
   *  `unit` to use white(x). */
  M.bandUniforms = function (prog, audio, hits, unit) {
    const b = audio.bands;
    prog.fv('bEnv', b.env).fv('bSlow', b.envSlow).fv('bFlow', b.flow).fv('bTonal', b.tonal)
        .fv('bPan', b.pan).fv('bWidth', b.width).fv('bChroma', b.chroma)
        .f('bLow', b.low).f('bMid', b.mid).f('bHigh', b.high)
        .f('bLevel', b.level).f('bBright', b.bright).f('bTone', b.tone).f('bBusy', b.busy).f('bFlowAll', b.flowAll)
        .f('bLift', b.lift).f('bTrend', b.trend).f('bHold', b.hold).f('bQuiet', b.quiet).f('bWake', b.wake)
        .f('bBeatPhase', b.beatPhase).f('bBeatConf', b.beatConf);
    if (hits) {
      prog.f('hKick', hits.kick).f('hSnare', hits.snare).f('hBeat', hits.beat)
          .f('hNudge', hits.nudge).f('hAttack', hits.attack).f('hDrop', hits.drop)
          .fv('hBand', hits.band).fv('hNote', hits.note);
    }
    if (unit !== undefined && audio.tex) prog.tex('bWhiteTex', audio.tex.white, unit);
    return prog;
  };

  /** GLSL: everything bandUniforms() uploads. b… = how things are, h… = hits.
   *  bandOf(x)  which band a spot x 0..1 on the log-frequency axis belongs to
   *             (the axis of specLog(), white() and the spectrogram)
   *  bandAt(x)  env, blended smoothly across that axis
   *  white(x)   the evened-out spectrum: 0.5 = that frequency's own average
   *  Its history is the alpha channel of uSpectrogram (GLSL_SPECTRUM). */
  M.GLSL_BANDS = `
  uniform float bEnv[8], bSlow[8], bFlow[8], bTonal[8], bPan[8], bWidth[8], bChroma[12];
  uniform float bLow, bMid, bHigh, bLevel, bBright, bTone, bBusy, bFlowAll;
  uniform float bLift, bTrend, bHold, bQuiet, bWake, bBeatPhase, bBeatConf;
  uniform float hKick, hSnare, hBeat, hNudge, hAttack, hDrop, hBand[8], hNote[12];
  uniform sampler2D bWhiteTex;
  const float BAND_EDGE[9] = float[9](${[30, 90, 180, 350, 700, 1400, 3000, 6000, 12000]
    .map((hz) => (Math.log(hz / 30) / Math.log(16000 / 30)).toFixed(4)).join(', ')});
  int bandOf(float x) {
    int b = 0;
    for (int i = 1; i < 8; i++) if (x >= BAND_EDGE[i]) b = i;
    return b;
  }
  float bandAt(float x) {
    int b = bandOf(x);
    float at = (x - BAND_EDGE[b]) / (BAND_EDGE[b + 1] - BAND_EDGE[b]) - 0.5; // from its middle
    int to = clamp(b + (at < 0.0 ? -1 : 1), 0, 7);
    return mix(bEnv[b], bEnv[to], clamp(abs(at), 0.0, 0.5));
  }
  float white(float x) { return texture(bWhiteTex, vec2(clamp(x, 0.0, 1.0), 0.5)).r; }
  `;

  /** GLSL: soft round ember/star field — drifting, twinkling motes. Lifted
   *  from the old voice scene; reused as a living backdrop. Needs GLSL_LIB
   *  (hash22) + GLSL_AUDIO (uTime). Call embers(uv, aspect, scale, drift,
   *  density, seed): drift>0 makes cells rise; density is the fill fraction. */
  M.GLSL_EMBERS = `
  float embers(vec2 uv, float aspect, float scale, float drift, float density, float seed) {
    vec2 g = (uv * vec2(aspect, 1.0) + vec2(0.0, -uTime * drift)) * scale;
    vec2 id = floor(g);
    float acc = 0.0;
    for (int oy = -1; oy <= 1; oy++)
    for (int ox = -1; ox <= 1; ox++) {
      vec2 cid = id + vec2(ox, oy);
      vec2 h = hash22(cid + seed);
      if (h.x > density) continue;
      vec2 p = cid + 0.5 + (h - 0.5) * 0.8;
      float d = length(g - p);
      float tw = 0.55 + 0.45 * sin(uTime * (2.0 + h.y * 4.0) + h.x * 40.0);
      acc += exp(-d * d * 9.0) * tw;
    }
    return acc;
  }
  `;

  /** Circular-mean hue of the chroma profile on the circle of fifths
   *  (consonant chords land near one hue). Returns prev smoothed toward the
   *  current key along the shortest arc; feed back each frame. */
  M.chromaHue = function (chroma, prev, dt) {
    let sx = 0, sy = 0;
    for (let p = 0; p < 12; p++) {
      const a = ((p * 7) % 12) / 12 * 2 * Math.PI;
      sx += chroma[p] * Math.cos(a); sy += chroma[p] * Math.sin(a);
    }
    let target = Math.atan2(sy, sx) / (2 * Math.PI);
    if (target < 0) target += 1;
    let d = target - prev;
    if (d > 0.5) d -= 1; else if (d < -0.5) d += 1;
    return (prev + d * (1 - Math.exp(-dt / 1.5)) + 1) % 1;
  };

  /** Adaptive internal resolution for raymarched scenes. Call update(dt)
   *  every frame; when it returns true, `scale` changed and the scene should
   *  recreate its render target. Drops fast when the frame rate sags, climbs
   *  back only after sustained headroom — weak GPUs degrade resolution
   *  instead of stuttering. */
  M.adaptiveRes = function (max, min) {
    return {
      scale: max,
      _t: 0, _n: 0, _good: 0,
      update(dt) {
        this._t += dt; this._n++;
        if (this._t < 1.0) return false;
        const fps = this._n / this._t;
        this._t = 0; this._n = 0;
        if (fps < 50 && this.scale > min) {
          this._good = 0;
          this.scale = Math.max(min, this.scale - 0.12);
          return true;
        }
        if (fps > 58 && this.scale < max) {
          if (++this._good >= 3) { // 3 s of headroom before climbing
            this._good = 0;
            this.scale = Math.min(max, this.scale + 0.06);
            return true;
          }
        } else {
          this._good = 0;
        }
        return false;
      },
    };
  };

  /** Reusable bloom: threshold a source texture, downsample, separable
   *  gaussian blur, hand back a soft glow texture to add in a composite pass.
   *  makeBloom(glc, {div, passes}); call resize(w,h) then render(srcTex,w,h)
   *  each frame; the returned (and .tex) low-res texture is the glow. */
  M.makeBloom = function (glc, opts) {
    opts = opts || {};
    const div = opts.div || 4, passes = opts.passes || 3;
    const THRESH = M.FRAG_HEADER + `
    uniform sampler2D uSrc; uniform float uThresh, uKnee;
    void main() {
      vec3 c = texture(uSrc, vUV).rgb;
      float b = max(c.r, max(c.g, c.b));
      float k = smoothstep(uThresh, uThresh + uKnee, b);
      fragColor = vec4(c * k, 1.0);
    }`;
    const BLUR = M.FRAG_HEADER + `
    uniform sampler2D uSrc; uniform vec2 uDir;
    void main() {
      // 9-tap linear gaussian (sigma ~2.4)
      vec3 s = texture(uSrc, vUV).rgb * 0.2270;
      s += texture(uSrc, vUV + uDir * 1.3846).rgb * 0.3162;
      s += texture(uSrc, vUV - uDir * 1.3846).rgb * 0.3162;
      s += texture(uSrc, vUV + uDir * 3.2308).rgb * 0.0702;
      s += texture(uSrc, vUV - uDir * 3.2308).rgb * 0.0702;
      fragColor = vec4(s, 1.0);
    }`;
    const pThresh = glc.program(THRESH);
    const pBlur = glc.program(BLUR);
    let pp = null, w = 0, h = 0;
    return {
      tex: null,
      resize(fw, fh) {
        w = Math.max(2, Math.round(fw / div)); h = Math.max(2, Math.round(fh / div));
        if (!pp) pp = glc.pingpong(w, h); else pp.resize(w, h);
      },
      render(srcTex, fw, fh, thresh) {
        if (!pp || Math.abs(w - fw / div) > 2) this.resize(fw, fh);
        pThresh.use().f('uThresh', thresh == null ? 0.45 : thresh).f('uKnee', 0.35)
          .tex('uSrc', srcTex, 0);
        glc.draw(pThresh, pp.write); pp.swap();
        for (let i = 0; i < passes; i++) {
          pBlur.use().v2('uDir', 1 / w, 0).tex('uSrc', pp.read.tex, 0);
          glc.draw(pBlur, pp.write); pp.swap();
          pBlur.use().v2('uDir', 0, 1 / h).tex('uSrc', pp.read.tex, 0);
          glc.draw(pBlur, pp.write); pp.swap();
        }
        this.tex = pp.read.tex;
        return this.tex;
      },
      dispose() { if (pp) pp.dispose(); pThresh.dispose(); pBlur.dispose(); },
    };
  };

  /** GLSL: uniform declarations matching audioUniforms(). */
  M.GLSL_AUDIO = `
  uniform float uTime, uBass, uBassFast, uMid, uTreble, uLevel;
  uniform float uOnset, uBeat, uBeatPhase, uCentroid, uFlux;
  uniform float uPitch, uVoiced, uSpeech;
  uniform float uPhaseLevel, uPhaseBass, uPhaseTreble;
  uniform float uHarmonic, uPercussive, uQuiet, uBurst;
  `;

  /** GLSL: IQ cosine palette + hsv + tonemap (vertex- and fragment-safe). */
  M.GLSL_COLOR = `
  vec3 pal(float t, vec3 a, vec3 b, vec3 c, vec3 d) {
    return a + b * cos(6.28318 * (c * t + d));
  }
  vec3 hsv(float h, float s, float v) {
    vec3 k = abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0;
    return v * mix(vec3(1.0), clamp(k, 0.0, 1.0), s);
  }
  vec3 aces(vec3 x) {
    return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
  }
  `;

  /** GLSL: hash/noise utilities (vertex- and fragment-safe). */
  M.GLSL_NOISE = `
  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }
  vec2 hash22(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.xx + p3.yz) * p3.zy);
  }
  float vnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash12(i), hash12(i + vec2(1, 0)), u.x),
               mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), u.x), u.y);
  }
  float fbm(vec2 p) {
    float v = 0.0, a = 0.5;
    for (int i = 0; i < 5; i++) { v += a * vnoise(p); p = p * 2.03 + 13.7; a *= 0.5; }
    return v;
  }
  `;

  /** GLSL: full utility set — palette/tonemap + hash/noise. */
  M.GLSL_LIB = M.GLSL_COLOR + M.GLSL_NOISE;

  M.FRAG_HEADER = `#version 300 es
  precision highp float;
  in vec2 vUV;
  out vec4 fragColor;
  `;
})();
