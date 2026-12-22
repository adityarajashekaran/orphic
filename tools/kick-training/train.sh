#!/bin/bash
# labels in gold.json and snares.json -> new-kick-model.js. A few minutes on 8 cores.
# HOLDS="none ppc" also trains models that never heard ppc, for uh.cjs.
set -e; cd "$(dirname "$0")"; PY=${PY:-demucs/venv/bin/python}; HOLDS=${HOLDS:-none}; J=${J:-8}
mkdir -p Dmash Vmash Smash models; rm -f kset_early.npz kset_late.npz sn.npz models/*_none_0.json
V=D xargs -P $J -n 3 node mash.cjs < jobs.txt
for i in $(seq 1 20 121); do echo $i $((i+20)); done | V=D xargs -P $J -L1 node synth.cjs
for i in $(seq 0 20 460); do echo $i $((i+20)); done | xargs -P $J -L1 node synsn.cjs
ls demucs/*.vocals.pcm | sed 's#.*/\(.*\)\.vocals\.pcm#-,\1,0#' | V=V xargs -P $J -n 2 node mashv.cjs
"$PY" -W ignore snare.py
for h in $HOLDS; do echo $h; done | TAG=A LO=.8 TL=.35 xargs -P $J -I{} "$PY" -W ignore kkrob.py {} &
for h in $HOLDS; do echo $h; done | TAG=C HID=20 SY=.15 xargs -P $J -I{} "$PY" -W ignore snfold.py {} 0 &
wait
"$PY" install.py new-kick-model.js
