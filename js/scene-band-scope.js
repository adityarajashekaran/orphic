/* ORPHIC scene — BAND SCOPE · analysis debug
 * Everything the shared engine (js/band-analysis.js) hears, on one screen, so
 * any song can be judged by eye: is a mark there when you hear the hit, and
 * nowhere else? New sound enters at the right edge of the left side.
 *
 *   SONG     the last minute and a half: how full the passage is (lift), warm
 *            while it builds and cool while it thins out; a white line = a drop
 *   BANDS    eight lanes, bass at the bottom. Filled = env, line = envSlow,
 *            bright column = onset, warmer background = more tonal
 *   DRUMS    snares above, kicks below, as tall as they are strong. Soft kicks
 *            are the short dim ones. Faint lines are the predicted beat
 *   SPECTRUM every frequency against its own average (white)
 *   right    notes sounding (petals) and struck (flash) around the tempo,
 *            each band's place from left to right, and the slow measurements
 *
 * It is also the worked example of the drawing helpers in scene-utils.js:
 * makeHits(), bandUniforms() and GLSL_BANDS.
 */
(function () {
  'use strict';
  const M = window.ORPHIC;

  const T = 512;          // columns of history, one per 1/60 s: about 8.5 s
  const ROWS = 9;         // eight bands, then the drums
  const SPEC = 128;       // spectrum rows kept
  const SONG_T = 1 / 6;   // s per column of the SONG strip: about 85 s
  const SPLIT = 0.74;     // the left side's share of the width
  const PANEL_H = 2.02;   // the right side's height, in its own widths
  // where each strip starts and ends, as a share of the height from the bottom
  const STRIPS = { spectrum: [0.03, 0.17], drums: [0.21, 0.32], bands: [0.36, 0.85], song: [0.89, 0.97] };
  const NAMES = ['sub', 'bass', 'low mid', 'mid', 'upper mid', 'presence', 'bright', 'air'];
  const NOTES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
  const METERS = ['loudness', 'brightness', 'fullness', 'building', 'holding back', 'tonal', 'busy', 'resting'];
  const strip = (name) => `vec2(${STRIPS[name].map((v) => v.toFixed(3)).join(', ')})`;

  const FRAG = M.FRAG_HEADER + M.GLSL_LIB + M.GLSL_BANDS + `
  uniform sampler2D uData, uSpec, uSong, uText;
  uniform int uHead, uSongHead;   // newest column of each history
  uniform vec2 uRes;
  uniform vec3 uPanel;            // right side: left, top, width in pixels
  uniform float uLeft;            // px where the strips begin

  const vec3 CPAL[8] = vec3[8](
    vec3(1.00, 0.42, 0.12), vec3(1.00, 0.36, 0.20),
    vec3(0.98, 0.32, 0.36), vec3(0.93, 0.30, 0.56),
    vec3(0.74, 0.36, 0.82), vec3(0.55, 0.46, 0.98),
    vec3(0.42, 0.62, 1.00), vec3(0.58, 0.86, 1.00));
  const vec3 BACK = vec3(0.016, 0.019, 0.036), LANE = vec3(0.026, 0.031, 0.056);
  const vec3 KICK = vec3(1.00, 0.45, 0.32), SNARE = vec3(1.00, 0.82, 0.36);

  int col(int head, float back) { return (head - int(back) + ${2 * T}) % ${T}; }
  // two neighbouring columns blended, so curves are smooth and hits stay sharp
  vec4 past(sampler2D s, int head, float x, int row) {
    float back = (1.0 - x) * float(${T - 2});
    return mix(texelFetch(s, ivec2(col(head, back), row), 0),
               texelFetch(s, ivec2(col(head, back + 1.0), row), 0), fract(back));
  }
  vec4 event(float x, int row) { return texelFetch(uData, ivec2(col(uHead, (1.0 - x) * float(${T - 2})), row), 0); }
  // 0..1 inside a strip, or outside that range
  float within(vec2 s) { return (vUV.y - s.x) / (s.y - s.x); }
  bool inside(float y) { return y >= 0.0 && y <= 1.0; }

  vec3 leftSide(float x) {
    vec3 c = BACK;
    float y = within(${strip('bands')});
    if (inside(y)) {
      int b = clamp(int(y * 8.0), 0, 7);
      float fy = fract(y * 8.0), px = 8.0 / (uRes.y * ${(STRIPS.bands[1] - STRIPS.bands[0]).toFixed(3)});
      vec4 d = past(uData, uHead, x, b);
      vec3 base = CPAL[b];
      c = LANE + base * d.b * 0.05;
      float top = d.r * 0.88;
      c = mix(c, base * (0.10 + 0.42 * fy / max(top, 0.05)), smoothstep(px, -px, fy - top));
      c = mix(c, base * 1.1, smoothstep(1.8 * px, 0.6 * px, abs(fy - d.g * 0.88)));
      c = mix(c, mix(base, vec3(1.0), 0.75), event(x, b).a * 0.9);
      return mix(BACK, c, smoothstep(0.0, 2.0 * px, min(fy, 1.0 - fy) - px));
    }
    y = within(${strip('drums')});
    if (inside(y)) {
      vec4 d = event(x, 8);
      c = LANE + 0.10 * d.b;
      if (abs(y - 0.5) < 0.012) c += 0.04;
      if (y > 0.5 && (y - 0.5) * 2.0 < d.g) c = SNARE;
      if (y <= 0.5 && y * 2.0 < d.r) c = KICK * (d.r < 0.4 ? 0.55 : 1.0);
      return c;
    }
    y = within(${strip('spectrum')});
    if (inside(y)) {
      float back = (1.0 - x) * float(${T - 2});
      float v = texture(uSpec, vec2(y, (float(col(uHead, back)) + 0.5) / float(${T}))).r;
      float up = smoothstep(0.50, 1.0, v);
      return LANE + CPAL[bandOf(y)] * (0.10 * smoothstep(0.2, 0.5, v) + up * up * 0.75) + pow(up, 6.0) * 0.25;
    }
    y = within(${strip('song')});
    if (inside(y)) {
      vec4 d = past(uSong, uSongHead, x, 0);
      float px = 1.0 / (uRes.y * ${(STRIPS.song[1] - STRIPS.song[0]).toFixed(3)}), trend = d.g * 2.0 - 1.0;
      vec3 tint = mix(vec3(0.55, 0.60, 0.78), trend > 0.0 ? vec3(1.0, 0.55, 0.25) : vec3(0.25, 0.55, 1.0), min(1.0, abs(trend) * 1.3));
      c = mix(LANE, tint * (0.25 + 0.35 * y), smoothstep(px, -px, y - d.r) * d.b);
      c = mix(c, tint, smoothstep(2.0 * px, 0.7 * px, abs(y - d.r)) * d.b);
      return mix(c, vec3(1.0), texelFetch(uSong, ivec2(col(uSongHead, (1.0 - x) * float(${T - 2})), 0), 0).a);
    }
    return BACK;
  }

  vec3 rightSide(vec2 q) {        // q: x 0..1, y downwards, both in panel widths
    vec3 c = BACK;
    float aa = 1.5 / uPanel.z;
    // ---- notes, around the tempo ----
    vec2 p = (q - vec2(0.5, 0.46)) * vec2(1.0, -1.0);
    float r = length(p), turn = fract(atan(p.x, p.y) / 6.28318 + 1.0);
    int n = int(mod(floor(turn * 12.0 + 0.5), 12.0));
    float side = abs(fract(turn * 12.0 + 0.5) - 0.5) * 6.28318 / 12.0 * r; // from the petal's middle
    float v = bChroma[n], hit = hNote[n], len = 0.20 + 0.15 * v;
    vec3 tone = hsv(fract(float(n) * 7.0 / 12.0), 0.62, 1.0); // fifths sit next to each other
    float petal = smoothstep(aa, -aa, side - 0.155 * r) * smoothstep(-aa, aa, r - 0.19);
    c = mix(c, LANE * 1.5, petal * smoothstep(aa, -aa, r - 0.35));
    c = mix(c, mix(tone * (0.25 + 0.75 * v * v), vec3(1.0), hit * 0.8), petal * smoothstep(aa, -aa, r - len));
    c += tone * hit * 0.35 * exp(-abs(r - 0.36) * 40.0) * smoothstep(0.26, 0.1, side / r);
    float ring = smoothstep(aa, -aa, abs(r - 0.155) - 0.006);
    c = mix(c, LANE * 2.2, ring);
    c = mix(c, mix(vec3(0.75, 0.80, 0.95), SNARE, hBeat), ring * bBeatConf * step(turn, bBeatPhase));
    // ---- left to right ----
    float y = (q.y - 0.95) / 0.42;
    if (y > 0.0 && y < 1.0) {
      int b = 7 - int(y * 8.0);
      float fy = abs(fract(y * 8.0) - 0.5) * 0.42 / 8.0, x = (q.x - 0.62) / 0.36;
      if (abs(x) < 1.0) c = mix(c, LANE * 1.6, smoothstep(aa, -aa, fy - 0.0016));
      if (abs(q.x - 0.62) < 0.6 * aa) c = LANE * 3.0;
      float reach = abs(x - bPan[b]) - bWidth[b] * 0.5;
      c += CPAL[b] * 0.55 * bEnv[b] * smoothstep(0.02, -0.02, reach) * smoothstep(aa, -aa, fy - 0.006);
      float dot = length(vec2((x - bPan[b]) * 0.36, fy));
      c = mix(c, mix(CPAL[b], vec3(1.0), hBand[b] * 0.7), smoothstep(aa, -aa, dot - 0.007 - 0.010 * bEnv[b]));
    }
    // ---- the slow ones ----
    y = (q.y - 1.50) / 0.48;
    if (y > 0.0 && y < 1.0) {
      int m = int(y * 8.0);
      float fy = abs(fract(y * 8.0) - 0.5) * 0.48 / 8.0, x = (q.x - 0.36) / 0.62;
      float value = m == 0 ? bLevel : m == 1 ? bBright : m == 2 ? bLift : m == 3 ? bTrend * 0.5 + 0.5 : m == 4 ? bHold : m == 5 ? bTone : m == 6 ? bBusy : bQuiet;
      float from = m == 3 ? 0.5 : 0.0, bar = smoothstep(aa, -aa, fy - 0.009);
      vec3 tint = m == 3 ? (bTrend > 0.0 ? vec3(1.0, 0.55, 0.25) : vec3(0.35, 0.60, 1.0)) : vec3(0.72, 0.78, 0.95);
      if (x > 0.0 && x < 1.0) {
        c = mix(c, LANE * 1.6, bar);
        c = mix(c, tint, bar * step(min(from, value), x) * step(x, max(from, value)));
        if (m == 3 && abs(x - 0.5) < 1.5 * aa) c = mix(c, vec3(0.45, 0.50, 0.65), bar);
      }
    }
    return c;
  }

  void main() {
    vec2 px = vec2(vUV.x, 1.0 - vUV.y) * uRes; // from the top left
    float x = (px.x - uLeft) / (uRes.x * ${SPLIT.toFixed(2)} - uLeft);
    vec3 c = BACK;
    if (x >= 0.0 && x <= 1.0) c = leftSide(x);
    else if (x > 1.0) c = rightSide((px - uPanel.xy) / uPanel.z);
    c += vec3(1.0) * hDrop * hDrop * 0.10;
    c = mix(c, vec3(0.62, 0.67, 0.82), texture(uText, vec2(vUV.x, 1.0 - vUV.y)).a);
    fragColor = vec4(c, 1.0);
  }`;

  M.registerScene({
    name: 'band scope · analysis debug',
    modes: ['music', 'speech', 'ambient'],
    manualOnly: true, // a diagnostic view: open it by hand, auto-cycle skips it
    create(glc) {
      const gl = glc.gl;
      const prog = glc.program(FRAG);
      const hits = M.makeHits({ note: 0.35, band: 0.16 });

      function texture(w, h, inner, format, filter) {
        const t = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texImage2D(gl.TEXTURE_2D, 0, inner, w, h, 0, format, gl.UNSIGNED_BYTE,
                      new Uint8Array(w * h * (format === gl.RED ? 1 : 4)));
        return t;
      }
      const data = texture(T, ROWS, gl.RGBA, gl.RGBA, gl.NEAREST);
      const song = texture(T, 1, gl.RGBA, gl.RGBA, gl.NEAREST);
      const spec = texture(SPEC, T, gl.R8, gl.RED, gl.LINEAR);
      const text = texture(1, 1, gl.RGBA, gl.RGBA, gl.LINEAR);
      const now = new Uint8Array(ROWS * 4), specNow = new Uint8Array(SPEC), songNow = new Uint8Array(4);
      let head = 0, owed = 0, songHead = 0, songOwed = 0, dropped = 0;

      // the right side keeps its proportions, whatever shape the window is
      let left = 0, panel = [0, 0, 1];
      function layOut(w, h) {
        left = Math.max(64, w * 0.055);
        const room = w * (1 - SPLIT), size = Math.min(room * 0.86, h * 0.94 / PANEL_H);
        panel = [w * SPLIT + (room - size) / 2, (h - size * PANEL_H) / 2, size];
      }

      const board = document.createElement('canvas'), pen = board.getContext('2d');
      let tempo = '', tempoAge = 1, written = '';
      function write(w, h) {
        const key = [w, h, tempo].join();
        if (key === written) return;
        written = key;
        board.width = w; board.height = h; // (also clears it)
        const small = Math.max(9, h * 0.0145), [x0, y0, u] = panel;
        const say = (s, x, y, align, size, alpha) => {
          pen.font = `500 ${size || small}px Inter, sans-serif`;
          pen.textAlign = align; pen.textBaseline = 'middle';
          pen.fillStyle = `rgba(255,255,255,${alpha || 0.75})`;
          pen.fillText(s, x, y);
        };
        const mid = (s, at) => h * (1 - (s[0] + (s[1] - s[0]) * at));
        const edge = left - small * 0.8;
        NAMES.forEach((name, b) => say(name, edge, mid(STRIPS.bands, (b + 0.5) / 8), 'right'));
        say('song', edge, mid(STRIPS.song, 0.5), 'right');
        say('snare', edge, mid(STRIPS.drums, 0.75), 'right');
        say('kick', edge, mid(STRIPS.drums, 0.25), 'right');
        say('spectrum', edge, mid(STRIPS.spectrum, 0.5), 'right');
        NOTES.forEach((name, n) => {
          const a = n / 12 * 2 * Math.PI;
          say(name, x0 + u * (0.5 + 0.415 * Math.sin(a)), y0 + u * (0.46 - 0.415 * Math.cos(a)), 'center', small * 1.1);
        });
        say(tempo || '·', x0 + u * 0.5, y0 + u * 0.445, 'center', u * 0.095, 1);
        say('bpm', x0 + u * 0.5, y0 + u * 0.515, 'center');
        NAMES.forEach((name, b) => say(name, x0 + u * 0.22, y0 + u * (0.95 + 0.42 * (7.5 - b) / 8), 'right', small * 0.9));
        say('left', x0 + u * 0.26, y0 + u * 0.925, 'left', small * 0.9, 0.5);
        say('right', x0 + u * 0.98, y0 + u * 0.925, 'right', small * 0.9, 0.5);
        METERS.forEach((name, m) => say(name, x0 + u * 0.32, y0 + u * (1.50 + 0.48 * (m + 0.5) / 8), 'right'));
        gl.bindTexture(gl.TEXTURE_2D, text);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, board);
      }

      const byte = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));
      const keep = (i, v) => { now[i] = Math.max(now[i], byte(v)); }; // a hit lasts one frame: don't lose it

      return {
        resize() {},
        update(dt, audio) {
          const ba = audio.bands;
          if (!ba) return;
          hits.update(dt, ba);
          for (let b = 0; b < 8; b++) {
            now[b * 4] = byte(ba.env[b]); now[b * 4 + 1] = byte(ba.envSlow[b]); now[b * 4 + 2] = byte(ba.tonal[b]);
            keep(b * 4 + 3, ba.onset[b]);
          }
          keep(32, ba.lowTransient); keep(33, ba.snareTransient);
          keep(34, ba.beat === 1 && ba.beatConf > 0.35 ? 1 : 0);
          dropped = Math.max(dropped, ba.drop);

          // one column per 1/60 s, so it scrolls the same on any screen
          owed = Math.min(owed + dt * 60, 8);
          if (owed >= 0.999) {
            for (let i = 0; i < SPEC; i++) specNow[i] = Math.max(ba.white[i * 4], ba.white[i * 4 + 1], ba.white[i * 4 + 2], ba.white[i * 4 + 3]);
            while (owed >= 0.999) {
              owed -= 1;
              head = (head + 1) % T;
              gl.bindTexture(gl.TEXTURE_2D, data);
              gl.texSubImage2D(gl.TEXTURE_2D, 0, head, 0, 1, ROWS, gl.RGBA, gl.UNSIGNED_BYTE, now);
              gl.bindTexture(gl.TEXTURE_2D, spec);
              gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, head, SPEC, 1, gl.RED, gl.UNSIGNED_BYTE, specNow);
              for (let b = 0; b < 8; b++) now[b * 4 + 3] = 0;
              now[32] = now[33] = now[34] = 0;
            }
          }
          songOwed += dt;
          if (songOwed >= SONG_T) {
            songOwed %= SONG_T;
            songHead = (songHead + 1) % T;
            songNow[0] = byte(ba.lift); songNow[1] = byte(ba.trend * 0.5 + 0.5);
            songNow[2] = byte(1 - ba.quiet); songNow[3] = dropped ? 255 : 0;
            dropped = 0;
            gl.bindTexture(gl.TEXTURE_2D, song);
            gl.texSubImage2D(gl.TEXTURE_2D, 0, songHead, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, songNow);
          }
          tempoAge += dt;
          if (tempoAge > 0.5) { tempo = ba.bpm > 0 && ba.beatConf > 0.35 ? String(Math.round(ba.bpm)) : ''; tempoAge = 0; }
        },
        render(out, audio) {
          if (!audio.bands) return;
          const w = glc.width, h = glc.height;
          layOut(w, h);
          write(w, h);
          prog.use()
            .i('uHead', head).i('uSongHead', songHead)
            .v2('uRes', w, h).f('uLeft', left).v3('uPanel', panel[0], panel[1], panel[2])
            .tex('uData', data, 0).tex('uSpec', spec, 1).tex('uSong', song, 2).tex('uText', text, 3);
          M.bandUniforms(prog, audio, hits, 4);
          glc.draw(prog, out);
        },
        dispose() {
          for (const t of [data, song, spec, text]) gl.deleteTexture(t);
          prog.dispose();
        },
      };
    },
  });
})();
