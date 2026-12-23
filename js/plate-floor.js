/* ORPHIC — light from under the plate, for chladni resonance III
 * The figure cuts the plate into cells; each is a pane of glass lit from below, like a
 * quiet disco floor. It belongs to the mids and highs (bands 2-7), which have less body
 * than the bass and need more room: a voice swells large warm panes, a hat flicks small
 * cool ones, a different set each time. Colours move on with every beat.
 *   const floor = M.makePlateFloor();                 // once, in create()
 *   floor.update(dt, audio.bands, hits, dropNow);     // every frame, after hits
 *   floor.uniforms(prog);                             // pairs with M.GLSL_PLATE_FLOOR
 */
(function () {
  'use strict';
  const M = window.ORPHIC;
  const FIRST = 2, N = 6; // bands 2..7

  M.makePlateFloor = function () {
    const lit = new Float32Array(N), step = new Float32Array(N), stepTo = new Float32Array(N), was = new Float32Array(N);
    const ease = (dt, t) => 1 - Math.exp(-dt / t);
    let hue = 0, hueTo = 0;
    for (let i = 0; i < N; i++) step[i] = stepTo[i] = i * 1.7;
    return {
      update(dt, ba, hits, drop) {
        for (let i = 0; i < N; i++) {
          const b = i + FIRST, high = b > 4, hit = hits.band[b];
          const x = Math.min(1, Math.max(0, (ba.env[b] - 0.30) / 0.55));
          const want = Math.min(1, high ? 0.30 * x * x + 0.95 * hit : 0.85 * x * x + 0.40 * hit) * (1 - ba.quiet);
          lit[i] += (want - lit[i]) * ease(dt, want > lit[i] ? 0.035 : high ? 0.17 : 0.32);
          if (hit > was[i] + 0.15) stepTo[i] += high ? 2.4 : 0.8; // another set of panes
          was[i] = hit;
          step[i] += (stepTo[i] - step[i]) * ease(dt, high ? 0.03 : 0.30);
        }
        hueTo += 0.030 * hits.now.hit + 0.30 * drop;
        hue += (hueTo - hue) * ease(dt, 0.45);
      },
      uniforms(prog) { prog.fv('fLit', lit).fv('fStep', step).f('fHue', hue % 1); },
    };
  };

  /** floorLight(p, w): the light at plate position p, where the plate swings by w. Needs pal(). */
  M.GLSL_PLATE_FLOOR = `
  uniform float fLit[6], fStep[6], fHue;
  const float FOLD[6] = float[6](4.0, 8.0, 4.0, 8.0, 8.0, 12.0); // panes round the plate..
  const float BAND[6] = float[6](3.6, 4.2, 5.4, 6.6, 8.0, 9.5);   // ..and from heart to rim
  vec3 floorLight(vec2 p, float w) {
    float r = length(p), th = atan(p.y, p.x);
    vec3 col = vec3(0.0);
    for (int i = 0; i < 6; i++) {
      if (fLit[i] < 0.01) continue;
      float on = smoothstep(0.10, 0.60, cos(FOLD[i] * th) * cos(r * BAND[i] + fStep[i]));
      // mids warm, highs cool, all of them drifting round the wheel together
      vec3 c = pal(fHue + 0.02 + float(i) * 0.085, vec3(0.60, 0.44, 0.58), vec3(0.40, 0.36, 0.42), vec3(1.0), vec3(0.02, 0.42, 0.66));
      // the finest panes stay out of the middle, where they would shrink to confetti
      col += on * fLit[i] * c * c * smoothstep(0.1 * float(i), 0.35 + 0.13 * float(i), r);
    }
    float pane = smoothstep(0.10, 0.60, abs(w)); // the figure's lines are the dark joints
    col /= 1.0 + 0.7 * max(col.r, max(col.g, col.b)); // glows, never glares
    return col * pane * smoothstep(0.22, 0.45, r);
  }`;
})();
