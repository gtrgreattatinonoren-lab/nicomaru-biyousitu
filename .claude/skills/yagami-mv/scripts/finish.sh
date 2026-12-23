#!/bin/bash
# usage: finish.sh SONG OUTPUT_NAME   -> OUTPUT_NAME.mp4 (high quality), OUTPUT_NAME_light.mp4 (phone / social)
# Takes several minutes for a full song: run it in the background and wait for "finish ok" in the output.
set -e
SONG=$1; O=$2
ffmpeg -nostdin -v error -y -framerate 24 -pattern_type glob -i 'of/*.png' -vf "fade=t=in:st=0:d=0.7:color=white,format=yuv420p" -c:v libx264 -preset veryfast -crf 12 seg/900.mkv
ls seg/*.mkv | sed "s/.*/file '&'/" > l.txt
ffmpeg -nostdin -v error -y -f concat -safe 0 -i l.txt -i "$SONG" -filter_complex "[0:v]split[a][b];[b]hqdn3d=2:1.5:3:3[c]" \
 -map "[a]" -map 1:a:0 -c:v libx264 -preset faster -crf 20 -maxrate 14M -bufsize 28M -pix_fmt yuv420p -r 24 -c:a aac -b:a 320k -movflags +faststart "$O.tmp.mp4" \
 -map "[c]" -map 1:a:0 -c:v libx264 -preset veryfast -crf 23 -maxrate 6M -bufsize 12M -pix_fmt yuv420p -r 24 -c:a aac -b:a 320k -movflags +faststart "${O}_light.tmp.mp4"
mv "$O.tmp.mp4" "$O.mp4"; mv "${O}_light.tmp.mp4" "${O}_light.mp4"
for f in "$O.mp4" "${O}_light.mp4"; do ls -la "$f"; ffprobe -v error -show_entries stream=codec_name,width,height,nb_frames,duration -of csv=p=0 "$f"; done
echo finish ok
