#!/bin/bash
# labels in gold.json and snares.json -> new-kick-model.js. A few minutes on 8 cores.
# HOLDS="none <name>" also trains models that never heard that song, for uh.cjs.
set -e; cd "$(dirname "$0")"; PY=${PY:-demucs/venv/bin/python}; HOLDS=${HOLDS:-none}; J=${J:-8}
mkdir -p Dmash Vmash Wmash Smash models; rm -f kset_early.npz kset_late.npz sn.npz models/*_none_0.json
V=D xargs -P $J -n 3 node mash.cjs < jobs.txt
V=W xargs -P $J -n 4 node mash.cjs < jobs.txt # the same with drums like an acoustic kit's
for i in $(seq 1 20 121); do echo $i $((i+20)); done | V=D xargs -P $J -L1 node synth.cjs
for i in $(seq 0 20 460); do echo $i $((i+20)); done | xargs -P $J -L1 node synsn.cjs
# vocals alone, for songs that have drums (one without is already in jobs.txt whole)
node -p 'const G=require("./gold.json");Object.keys(G).filter(n=>G[n].T.length&&fs.existsSync(`demucs/${n}.vocals.pcm`)).map(n=>`-,${n},0`).join("\n")' | V=V xargs -P $J -n 2 node mashv.cjs
"$PY" -W ignore snare.py
for h in $HOLDS; do echo $h; done | TAG=A LO=.8 TL=.35 xargs -P $J -I{} "$PY" -W ignore kkrob.py {} &
# Two snare models, averaged. One hears warm, quiet drums and music with no drums in it, and is
# careful; the other hears neither, and is sharper on bright snares. Together they beat both.
for h in $HOLDS; do echo $h; done | TAG=W HID=20 SY=.15 xargs -P $J -I{} "$PY" -W ignore snfold.py {} 0,1,2 &
wait
for h in $HOLDS; do echo $h; done | TAG=P SKIP=WN HID=20 SY=.15 xargs -P $J -I{} "$PY" -W ignore snfold.py {} 0,1,2
for h in $HOLDS; do node average.cjs P W .7 C $h; done
"$PY" install.py new-kick-model.js
