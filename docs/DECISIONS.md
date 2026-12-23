# Decisions

What we removed or changed our minds about, why, and how to get it back. Newest first.

Add an entry when a scene or feature is removed, or when a choice would puzzle someone
reading the code later. Write down the reason, because git keeps the code but not always
the why.

## Bringing a scene back

Every removed scene is still in git. Take its file name and removal commit from the table:

1. Copy the file back from just before it was removed. For the original chladni scene:

   ```bash
   git checkout 34380f9^ -- js/scene-chladni-resonance.js
   ```

2. Add its line to `index.html`, among the other scenes and after `js/plate-floor.js`. The
   order there is the order in the app.

   ```html
   <script src="js/scene-chladni-resonance.js"></script>
   ```

3. Run `npm run test:smoke`, which loads every scene.

Use this rather than `git revert`, which can hit conflicts once `index.html` has changed.
The scenes below were all run again from git on 2026-12-23, and all of them worked.

## Removed scenes

| Removed | Scene | File | Commit | Why |
|---|---|---|---|---|
| 2026-12-23 | murmuration I · formations | `js/scene-murmuration-formations.js` | `6f54d1d` | Kept beside black water for comparison, and it kept winning on clarity. Black water took on its beat colours, with kicks from the front and snares from the tail, and its smooth waves of light, so it was no longer needed. |
| 2026-12-23 | murmuration · dusk flock (the original) | `js/scene-murmuration.js` | `4482e87` | Replaced by the flock over black water. It looked flat and far away, it lurched on guessed beats, and hardly any beats could be seen. |
| 2026-12-23 | murmuration II · in silence, and II · from the hillside | `js/scene-murmuration-dusk.js` | `4482e87` | One file with both. It looked the most like real birds, but the music had to push the flock to be seen, and that looked unnatural. |
| 2026-12-23 | hyperdrive · neon tunnel (the original) | `js/scene-hyperdrive.js` | `7085b85` | Replaced by night flight. Its surge of speed was the best thing about it, and night flight kept that. But its rings followed a guessed beat and arrived late, and loudness moved everything at once. |
| 2026-12-23 | chladni resonance · cymatics (the original) | `js/scene-chladni-resonance.js` | `34380f9` | Replaced by strings and powder. It was bold and simple, but its treble patterns barely moved and its shapes were random, not tied to the chords. |
| 2026-12-23 | chladni resonance II · singing sand | `js/scene-chladni-sand.js` | `f90c2c5` | Lost to version III in a side-by-side. Cleaner and more about light, where III is more physical. |
| 2026-06-11 | oscillating tissue · bioelectric | `js/scene-bioelectric.js` | `b47669f` | One of five experimental scenes. Only sync swarm made the cut. No fuller reason was written down. |
| 2026-06-11 | living ecology · neural ca | `js/scene-ecology.js` | `b47669f` | Same |
| 2026-06-11 | defect braid · active nematic | `js/scene-nematic.js` | `b47669f` | Same |
| 2026-06-11 | crow cascade · vortex tangle | `js/scene-vortex.js` | `b47669f` | Same |

Singing sand had two earlier versions: `5b88780` (the first) and `724d99a` (rings, before
the coloured floor). To get one, use that commit without the `^` in step 1.

The black water flock had several versions, all in `js/scene-murmuration-night.js`: `9f28724`
(one constant tornado), `263e645` (free birds), `866ac95` (formations and a staged camera),
`6db1feb` (one colour per group), `cf6adfc` and `b3541ad` (one body, grey at rest). We went back
to `866ac95`, which had the best colour and energy.

## Other decisions

**2026-12-23: finished scenes come first in the list.** A scene moves to the front once it has been
redone on the new audio engine and we're happy with it, so they're easy to flip through. The order
is set in `index.html`.

**2026-12-23: in murmuration, the music lights the birds and doesn't push them.** Pushing them
hard enough to show a beat stopped it looking like a flock. What we learned on the way:

- One colour per group made each sound easy to follow, but it looked like a flag, and it lost
  the energy of colours crossing.
- Colour that stays on for as long as a note is held leaves nothing for the next note to do.
- Close up, a shape that jumps in size on a beat looks like a camera that jerks. Beats may race
  the birds round a shape, but its size and its centre only change slowly.
- The camera moves by itself and lets the birds cross the frame. Tied to the flock, it shook.
- Formations need variety. With one set camera move each, they became predictable, so the views,
  endings, timing and sizes now differ every time.
- Colour comes from iridescence and opens up with the song (`64da2a3`). Quiet parts are close to
  one colour, so a chorus has somewhere to go.
- With no drums, each note is one smooth wave from front to tail. Lighting the flock by pitch
  (`5bbb033`) followed the tune more closely, but the inside rippled and that was all you saw.

**2026-12-23: first light builds its galaxy instead of lighting one up.** It started as a new
star river and became its own scene, so star river is unchanged. Earlier versions are in git:
`2ac9796` (lots going on, with past songs as galaxies in the sky), `62c768c` (one sea, one
voice), `b02fdd7` (arms drawn beforehand and lit by the music) and `dee997f` (the first one
the song builds). What we learned on the way:

- Each sound does one thing, in one place. The first version was lively, but nobody could
  tell what was doing what.
- The stars themselves have to move. Light sliding along fixed stars looked like a waving
  cut-out.
- It must never need to hear a song end. People skip, pause and play mixes with no gaps.
- A missing low end is not a quiet passage. A treble riff before a drop is often the most
  exciting part.
- Close shots give energy and wide ones give shape, so the camera alternates.

**2026-12-23: in hyperdrive, draw the strokes and not the level.** The lanes used to show
how loud each band was. In busy music that lit them almost all the time, so nothing could
be seen to move. Each strike now sends its own packet of light, with dark behind it. Any
scene that shows sound travelling needs those gaps.

**2026-12-23: hyperdrive's speed surges with the beat.** The first version of night flight
smoothed the speed to keep it calm, and it lost the thrill of the original. Speed is also
measured in widths of the tunnel, because a wider tunnel makes the same speed feel slower.

**2026-12-23: chladni resonance reacts through sand, lines and light, not by bumping.** A
version where the whole plate punched on every beat scored best when we measured how hard
beats landed. To watch, it was too fast and jittery. Trust the eye over that number.

**2026-12-22: a drop is the first kick or snare after the music holds back.** The first
version, which looked for a jump in loudness, fired at the wrong moments and was removed
in `728e0c8`. The current rule is in `147ff10`. The engine still reports its own `drop`
value, but it isn't reliable, so scenes should use `M.makeTension()`.

**2026-12-22: a doubtful kick needs a beat around it** (`0ecf22b`). Plucked acoustic bass
sounds enough like a kick to fool the detector. The cost is that a soft first kick after a
stretch without drums can be missed.

**2026-12-22: training data stays out of the repo.** The kick and snare model and its
training scripts are public. The songs, labels and hand taps are not, and git ignores them.
See [the training README](../tools/kick-training/README.md).

**2026-12-22: voice-call processing is off for captured audio** (`f7d2f0d`). Chromium was
applying noise suppression, echo cancelling and auto gain, which removed many of the drums
before ORPHIC heard them. Don't go back to plain `audio: true`.

**2026-06-19: event horizon lost its beat shockwave** (`ad7b83b`). It looked like a
distracting band laid over the gas.

**2026-06-19: orbital cloud went back to its soft look** (`16d502b`). A crisper rewrite
(`1d36b59`, `db8778e`) reacted more but no longer looked like an electron cloud.

**2026-06-10: the voice scene stopped being a pitch chart** (`9b6a0ae`). A scrolling line
was a readout, not a living system like the other scenes, so vocal tract replaced it.

**2026-06-10: the Chrome extension was removed** (`00ec223`). The desktop app captures
system audio directly, so the extension was no longer needed.
