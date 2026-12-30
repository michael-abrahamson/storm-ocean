# go.sh set scale spp jobs ids : render lights then mix, for quick checks
. ./env.sh; mkdir -p $LOOKTMP/$1
[ -n "$4" ] && blender -b --python render.py -- jobs=$4 scale=$2 spp=$3 set=$1 2>&1 | grep -E "GEO|LAYER|Error|File|line "
[ -n "$5" ] && python comp.py ids=$5 set=$1 out=$LOOKTMP/$1/o q=${6:-1}
