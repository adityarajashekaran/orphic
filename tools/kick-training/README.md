# Kick and snare training

Everything needed to teach `js/kick-model.js` more songs. ORPHIC itself never uses this folder.

The ground truth is a running record that stays on your computer. Git ignores it, so back it up yourself:

- `../kick-taps.json`: beats tapped by hand. Big = snare or clap, small = kick. A song counts once it is marked finished.
- `gold.json` and `snares.json`: kick and snare times used for training. Finished taps win. Other songs use times read from the separated drums.
- `songs.json`: the songs, as `{ "name": "Title" }`. The short name is the file name everywhere else.
- `jobs.txt`: which songs' drums are mixed over which backing.
- `fixes.json`: optional notes on one song: corrections to its automatic labels, `kicksOnly` if its snares aren't labelled well enough to learn from, and `quietUntil` (seconds) if it opens without drums.

Keep song names in those files only. The scripts and this page are public, so they talk about genres.

Song audio, separated tracks and trained checkpoints are ignored too. Keep your own copy of the audio in `previews/`.

## Set up once

Needs `ffmpeg`, Node and Python 3.14.

```bash
cd tools/kick-training
python3.14 -m venv demucs/venv
demucs/venv/bin/pip install demucs==4.1.0 torch==2.16.0 numpy==2.5.5
```

Demucs downloads its model (84 MB) the first time it runs.

## Add a song

1. Put a clip of about 30 seconds in `previews/<name>.m4a` and add `<name>` to `songs.json` (create the file for your first song). A clip with a loud and a quiet section teaches the most.
2. Separate the drums: `./prepare.sh`
3. Tap it: `node tap/server.cjs`, then open http://localhost:4173. Tap the whole clip, then press **Mark finished**. Press `?` on the page for every key.
4. Update the labels and training mixes: `node gold.cjs && node audit.cjs && node jobs.cjs`
5. Train: `./train.sh`. This writes `new-kick-model.js` and leaves ORPHIC alone.

A song with no drums is useful too: it teaches what isn't a drum. Tap nothing and mark it finished.

Without step 3 the song still works, with labels from the separated drums. Check those by ear: they can be wrong.

## Before replacing the model

```bash
node mkdirm.cjs new A C 3
node tapscore.cjs now
node tapscore.cjs new
node sumlive.cjs new
node quiet.cjs new
```

- `tapscore.cjs`: the model against your taps, on every finished song. `now` is the model ORPHIC uses. `V=1` lists each miss.
- `sumlive.cjs`: share caught, and false hits, at normal volume, with volume and tone changed, and after a louder section.
- `quiet.cjs`: false hits where there are no drums, plus the test suite.
- `drumless.cjs`: false hits on your songs with the drums taken out, and on made-up guitar the model never trains on.
- `beat.cjs`: what band choir's big orb does on every song, with the model ORPHIC uses now.

Compare with the current model, not only with the labels. Good scores on songs it trained on prove little, so also run `HOLDS="none <name>" ./train.sh` and `node uh.cjs <name>`, which score a song the model never heard.

If it is better, copy `new-kick-model.js` over `js/kick-model.js`, then run `npm run test:audio` from the project root. Listen to whole songs too: 30-second clips hide changes between sections.

## Genres so far

| Genre | Labels |
|---|---|
| Synth-pop, two songs (one 1980s) | one tapped, one automatic |
| Dark electropop | tapped |
| K-pop | tapped |
| 1980s pop and funk | tapped |
| Pop with choir and orchestra | tapped |
| Hip-hop | tapped |
| French house | tapped |
| 1990s house | automatic |
| Drum and bass | tapped |
| Electronic soul with a wobbling sub-bass | tapped |
| Garage rock | automatic |
| Indie folk with soft acoustic drums | tapped, snares only |
| Folk, guitar with no drums | tapped (nothing to tap) |

One more clip, of no recorded genre, has automatic kick labels only.

Not covered yet, so expect mistakes and pick from here next: metal and punk (fast double kicks), jazz (brushes, ride cymbal), reggae and dancehall, trap (long 808s), Latin and Afrobeat (congas, claves, shakers), disco and funk with a live drummer, country, orchestral percussion, and live recordings.

## Tried and dropped (22 December 2026, 9 tapped songs)

Each looked better on the tapped songs and was worse or no better on songs held out of training:

- Nominating snares from 2.5-12 kHz instead of 400 Hz-6 kHz: 125 of 163 unheard snares, down from 134.
- Counting hand-tapped songs three times as much.
- Averaging several kick networks.
- Training the kick networks on guitar: fewer false nudges, but more false kicks on bass alone and slightly fewer real ones.
- Training the kick networks on a drumless song with plucked acoustic bass: more false punches on the tapped songs, and the unheard half of that song hardly improved. Asking for a clearer score while no beat is going did far more (`KICK_ALONE` in `js/band-analysis.js`).

The snare networks are the average of three runs. That is for steadiness: one single run missed every snare that played alone.

The shipped snare model averages two of those (`average.cjs`). One is also trained on drums made warmer and quieter, like an acoustic kit's (`V=W` in `mash.cjs`), and on music with no drums. The other hears neither and stays sharper on bright snares. Trained alone, the first one lost bright snares.

When comparing models on songs they never heard, retrain the old recipe too. Copies made before the latest training data flatter it.

## Files

| File | Does |
|---|---|
| `lab.cjs`, `snl.cjs`, `dsp.cjs` | find drum attacks in the separated drums |
| `gold.cjs`, `audit.cjs`, `taps.cjs`, `fixes.cjs` | turn attacks and taps into labels |
| `jobs.cjs`, `jobs.txt` | which songs' drums are mixed over which backing |
| `mash.cjs`, `mashv.cjs`, `synth.cjs`, `synsn.cjs` | make the training clips |
| `../guitar.cjs` | makes strummed and picked guitar with no drums, for training and tests |
| `inst-engine.js` | an older detector, changed to log what it hears. Training reads its band levels |
| `net.py`, `final2.py`, `kkrob.py` | train the kick networks |
| `snare.py`, `snfold.py` | train the snare networks |
| `average.cjs` | averages two snare models into one |
| `install.py` | writes the networks as JavaScript |
