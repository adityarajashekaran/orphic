#!/bin/bash
# previews/<name>.m4a -> mono pcm, and the drum, bass and vocal tracks of each song
set -e; cd "$(dirname "$0")"; PY=${PY:-demucs/venv/bin/python}; mkdir -p demucs/in demucs/out
for f in previews/*.m4a; do n=$(basename "$f" .m4a)
  ffmpeg -v error -y -i "$f" -ac 1 -ar 44100 -f f32le "previews/$n.pcm"
  ffmpeg -v error -y -i "$f" -ar 44100 "demucs/in/$n.wav"
done
"$PY" -m demucs -n htdemucs --float32 -o demucs/out demucs/in/*.wav
for d in demucs/out/htdemucs/*/; do n=$(basename "$d")
  for k in drums bass vocals; do ffmpeg -v error -y -i "$d$k.wav" -ac 1 -ar 44100 -f f32le "demucs/$n.$k.pcm"; done
done
