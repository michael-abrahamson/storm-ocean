# every final picture, one lock per picture. final.sh name...   (cliffs lights lens rocks)
. C:/Users/Michael/Documents/storm-ocean/design/land/src/env.sh
r(){ unset LAND_CPU; bash $SRC/run.sh -l "$@" 2>&1 | grep -E "TRIS|LOD|MOHER|Error|line [0-9]|File|WROTE" | grep -v HIP | cut -c1-150; }
mkdir -p $S/f
for w in "$@"; do case $w in
 cliff?) for v in day night close; do r cliffs.py opt=${w#cliff} view=$v scale=1 spp=72 res=.17 fine=.035 out=$S/f/cliff; done;;
 lights) for o in A B C D; do for v in day night close; do r tower_r.py opt=$o view=$v scale=1 spp=192 out=$S/f/lighthouse; done; done;;
 lens) r lens_r.py scale=1 spp=256 out=$S/f/lens-A; r lens_r.py lit=1 scale=1 spp=256 out=$S/f/lens-A;;
 rocks) for k in A B C; do r rocks.py ids=$k scale=1 spp=96 out=$S/f/rocks; done;;
esac; done; echo FINISHED "$@"
