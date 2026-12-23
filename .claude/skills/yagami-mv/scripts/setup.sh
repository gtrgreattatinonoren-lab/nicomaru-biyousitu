#!/bin/bash
# usage: setup.sh SONG   (run in the empty work folder)
# Makes: song audio for analysis, lyric font f.ttf, speech model tools/wm/m, venv tools/v
set -e
D=$(cd "$(dirname "$0")" && pwd); SONG=$1; mkdir -p dl seg tools/wm/m
for f in render cuts asr beat outro; do cp "$D/$f.py" .; done
[ -f lyr.py ] || cp "$D/lyr.example.py" lyr.py; [ -f shots.py ] || cp "$D/shots.example.py" shots.py
ffmpeg -v error -y -i "$SONG" -map 0:a:0 -ac 1 -ar 22050 -f f32le s.raw &
ffmpeg -v error -y -i "$SONG" -map 0:a:0 -ac 1 -ar 16000 s16.wav &
( python3 -m venv --system-site-packages tools/v; tools/v/bin/pip -q install faster-whisper fonttools brotli numpy pillow ) &
P1=$!
( cd tools; npm pack --silent --ignore-scripts @fontsource/shippori-mincho >/dev/null; tar xzf fontsource-shippori-mincho-*.tgz ) &
P2=$!
( cd tools/wm; pids=; for i in 0 1 2 3; do npm pack --silent --ignore-scripts @skillninja/shortmovie-telop-model-p$i >/dev/null & pids="$pids $!"; done
  for p in $pids; do wait $p; done
  for i in 0 1 2 3; do mkdir -p x$i; tar xzf *telop-model-p$i-*.tgz -C x$i; done
  cat x0/package/model.bin.part0 x1/package/model.bin.part1 x2/package/model.bin.part2 x3/package/model.bin.part3 > m/model.bin
  cp x0/package/{config,tokenizer,vocabulary,preprocessor_config}.json m/
  want=$(grep -oE '[0-9a-f]{64}' x0/package/model.sha256 | head -1); echo "$want  m/model.bin" | sha256sum -c -
  rm -rf x0 x1 x2 x3 *.tgz ) &
P3=$!
wait $P1; wait $P2; wait $P3; wait
tools/v/bin/python -c "
from fontTools.ttLib import TTFont
f=TTFont('tools/package/files/shippori-mincho-japanese-700-normal.woff2'); f.flavor=None; f.save('f.ttf')"
echo setup ok; ffprobe -v error -show_entries format=duration -of csv=p=0 "$SONG"
