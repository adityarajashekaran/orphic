# ORPHIC — audio-reactive generative visualizer

<p align="center">
  <img src="docs/assets/banner.jpg" alt="ORPHIC — sync swarm scene" width="100%">
</p>

> When I was a kid I'd lose whole evenings to the visualizers bundled with
> Winamp and Windows Media Player — geometry blooming and folding in time with
> whatever album I was wearing out that month. They weren't decoration. They
> told a little story alongside the music, and I'd sit there transfixed,
> watching the song *become* something I could see.
>
> Then streaming happened. Spotify, YouTube, Apple Music — the music got
> infinite and the picture went away. The visualizers that survived feel frozen
> in 2004: the same tired bars and plasma, oblivious to the decade of GPU and
> audio-DSP advances that happened in the meantime. I missed staring at sound.
> So I built ORPHIC to bring that feeling back — and drag it firmly into the
> present.

**ORPHIC turns whatever you're already playing into a living, generative
light show.** More than twenty GPU scenes — slime molds, fluids, fractals, flocks,
nebulae, black holes, singing sand — react live to **anything coming out of your speakers**
(Spotify, YouTube, a DJ set, a film), and an automatic speech-vs-music detector
re-tunes the visuals the moment a voice takes over. Run it as a desktop app
(Electron) that captures **everything on the machine** natively, or as a
zero-dependency web page you can open with a double-click. Until you hit play,
the landing screen drifts through an idle attract mode — a real scene breathing
to a gentle synthetic groove.

<p align="center">
  <a href="https://github.com/soulaflare/orphic/releases/latest"><img src="https://img.shields.io/github/v/release/soulaflare/orphic?label=download%20for%20macOS&logo=apple&color=8be9fd" alt="Download the latest macOS release"></a>
</p>

**[⬇ Download for macOS (Apple Silicon)](https://github.com/soulaflare/orphic/releases/latest)** — needs macOS 14.2+; first launch needs a [one-time Gatekeeper step](#signing--distribution). Or [run it in a browser](#run-it--web) with no install.

_Read the story behind ORPHIC at [horizonfall.com/projects/orphic](https://horizonfall.com/projects/orphic)._

## Gallery

<table>
  <tr>
    <td width="33%"><img src="docs/assets/hyperdrive.jpg" alt="hyperdrive · night flight" width="100%"><br><sub><b>hyperdrive</b> · night flight</sub></td>
    <td width="33%"><img src="docs/assets/physarum.jpg" alt="physarum · living network" width="100%"><br><sub><b>physarum</b> · living network</sub></td>
    <td width="33%"><img src="docs/assets/chaos.jpg" alt="chaos cathedral · de jong attractor" width="100%"><br><sub><b>chaos cathedral</b> · de jong attractor</sub></td>
  </tr>
  <tr>
    <td width="33%"><img src="docs/assets/lenia.jpg" alt="lenia · alien garden" width="100%"><br><sub><b>lenia</b> · alien garden</sub></td>
    <td width="33%"><img src="docs/assets/aurora.jpg" alt="aurora veil · spectral curtains" width="100%"><br><sub><b>aurora veil</b> · spectral curtains</sub></td>
    <td width="33%"><img src="docs/assets/stellar.jpg" alt="stellar nursery · ember nebula" width="100%"><br><sub><b>stellar nursery</b> · ember nebula</sub></td>
  </tr>
</table>

<sub>Six of the scenes, captured live to a synthetic groove. The full set is in the in-app pattern panel (press <code>g</code>).</sub>

## Run it — web

Open `index.html` in **Chrome or Edge** (double-click works — no server, no
build, no dependencies), hit **capture system audio**, share a tab, and tick
"Share tab audio" in the picker.

Other browsers won't break anything — the page still loads and draws. But
Firefox and Safari never hand over tab audio, so the capture button just shows
a small "no audio shared" note and there's nothing for the visuals to react to.
For sound, stick to Chrome or Edge.

**Want true whole-system audio with zero setup?** Use the desktop app (below).
On macOS it captures everything playing on your machine — no picker, no
tab-sharing, no virtual drivers.

## Run it — desktop (Electron)

The desktop shell captures true whole-system audio with no picker, no virtual
drivers and no extra dependencies, via Chromium's OS loopback capture
(`setDisplayMediaRequestHandler` + `audio: 'loopback'`):

| platform | backend | requirement |
|---|---|---|
| Windows 10/11 | WASAPI loopback | none |
| macOS | CoreAudio process taps | **macOS 14.2 (Sonoma) or later** — the app refuses to launch on anything older (process taps don't exist there, capture would be permanently silent); one-time "System Audio Recording" consent |

Prebuilt macOS (Apple Silicon) builds are on the
[Releases page](https://github.com/soulaflare/orphic/releases/latest) — download
the `.dmg`, drag ORPHIC to Applications, and see [Signing & distribution](#signing--distribution)
for the one-time first-launch step.

Or clone the repo and build your own native app: `npm run dist:win` makes
a Windows installer (whole-system audio via WASAPI loopback, no extra setup).

Linux isn't officially supported — there's no packaged build and it's untested
— but the code paths are all there (PulseAudio/PipeWire loopback behind an
auto-set feature flag, MPRIS transport), so it runs from `npm run dev` and can
likely be packaged by adding a Linux target. No promises.

```sh
npm install
npm run dev          # develop (renderer is static — reload with Cmd/Ctrl+R)
npm run test:smoke   # build + run the all-scenes self-test inside Electron
npm run test:audio   # check the audio engine against known sounds
npm run dist:mac     # package (also: dist:win)
```

The same `js/` + `css/` + `index.html` power both targets — the renderer
feature-checks `window.orphic` (exposed by the preload bridge) to decide
between native loopback and the browser tab-share picker. The TypeScript
main/preload processes live in `src/`, built by electron-vite; packaging is
electron-builder (`electron-builder.yml`, hardened with Electron fuses, the
renderer served over a CSP'd custom `orphic://` scheme, sandbox + context
isolation on).

macOS note: if capture starts but stays silent, the one-time system-audio
consent was declined — re-enable it in System Settings → Privacy & Security
(the app shows a hint when this happens, a known Chromium behavior where the
stream goes dead silently instead of erroring, electron/electron#49607).

### Signing & distribution

Packaged builds are currently unsigned: macOS Gatekeeper shows an
"unidentified developer" warning and Windows SmartScreen an "unknown
publisher" one.

> **Downloaded a build from the Releases page?** It's ad-hoc signed but not
> notarized, so the first launch is blocked. To open it on macOS:
>
> 1. Open the `.dmg` and drag **ORPHIC** into **Applications**.
> 2. Launch it. macOS says *"Apple could not verify ORPHIC is free of
>    malware"* and refuses.
> 3. Open **System Settings → Privacy & Security**, scroll to the
>    Security section, and click **Open Anyway** next to the ORPHIC
>    message — then confirm. (On macOS 14 Sonoma you can instead
>    right-click the app → **Open** → **Open**.)
>
> You only do this once. The app is safe — it's just not paying Apple's
> $99/yr notarization toll. Needs macOS **14.2 or later**, and it asks
> once for **System Audio Recording** permission so it can see what's
> playing. (You can always skip all this and just run it in a browser —
> see [Run it — web](#run-it--web).)

To sign properly (no warning for downloaders):

- **macOS** — join the Apple Developer Program ($99/yr), create a
  *Developer ID Application* certificate, then set `CSC_NAME` (or
  `CSC_LINK`/`CSC_KEY_PASSWORD`) and notarization credentials
  (`APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, `APPLE_TEAM_ID`) in the
  environment — electron-builder signs and notarizes automatically when
  they're present.
- **Windows** — buy a code-signing certificate (OV ≈ $100–300/yr; EV removes
  the SmartScreen warning immediately, OV only after reputation builds), then
  point electron-builder at it via `win.signtoolOptions` or the
  `CSC_LINK`/`CSC_KEY_PASSWORD` env vars. Azure Trusted Signing is the
  cheaper modern alternative (~$10/mo).

### Controls

The HUD (wakes on mouse move): scene pill with pattern number + auto-cycle
progress (click it for the full pattern panel), live BPM with a beat-pulsing
dot, music/speech/ambient badge, system-audio and microphone buttons, auto-cycle toggle, fullscreen, and a stop
button back to the landing screen. In the desktop app a centered transport
cluster (previous · play/pause · next) drives whatever the OS is playing —
Spotify/Music on macOS, media keys on Windows, MPRIS on Linux.

| key | action |
|---|---|
| `space` / `enter` | landing: start capture · panel: select the highlighted pattern |
| `space` | playing: skip to the next pattern |
| `s` | system audio on / off |
| `m` | microphone on / off |
| `g` / right-click / click the scene pill | pattern panel: arrows navigate the grid, click or enter to pick |
| `←` `→` | previous / next pattern (in the panel: move across the grid) |
| `↑` `↓` | move up / down the pattern grid (panel open) |
| `a` | toggle auto-cycle (switches pattern every ~45 s, on a beat) |
| `f` / double-click | fullscreen |
| `k` | play / pause the system player (desktop app) |
| `j` / `l` | previous / next track (desktop app) |
| `esc` | close the panel — or, while playing, stop capture back to the landing |

## The patterns

| # | scene | system | reacts how |
|---|---|---|---|
| 1 | **murmuration · black water** | 260k birds in four groups, each following a leader with its own momentum, over still black water at night | the music lights the birds and never pushes them: kicks sweep from the front and snares from the tail, notes run down the body as threads of light. The birds are iridescent like real starlings, and the fuller the song, the more colour they show. Now and then the song calls a formation: a tornado, a wheel, a braid or a planet |
| 2 | **first light · every song a galaxy** | a galaxy that does not exist until something is played: each star is thrown out of the heart, and what lands is laid down in a map that the disc is drawn from | kicks and snares throw fans of stars that build the arms, notes are comets, bass is a swell, and the voice is a jet out of the core; how far things fly is the energy of the song, and the camera flies through it all |
| 3 | **hyperdrive · night flight** | a flight down a curving neon tunnel, where sound starts beside you and races ahead as light | every kick and snare pushes the ship forward; bass is the road, voices are your wings, hats are sparks, held notes are strings on the walls; a full passage opens the roof to the stars, and a drop is the jump to a new tunnel |
| 4 | **chladni resonance · strings and powder** | a Chladni plate with 360k grains: sand settles on the still lines, fine powder heaps where the plate moves (Faraday 1831) | the chord draws the figure; bass sounds at the centre, voices in the middle rings, hats at the rim; beats lift the powder, mids and highs light the floor |
| 5 | **band choir · spectrum voices** | eight orbs on soft physics, one per frequency band | the big orb is the beat, with snares hitting hardest and kicks lighter; the others each follow their own band. They draw together when the song holds back, and the first hit after that bursts them apart |
| 6 | **physarum · living network** | Jeff Jones (2010) slime-mold agents, 262k on GPU, 3 competing species | band-per-species: bass species is slow/heavy with long sensors, mid balanced, treble fast filigree — each only thrives while its band plays, so the mix decides territory; onsets scatter the treble species, beats pull the bass one inward |
| 7 | **ink nebula · stable fluids** | Jos Stam (1999) fluids + vorticity confinement | beats fire ink-jet rings, onsets side jets, treble adds swirl, speech rides pitch |
| 8 | **turing bloom · reaction-diffusion** | Gray-Scott (Pearson 1993), drifts between mitosis/worms/coral regimes | bass → feed rate, centroid → kill rate, beats stamp seeds on a golden-angle ring |
| 9 | **star river · curl-noise flow** | Bridson (2007) divergence-free curl noise, 262k particles | centroid → turbulence scale, bass → flow speed, onsets detonate respawn rings |
| 10 | **lenia · alien garden** | Bert Chan's continuous cellular automaton (2019) | bass shifts growth optimum, level speeds time, beats sow organisms |
| 11 | **chaos cathedral · de jong attractor** | Peter de Jong map, 262k iterated particles | beat-synced morphing between known-good parameter sets, bass breathes the camera |
| 12 | **obsidian sanctum · mandelbox** | raymarched Mandelbox (Lowe 2010), orbit traps | bass refolds the fractal's topology, mids twist the box fold, the live spectrum lights it by altitude (bass = base, treble = spires), palette follows the musical key |
| 13 | **spectral canyon · spectrogram terrain** | raymarched heightfield over the scrolling spectrogram | the landscape IS the spectrum: lateral = log frequency, depth = time — every sound erupts at the horizon and rides toward you; horizon carries a live EQ aurora |
| 14 | **harmony bloom · chroma mandala** | 12-petal flower + roto-zoom feedback echo | each petal is a pitch class sized by its energy (chords are visible shapes), petal hues sit on the circle of fifths, interior rings are a bass→treble frequency ladder, beats step the rotation |
| 15 | **aurora veil · spectral curtains** | night-sky aurora whose curtains are the equalizer | horizontal position = log frequency (bass curtains left, treble wisps right), curtain brightness/height = that band's peak-decay envelope (temporally smooth — breathes, never strobes), kicks ripple the veil, harmonic content raises it; rests fade it to one faint arc, the return floods the sky |
| 16 | **escher gate · hyperbolic tiling** | {p,q} Poincaré-disk tiling via (p,q,2) triangle-group folds | glides through hyperbolic space on loudness (rests freeze it to embers), re-tessellates every 8 beats or when music returns, tiling depth tiers lit per-frequency (bass = heart, treble = infinite rim), harmonic content thickens the lattice, percussive hits flash the vertices |
| 17 | **stellar nursery · ember nebula** | raymarched volumetric gyroid gas, emission/absorption | beats detonate shockwave shells through the gas, percussive energy flares the core star, harmonic content makes the gas glow, radius shells lit per-frequency; rests thin it to a dim ember and pull the camera away — the return is a supernova |
| 18 | **vocal tract · resonant cavity** | 2D FDTD acoustic wave field ringing inside a tube shaped like the vocal tract (closed glottis, open lips) | speech scene: a glottal pulse train at the live pitch drives the inlet and the formants bloom as bright vertical lobes; the vowel reshapes the tube (F1 openness, F2 frontness — /i/ and /a/ resonate as different bodies), unvoiced sibilants inject turbulent hiss, silence damps to black |
| 19 | **sync swarm · swarmalators** | O'Keeffe–Hong–Strogatz (2017) swarmalators: 4,096 agents each carrying a position *and* an internal phase, coupled both ways (phase reads as hue) | loudness drives the rainbow disc to rotate harder and brighter, beats breathe a pulse outward, a slow tide morphs between a tight ring, splintered clusters and a drifting cloud; only true rests disperse it to the dark |
| 20 | **event horizon · gravitational lensing** | a Schwarzschild black hole: light rays traced along curved paths, with a glowing accretion disk | bass deepens the bending and pulls the camera in, loudness spins and brightens the disk, beats flare the thin photon ring; rests dim it to an ember and the return floods it with light |
| 21 | **orbital cloud · hydrogen wavefunction** | 262k+ walkers sampling the hydrogen electron density \|ψ\|² | big musical moments move the electron to a new orbital through a real superposition; pitch, brightness and harmony choose which one, and the spectrum lights the tips of the lobes |
| 22 | **two-body · warped spacetime** | real Newtonian gravity: two heavy bodies, a lighter companion and passing wanderers on a warped grid | the orbits are left to physics; the stars carry the music, with inner ones on the bass and outer ones on the treble, and a big return can capture a new body |
| 23 | **band scope · analysis debug** | everything the audio engine hears, on one screen | a diagnostic view that auto-cycle skips: kicks and snares, eight bands, notes, tempo, stereo position and how full the song is |

## How it listens

ORPHIC hears in two layers. The newer one, the **band engine**
([`js/band-analysis.js`](js/band-analysis.js)), currently drives murmuration,
first light, hyperdrive, chladni resonance, band choir, band scope, the BPM readout and the timing of automatic scene changes. The
other scenes still use the original layer and are moving across one at a time
([plan](docs/REACTIVITY-ALIGNMENT.md)).

**The band engine**

- **Eight bands, bass to air.** Each is judged against its own last few seconds, so quiet
  treble is as easy to see as loud bass. Results are built to be the same at any refresh
  rate and at normal playback volumes.
- **Kicks and snares** come from a small trained model
  ([`js/kick-model.js`](js/kick-model.js)) that runs on your machine. It learned from
  separated drum tracks and hand-tapped songs to tell a kick from a bass note. A kick is
  reported about 20 to 50 ms after it starts.
- **Hits in any band:** hi-hats, piano notes, strums and consonants, each with the bands
  it touched.
- **Notes:** which of the 12 pitch classes are sounding, and which were just struck.
- **The shape of the song:** how full this passage is compared with the rest, whether it
  is building or thinning, and when it is holding back. A drop is the first kick or snare
  after the music has held back.
- **Tempo** is worked out from the hits it hears. It is a prediction, so scenes use it for
  ornament and never for anything that has to land on the beat.
- **Stereo:** where each band sits from left to right.

It isn't perfect. Plucked bass can still pass for a kick, very soft kicks can be missed,
and the tempo can come out at half or double speed. Band scope shows what it hears, which
is the quickest way to check a song.

**The original layer** ([`js/features.js`](js/features.js))

- a 4096-point FFT (Web Audio `AnalyserNode`) → bass/mid/treble envelopes, loudness,
  spectral centroid and flatness, and spectral flux
- onsets from an adaptive threshold, and tempo by autocorrelation
- a harmonic/percussive split (Fitzgerald 2010, median-filter proxy)
- rests: `quiet` rises into silence and `burst` marks the music returning, so scenes dim
  or freeze and then open up again
- pitch (80–1000 Hz) and vowel formants, which vocal tract is built on

**Shared by both**

- the raw spectrum, the waveform and a scrolling spectrogram are uploaded as textures
  every frame, so single frequencies can drive a scene
- slow motion runs on clocks that go faster when there is more sound, which avoids jitter
- speech or music: syllable-rate (≈4 Hz) modulation, pauses, voicing and beat confidence,
  smoothed so it doesn't flicker. The badge shows the current answer, and scenes re-tune

Design choices follow the verified findings of a deep research pass (June 2026):
Gray-Scott F/k as the ideal two-scalar audio target (Munafo's xmorphia map),
Lenia for stability under live perturbation (Plantec et al. 2023), envelope-
smoothed + AGC-normalized mappings and phase accumulators over raw values
(Listeningway, Graf-Opara-Barthet 2021 user study), event triggers for beats
and onsets (Patin's 1.3× energy rule lineage), and the IEEE/ACM TASLP 2020
finding that speech traces smooth arcs in time-frequency space.

## Developer notes

- [docs/DECISIONS.md](docs/DECISIONS.md): what was removed, why, and how to bring it back
- [docs/REACTIVITY-ALIGNMENT.md](docs/REACTIVITY-ALIGNMENT.md): the audio engine, and moving older scenes onto it
- [tools/kick-training/README.md](tools/kick-training/README.md): how the kick and snare model is trained
- WebGL2, classic scripts (no modules) so `file://` works; RGBA16F ping-pong
  buffers via `EXT_color_buffer_float` (graceful RGBA8 fallback)
- `index.html#test` — headless self-test: builds, steps and renders every scene
  once, logs `SCENE OK/FAIL` per scene
- `index.html#shot-N` — drives scene N with synthetic audio (600 sim frames)
  for screenshots
- `index.html#ui` — HUD + pattern panel forced visible over the idle scene,
  for styling work

## License

ORPHIC is dual-licensed.

**By default it's free software** under the
[GNU Affero General Public License v3.0 or later](LICENSE) (AGPL-3.0-or-later).
You may use, run, study, modify, and redistribute it under those terms —
including commercially, such as running it at paid events, installations, or
performances. Because it's the *Affero* GPL, if you redistribute it, build it
into a larger work, or run a modified version as a network service, you must
release that work's complete source under the AGPL too, keeping the existing
copyright and license notices intact (please credit ORPHIC / Aditya
Rajashekaran).

**For closed-source / proprietary use** — e.g. embedding ORPHIC's code inside a
proprietary music program or product — the AGPL won't fit, and you'll need a
separate commercial license. See [COMMERCIAL-LICENSE.md](COMMERCIAL-LICENSE.md);
terms are available on request via <https://github.com/soulaflare/orphic>.

Copyright © 2026 Aditya Rajashekaran.

---

Part of [horizonfall.com](https://horizonfall.com). More on ORPHIC, and the rest of what I've built, at **[horizonfall.com/projects/orphic](https://horizonfall.com/projects/orphic)**.
