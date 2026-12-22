# ORPHIC — Reactivity Alignment Plan

Synthesis of a six-agent research pass (one per scene family) mapping all 20
pre-engine scenes onto the neutral audio engine (`audio.bands`) and the
reactivity principles. This is the working plan: evaluate it, then execute
scene by scene. Each scene has a self-contained entry; the recommended order
is at the bottom.

---

## The reactivity principles (the standard)

1. **Three channels, mixed by role** — *texture* (always-on flow: hats, shimmer, wash), *groove* (smooth motion riding a musical line: bassline, melody), *accent* (rare, earned, dramatic: the hits). Every mapping should know which it is. Mush = one signal doing all three.
2. **Figure/ground** — sustained energy is capped; accents get exclusive headroom (a visual state only a hit can produce). A hit differs *in kind*, not degree.
3. **Events need absolute evidence; moods can be relative** — anchor every discrete trigger with an absolute floor, or it hair-triggers on crumbs of louder sounds.
4. **Steady patterns all land** — if the song goes thump-thump-thump, the visual does too. Any "top-N%-of-recent" gate coin-flips on identical hits.
5. **Simultaneity beats magnitude** — >50 ms of audio-visual lag is felt. A small reaction *on* the hit reads as dancing; a big one smeared late reads as nothing. `f.beat/beatPhase/bpm` are **predicted** (a tempo model) — ornament only; hits must be driven by actual events.
6. **Ownership/coupling follow physics** — a broadband transient touches every band; what physics couples should respond together; avoid every element reacting to one global scalar in unison.
7. **Silence breathes** — in silence, relax to an autonomous living rest state, never frozen/black (`f.quiet`; bloom on `f.burst`).
8. **Engine = measurement, scene = interpretation** — the shared engine reports neutral data; each scene decides what it means.

---

## The neutral engine (`audio.bands`, as built in `js/band-analysis.js`)

8 log-spaced bands, edges `30 / 90 / 180 / 350 / 700 / 1400 / 3000 / 6000 / 12000` Hz (band 0 = sub/kick … 7 = air). Per frame, per band `b`:

| field | meaning |
|---|---|
| `energy[b]` | raw band level 0..1 (unnormalised, bass-dominated) |
| `env[b]` | auto-gained level, fast attack / slow release — "how active now", treble as legible as bass |
| `envSlow[b]` | auto-gained level, groove-speed — the musical line |
| `onset[b]` | 0..1 transient strength this frame (band-limited flux vs a drift-proof, absolutely-floored reference); fires on **every** band a transient touches |
| `tonal[b]` | 0..1 tonality (0 noisy → 1 pure tone) |

Scalar: `lift` 0..1 — where this passage sits in the song: 0 its thinnest, 1 its fullest, 0.5 the middle. Holds through a whole chorus (`env` settles back within seconds). For moods, never hits.

Scalar: `lowTransient` 0..1 — low-latency **time-domain** kick strength this frame, 0 when none (`lowRms`/`lowRef` exposed for the scope). The engine makes **no** visual decisions — no accents, ownership, ducking, or display curves. Those live in each scene (see `band-choir` for the reference).

### ⚠ API translation note
The research agents read the engine mid-refactor, so their reports cite the *old* prescriptive field names. Translate as:
- `kickNow` / `kickStrength` → **`bands.lowTransient`** (`>0` means fired; the value is the strength)
- `onsetNow[b]` / `accentNow[b]` / `accStrength[b]` → **`bands.onset[b]`** (continuous 0..1; the *scene* thresholds it into an accent and applies its own refractory/ownership)
- `punch[b]`, `duck`, `shown[b]`, `hum[b]`, `warm` → **scene-computed** from the neutral fields (band-choir's `interpret()` is the worked example)
- `env[b]`, `envSlow[b]`, `tonal[b]`, `energy[b]` → unchanged (exist as above)

---

## Cross-cutting findings (true across all six families)

1. **Every old scene fires its signature hit on the predicted beat** (`f.beat`) and/or reacts to **one global scalar** (`f.level`/`f.bass`/`f.onset`) in unison. These are the same two defects (principles 5 and 6) repeated ~20 times. The universal fix: route discrete events to `bands.lowTransient` / `bands.onset[b]` (actual, absolute-floored, per-band), and give existing spatial axes per-band owners.
2. **Never touch the simulation core.** Every agent independently concluded the reactivity gains live in the *skin* (spawns, lighting, events, per-region ownership), never the PDE/integrator/geodesic. Several scenes (orbital-cloud, nbody-grid, turing-bloom) already codify this "calm body + reactive skin" rule — they only need their *events* de-predicted.
3. **`f.burst` is already the correct silence-return accent** everywhere. Leave it.
4. **Raw spectrum suppresses treble.** Scenes reading `specLog`/the raw spectrogram (canyon, harmony-bloom ladder, chladni weights) have chronically dead treble — exactly what the engine's per-band auto-gain fixes. Three of these want a *whitened* spectrum at finer-than-8-band resolution (engine extension below).
5. **Two scenes are the wrong fit for band-energy** and should stay bespoke: harmony-bloom (pitch classes, `chroma[12]`) and vocal-tract (pitch/formants). The engine should *grow toward* them, not subsume them.

---

## Shared enablers to build first

- **`M.bandUniforms(prog, bands)` + `M.GLSL_BANDS`** (in `js/scene-utils.js`, **not** the engine). Uploads `env[8]`, `envSlow[8]`, `onset[8]`, `tonal[8]` as uniform arrays + `lowTransient` scalar, with GLSL accessors (`bandEnv(int)`, `bandAt(float x)`, `uLowTransient`). Every GPU scene below needs this; band-choir currently hand-rolls the `.fv` upload. All neutral fields are already `Float32Array`, so no Uint8→Float mirror is needed (a bonus of the neutral refactor).
- **Grouped convenience** (optional): `bandsLow/Mid/High` = auto-gained `env` of bands 0-1 / 2-4 / 5-7, to spare register-driven scenes (physarum, chladni) the averaging boilerplate.

## Engine extensions (build when the scene that needs them comes up)

Prioritised, each is neutral measurement (keep interpretation in the scene):

1. **Whitened spectrum / spectrogram** — per-bin (or per-column) auto-gained magnitude so treble displays aren't suppressed. Enables spectral-canyon and harmony-bloom's ladder. Add to `js/audio-textures.js` (a per-column running-average channel) + a `specLogWhite(x)` accessor in `js/scene-utils.js`.
2. **`chromaOnset[12]`** — per-pitch-class attack (positive chroma flux vs a per-class floored reference), mirroring the band onset logic over the 12 chroma bins in `js/features.js`. Enables harmony-bloom's per-note sparks. Belongs in the engine because chroma is computed there.
3. **`broadTransient`** — the time-domain kick detector generalised to full-band (or high-passed >1 kHz), ~0 ms latency, for consonant/plosive timing. Enables vocal-tract; useful anywhere a broadband hit matters.

---

## Per-scene plan

Each entry: **model** · **defect** · **change** (normalised to the neutral API) · **preserve** · **effort/verdict**. "Small" = <20 lines.

### Family A — organic GPGPU (physarum, lenia, turing-bloom)

**#2 turing-bloom** — Gray-Scott reaction-diffusion on a drifting feed/kill field. *Already* embodies calm-body+reactive-skin. **Defect:** tide-out, nucleation splats, and beat-bloom all fire on predicted `f.beat`. **Change:** (small) tide-out gate `f.beat&&f.bass` → `bands.lowTransient > 0.85`; golden-angle nucleation → `lowTransient`, plus mid/treble splats placed by which `onset[b]` fired; beat-bloom → a scene-side punch envelope. **Preserve:** the Gray-Scott drift/warp/regime machinery — do not touch. **Verdict:** pure signal swap, highest-ROI in the family.

**#4 lenia** — Bert Chan continuous CA; real Orbium gliders born by the music. **Defect:** births (the whole point) fire on predicted beat; bass pump has no figure/ground. **Change:** births → `bands.lowTransient` (vigour ∝ strength) + register-placed births from `onset[b]` (bass→centre, treble→outer ring); split the light pump into a capped sustained term + an exclusive accent term. **Preserve:** the convolution/growth params (μ/σ/R) are inviolable physics; the dominant negative space. **Verdict:** narrow, surgical; births are the only real defect.

**#0 physarum** — Jones slime-mould, 3 species owned by 3 registers (already good ownership). **Defect:** centre-pull on predicted beat; one global `f.flux` jerks all species' steering; treble scatter on global relative onset. **Change:** centre-pull → `lowTransient`; per-species turn rate from that species' grouped `onset`; scatter → treble-band `onset`. Feed deposit/physiology from grouped `env`/`envSlow` instead of `bass/mid/treble`. **Preserve:** 3-species RGB structure (caps ownership at 3 — don't force 8); slow network emergence — keep sim params on smoothed envelopes, never accents. **Verdict:** honester events + de-unison, not more reactivity.

### Family B — fluids/emissive (ink-nebula, aurora-veil, stellar-nursery)

**#1 ink-nebula** — Stam stable-fluids solver; the family's most reactive scene already. **Defect:** headline ring + frame-brighten on predicted beat; random side-jets on one global onset. **Change:** ring detonation → `lowTransient` (keep `beatCount` incrementing on `f.beat` so the slow *sweep/black-jet schedules* stay tempo-locked — legit ornament); side-jets → per-register `onset[b]` (hats = small treble jets, snares = bigger mid jets); frame-brighten → scene duck. **Preserve:** the dark eye, the one-directional sweep (its calm body), the 2 s billow, the half-time gate at high BPM. **Verdict:** surgical; keep the sweep on predicted beat deliberately.

**#14 stellar-nursery** — raymarched volumetric nebula, radius→frequency shell lighting. **Defect:** shockwave shells (headline accent) on predicted beat; core star flares on a *smoothed* `percussive` scalar (no real punch). **Change:** shockwave trigger → `lowTransient` (keep `|| f.burst`; brighter shell on harder kick); add a real per-hit core flare; gate outer-rim twinkle on treble `onset[b]`. **Preserve:** `specLog` per-shell lighting (finer than 8 bands = identity) — don't route through bands. **Verdict:** flagship one-line trigger swap + strength scale.

**#11 aurora-veil** — 512-column spectrogram curtain, deliberately smooth/non-strobing. **Defect:** only the kick-ripple, and it's on FFT-late `f.bassFast`, applied to the whole veil. **Change:** (small, ~12 lines) a scene-side ripple envelope set by `lowTransient` and decayed, replacing `uBassFast`; phase-seed per kick. **Preserve:** everything else — this scene is *anti-reactive by design*. **Verdict:** do NOT adopt bands for the curtain (would coarsen 512 columns into 8 stripes); one latency fix only. Push back on "more reactive."

### Family C — flocking/particles (murmuration, sync-swarm, star-river)

**#12 murmuration** — field-based boids; audio drives energy, never fragmentation. **Defect:** curl amplitude + flight tempo ride global `f.level` (whole flock pulses as one); agitation waves on predicted beat. **Change:** waves → `lowTransient` + per-register `onset[b]`; give each bird a band `b=int(hash*8)` and drive its curl amplitude/jitter/tempo from `env[b]` (differential rolling shows spectral structure). **Preserve:** `wAlign/wCoh/wSep` audio-free (never let audio raise separation — the documented "detonated it" mistake); the roost-leap can stay on predicted beat (slow ornament). **Verdict:** per-band turbulence + real-kick waves; keep it one cohesive body.

**#16 sync-swarm** — swarmalators (coupled phase oscillators). **Defect:** *no actual event used anywhere* — the disc breathe (`stir`) rides predicted beat; all 4096 agents spin/sync in unison. **Change:** (small, ~3 lines) `stir` → `lowTransient`; gentle per-agent ω spread from `env[b]`; a small accent term deepening `K` on a hit (capped). **Preserve:** never drive attraction with loudness (crushes the disc — documented failure); the rainbow phase-wave coherence — spread ω *gently*, don't shatter. **Verdict:** `stir → lowTransient` is the unambiguous first win.

**#3 star-river** — Bridson curl-noise flow, 262k particles. Weakest-connected; most to gain. **Defect:** `level` alone drives brightness+speed+size (one signal, three jobs); zero per-band ownership; pulse/rotation on predicted beat. **Change:** add `M.GLSL_SPECTRUM`/bands to the draw shader; band per particle → brightness/size from `env[b]`, flare on `onset[b]`; central respawn → `lowTransient`, localized respawns → `onset[b]`; whole-frame pulse → scene punch. **Preserve:** color stays **positional** ("not confetti") — per-band signals modulate brightness/size/flare/speed, **never hue**. **Verdict:** full adoption clearly warranted; the fewest identity constraints in the family.

### Family D — space physics (event-horizon, orbital-cloud, nbody-grid)

**#17 event-horizon** — Schwarzschild geodesic raymarch. Cinematically strongest, most restrained. **Defect:** photon ring flickers on predicted beat; five couplings to one `bass` scalar (no figure/ground). **Change:** (small, ~1 line) photon ring → scene punch from `lowTransient` (a real kick "rings" the hole); lensing sustained term → `envSlow[0]+envSlow[1]` + a *small* kick lurch; let `uFov` ride an air band, not a 4th bass clone. **Preserve:** no per-band anatomy to own — do NOT force it; never jitter camera, snap lens, strobe ring, or raise the brightness ceiling. **Verdict:** needs *event honesty*, not more motion. Ship the ring swap alone if only one.

**#18 orbital-cloud** — Metropolis-Hastings on |ψ|², calm body + spectral skin. Source of the house rules. **Defect:** skin twinkle on one global `f.onset` (unison), even though tip *brightness* already maps azimuth→`specLog`. **Change:** extend the existing azimuth ownership to *events* — pass `onset[8]`/scene-punch as a uniform array, index by `int(az*8)` so a hi-hat sparkles only treble-facing tips, a snare the mids; skin agitation → treble `env` + `lowTransient` jolt. **Preserve:** the body layer, Metropolis sim, superposition math, transition cooldown — untouched. **Verdict:** least structural change; even its predicted-beat morph is fine to leave.

**#19 nbody-grid (two-body)** — genuine N-body, per-region band ownership already best-in-class. **Defect:** sun flare + tracer surge use one global `f.onset` in unison (undercutting the per-region ownership it otherwise nails); tracer twinkle on predicted beat. **Change:** pass `onset[8]`/scene-punch as a uniform; in `BODY_VERT`/`TUPDATE` index by the body's/region's band so the ember sun flares on `lowTransient`, the blue sun on treble onsets; drop `uBeat` from tracer twinkle. **Preserve:** the integrator, music-static fabric, orbit-driven gravitational waves, camera lag — all hard-won, documented; do not let audio touch them. **Verdict:** band-indexed events make it *more reactive AND more physically legible* — strengthens identity.

### Family E — geometric/motion (chaos-cathedral, escher-gate, obsidian-sanctum, hyperdrive)

**#6 chaos-cathedral** — GPU strange attractor, collapse/re-crystallise between parameter sets. **Defect:** the morph (signature event) on predicted beat + BPM-confidence. **Change:** (small) morph trigger → `bands.lowTransient > 0.9` (keep the 9 s sparse-passage fallback); optional mid-accent jitter re-condense; zoom from `envSlow[0]` not raw `bassFast`. **Preserve:** the known-good attractor sets — do NOT band-modulate coefficients; it's genuinely one global object, so don't force principle 6. **Verdict:** one load-bearing change (the morph trigger).

**#7 hyperdrive** — analytic polar warp tunnel. **Defect:** severe single-scalar unison (`level`/`bassFast` drive travel+stars+master+zoom+CA+core together); rings on predicted beat. **Change:** ring launch → `lowTransient` (punch ∝ strength); give the 3 visual strata (spokes/lattice-rings/travel) 3 different band owners via `envSlow`; kick zoom+CA from a `lowTransient`-fed envelope; reserve a white-hot core exclusively for a real kick. **Preserve:** the always-on star rush (keep a travel floor — principle 7); the seamless-lattice math. **Verdict:** rings-on-kick + 3-band layers, both high-value, no identity cost.

**#8 obsidian-sanctum** — raymarched Mandelbox; "music reshapes the fractal." The one **house-rule violator** (smoothed `bass`/`mid` continuously deform the core SDF fold every frame). **Change:** (small) hold `scale`/`fold` steady; on `lowTransient > 0.9` (with ~1.5 s cooldown) spring them to the next preset and ease back — snap-then-settle, gated to real kicks; split emission into capped sustained + exclusive per-altitude accent from `onset[b]`. **Preserve:** the thesis (structural response) — resolve the collision by *gating* topology to kicks, not freezing it; keep camera on `phase*`. **Verdict:** the gate fixes both the jitter AND makes the identity legible for the first time.

**#13 escher-gate** — Poincaré-disk hyperbolic tiling; strongest *mood* reactivity in the family. **Defect:** re-tessellation counts predicted beats; vertex flash blends predicted beat into a percussive smear. **Change:** (small) count `lowTransient` (or any `onset[b]`) events to N for re-tessellation (keep `|| f.burst`); vertex flash → per-register `onset[b]` (treble hits → rim vertices, kick → central tiles). **Preserve:** the *rarity* and wholeness of re-tessellation — don't fire it more often; the depth→`specLog` lighting (already good). **Verdict:** two discrete events moved from predicted to actual; the mood side needs nothing.

### Family F — spectrum/voice (spectral-canyon, chladni-resonance, harmony-bloom, vocal-tract)

**#5 chladni-resonance** — real Chladni eigenmodes, 3 mode pairs ↔ 3 registers. **The clearest ADOPT case.** **Defect:** mode weights use non-normalised `bass/mid/treble` → treble mode pair nearly static; strikes OR predicted beat with global relative onset. **Change:** (small) weights ← grouped auto-gained `env` (low/mid/high) → treble resonates as strongly as bass; strikes ← per-register `onset[b]` scaling the spring impulse (kick→pair 1, mid→pair 2, treble→pair 3); retire `uBeat` line pulse. **Preserve:** the physics equation and 3-mode-pair concept (untouched). **Verdict:** bespoke access is strictly *worse* than the engine here; adopt fully, zero identity loss.

**#9 spectral-canyon** — raymarched terrain that *is* the scrolling spectrogram. **Defect:** raw byte-FFT spectrogram → treble half of the canyon chronically flat; sky ornaments on predicted beat; lone meteor on global relative onset. **Change:** **(needs engine ext #1)** whiten the spectrogram per frequency-column → treble ridges erupt as tall as bass (biggest win); meteor/crest flashes → real per-register `onset[b]`; replace `uBeat` sky pulses with `envSlow`/real accents. **Preserve:** the 512-column terrain (identity) — do NOT adopt 8 bands. **Verdict:** HYBRID — the engine should *learn whitening from this scene*; keep the spectrogram.

**#10 harmony-bloom** — 12-petal chroma mandala; chords as shapes. **Defect:** interior ladder uses non-normalised `specLog` (dead treble rings); onset sparks fire on one global onset across all 12 petals in unison; spin on predicted beat. **Change:** (small) interior ladder → per-band `env` (8 bands enough for a coarse ladder); **(needs engine ext #2)** per-note sparks from `chromaOnset[12]` so a struck C flashes the C petal alone; spin → `lowTransient` or `f.burst`. **Preserve:** the `chroma[12]` petals + circle-of-fifths hue — band-energy is the WRONG abstraction for pitch classes; keep bespoke. **Verdict:** KEEP chroma heart; the engine grows a `chromaOnset[12]` for it.

**#15 vocal-tract** — FDTD acoustic-cavity source-filter synthesis (formants as standing waves). **Defect:** consonant puff on FFT-late global onset. **Change:** **(needs engine ext #3)** consonant/plosive timing ← `broadTransient` (broadband, ~0 ms) so plosives land on time. **Preserve:** everything else — formant geometry, pitch drive, voiced/unvoiced split are correct and identity-defining. **Verdict:** categorically the wrong scene for band-energy — KEEP bespoke; the only change is one additive engine measurement. Do not push bands near it.

---

## Recommended execution order

**Phase 0 — shared enablers (do first):**
`M.bandUniforms` + `GLSL_BANDS` helper in scene-utils (unblocks every GPU scene).

**Phase 1 — trigger swaps (predicted beat → `lowTransient`/`onset[b]`):** tiny, high-impact, low-risk. Suggested first three to build confidence: **turing-bloom**, **sync-swarm** (`stir`), **event-horizon** (photon ring) — each ~1–5 lines and immediately felt. Then the rest of the swaps: chaos-cathedral, escher-gate, hyperdrive, lenia, physarum, ink-nebula, stellar-nursery, murmuration, star-river.

**Phase 2 — per-band ownership** (break global-scalar unison): chladni (adopt), star-river, hyperdrive (3 strata), orbital-cloud, nbody-grid, murmuration, physarum, obsidian emission.

**Phase 3 — figure/ground + structural gating:** obsidian (gate topology), lenia/turing/hyperdrive light headroom.

**Phase 4 — engine extensions + their scenes:** whitened spectrogram → spectral-canyon + harmony-bloom ladder; `chromaOnset[12]` → harmony-bloom sparks; `broadTransient` → vocal-tract.

**Mostly leave alone (by verdict):** aurora-veil (one latency fix, never adopt bands), event-horizon (ring only), vocal-tract (consonant timing only), chaos-cathedral (morph only).

Each scene is verifiable headlessly against real music:
`npx electron .claude/skills/run-orphic/driver.cjs song <idx> <track.pcm> 30` — plus the **band scope** (scene 22) to watch the engine's raw measurements while a scene reacts.
