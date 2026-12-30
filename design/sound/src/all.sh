#!/bin/sh
# render, encode and check the clips named: sh all.sh sea break ... mix-mood-true
cd "$(dirname "$0")"; G=""; C=""; N=""
for n in "$@"; do case $n in mix-*) G="$G $(echo $n | tr - .)"; N="$N $n";; *-[ab]) G="$G real.$(echo $n | tr - .)"; N="$N $n";; *) G="$G group.$n"; N="$N $n-c";; esac; done
for n in $N; do C="$C check.$n"; done
TABS=${TABS:-4} timeout 115 node run.mjs $G && "C:/Program Files (x86)/Steam/steamapps/common/Blender/blender.exe" -b --python encode.py -- $N 2>&1 | grep -E "ENC|rror|Trace|ssert" && TABS=4 timeout 60 node run.mjs $C
