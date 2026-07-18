/* ORPHIC scene — BAND SCOPE · analysis debug
 * The engine's ears, laid bare. Eight scrolling lanes (bass bottom, treble
 * top, newest at the right edge), each showing what the shared band
 * analysis (js/band-analysis.js) tells the choir scene, per frame:
 *   filled area   env — continuous energy (auto-gained, headroom-mapped)
 *   bright line   envSlow — the groove line (what outline motion rides)
 *   white column  ACCENT — full drama fired (kick event on lanes 0+1)
 *   dim tick      note onset that did NOT reach accent (top of lane)
 *   lane tint     warms with hum (sustained tonal content)
 * A thin footer strip shows the kick detector's raw 20ms RMS vs its
 * trailing reference — when the white area crosses the grey line, a kick
 * fires. Use this to judge any song: is the groove line moving with the
 * music? do accents land ON the audible hits, nowhere else?
 */
(function () {
  'use strict';
  const M = window.ORPHIC;

  const NB = 8, T = 512; // history columns (~8.5s at 60fps)

  const FRAG = M.FRAG_HEADER + M.GLSL_LIB + `
  uniform sampler2D uData;  // T x (NB+1): per band r=env g=envSlow b=punch a=events
  uniform float uHead;      // newest column (0..1 in texture x)
  uniform vec2 uRes;
  uniform float uTime;

  const vec3 CPAL[8] = vec3[8](
    vec3(1.00, 0.42, 0.12), vec3(1.00, 0.36, 0.20),
    vec3(0.98, 0.32, 0.36), vec3(0.93, 0.30, 0.56),
    vec3(0.74, 0.36, 0.82), vec3(0.55, 0.46, 0.98),
    vec3(0.42, 0.62, 1.00), vec3(0.58, 0.86, 1.00));

  void main() {
    // newest data at the right edge, scrolling left
    float x = fract(uHead + (vUV.x - 1.0) * ${(T - 2) / T});
    // footer strip: kick detector rms vs reference (row NB in the texture)
    float footH = 0.10;
    vec3 col;
    if (vUV.y < footH) {
      float fy = vUV.y / footH;
      vec4 d = texture(uData, vec2(x, (float(${NB}) + 0.5) / float(${NB + 1})));
      float rms = d.r, ref = d.g, fire = d.a;
      vec3 bg = vec3(0.02, 0.025, 0.05);
      col = bg;
      if (fy < rms) col = vec3(0.75, 0.8, 0.9);           // rms area
      if (abs(fy - ref) < 0.02) col = vec3(0.45, 0.5, 0.4); // reference line
      if (fire > 0.5) col = mix(col, vec3(1.0, 0.5, 0.2), 0.8); // fire column
    } else {
      // 8 band lanes, bass at the bottom
      float ly = (vUV.y - footH) / (1.0 - footH);
      int b = int(ly * float(${NB}));
      b = clamp(b, 0, ${NB - 1});
      float fy = fract(ly * float(${NB}));   // 0..1 inside the lane
      vec4 d = texture(uData, vec2(x, (float(b) + 0.5) / float(${NB + 1})));
      float env = d.r, slow = d.g, ton = d.b, onset = d.a;
      vec3 base = CPAL[b];
      // lane tint warms with tonality (tonal = pure tone, noisy = cool)
      vec3 bg = vec3(0.012, 0.016, 0.035) + base * (0.012 + ton * 0.03);
      col = bg;
      float area = env * 0.92;
      if (fy < area) col = base * (0.16 + 0.30 * env);         // env fill
      if (abs(fy - slow * 0.92) < 0.018) col = base * 0.95;    // groove line
      // onset strength brightens the whole column (continuous, no threshold)
      col = mix(col, vec3(1.0), smoothstep(0.25, 0.9, onset) * 0.85);
      // lane separator
      if (fy > 0.985) col = vec3(0.0);
    }
    // now-edge marker
    if (vUV.x > 0.998) col += vec3(0.2);
    fragColor = vec4(col, 1.0);
  }`;

  M.registerScene({
    name: 'band scope · analysis debug',
    modes: ['music', 'speech', 'ambient'],
    create(glc) {
      const gl = glc.gl;
      const prog = glc.program(FRAG);
      const ROWS = NB + 1;
      const data = new Uint8Array(T * ROWS * 4);
      const col = new Uint8Array(ROWS * 4);
      let head = 0;
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, T, ROWS, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);

      const q = v => Math.max(0, Math.min(255, Math.round(v * 255)));

      return {
        resize() {},
        update(dt, audio) {
          const ba = audio.bands;
          if (!ba) return;
          // neutral engine measurements, straight through: env (area),
          // envSlow (groove line), onset strength (r=onset), tonal (tint)
          for (let b = 0; b < NB; b++) {
            col[b * 4] = q(ba.env[b]);
            col[b * 4 + 1] = q(ba.envSlow[b]);
            col[b * 4 + 2] = q(ba.tonal[b]);
            col[b * 4 + 3] = q(ba.onset[b]);
          }
          // footer: the low-transient detector — raw envelope vs its trailing
          // reference, log-mapped so quiet jazz and slammed masters both read
          const lg = (v) => Math.log2(1 + v * 12) / 3.8;
          col[NB * 4] = q(lg(ba.lowRms));
          col[NB * 4 + 1] = q(lg(Math.max(ba.lowRef * 1.6, 0.020)));
          col[NB * 4 + 2] = 0;
          col[NB * 4 + 3] = ba.lowTransient > 0 ? 255 : 0;
          gl.bindTexture(gl.TEXTURE_2D, tex);
          gl.texSubImage2D(gl.TEXTURE_2D, 0, head, 0, 1, ROWS, gl.RGBA, gl.UNSIGNED_BYTE, col);
          head = (head + 1) % T;
        },
        render(out, audio, t) {
          prog.use()
            .f('uHead', (head + 0.5) / T)
            .v2('uRes', glc.width, glc.height)
            .f('uTime', t)
            .tex('uData', tex, 0);
          glc.draw(prog, out);
        },
        dispose() {
          gl.deleteTexture(tex);
          prog.dispose();
        },
      };
    },
  });
})();
