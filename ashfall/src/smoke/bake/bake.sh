#!/bin/bash
# Rebuilds every smoke sheet (about 20 minutes, 2 threads). usage: bake.sh workdir     needs gcc, python3 with numpy + Pillow
set -e; B=$(cd "$(dirname "$0")"; pwd); W=${1:?workdir}; mkdir -p $W/{plume,blast,puff,flame}; cd $W; export OMP_NUM_THREADS=2
gcc -O3 -march=native -ffast-math -fopenmp $B/fluid.c -o fluid -lm; gcc -O3 -march=native -ffast-math -fopenmp $B/render.c -o render -lm
N="nice -n 15"
ALPHA=.32 BUOY=5 RC=.11 PULSE=.06 GAP=.08 $N ./fluid plume 128 384 128 400 130 21 plume 3; $N ./render plume 0 16 5 256 768 0 70 plume.f32; python3 $B/pack.py plume plume.f32 256 768 16 1 .08 72
R0=.165 V0=1.3 COOL=1.5 GAP=.05 $N ./fluid blast 128 128 128 0 0 36 blast 3; OPENY=1 $N ./render blast 0 36 0 256 256 0 85 blast.f32; python3 $B/pack.py blast blast.f32 256 256 6 6 .05 70
R0=.24 V0=1.6 BUOY=1 F0=12 GAP=.045 $N ./fluid puff 128 128 128 14 0 16 puff 11; OPENY=1 $N ./render puff 0 16 0 256 256 0 42 puff.f32; python3 $B/pack.py puff puff.f32 256 256 4 4 .045 72
GAP=.03 $N ./fluid flame 96 192 96 420 0 38 flame 3; OPENY=1 $N ./render flame 0 38 0 128 256 0 8 flame.f32; python3 $B/packflame.py flame.f32 128 256 8 4 70 6
