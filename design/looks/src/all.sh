# all.sh : render every light, then mix every picture (4 at a time)
. ./env.sh
blender -b --python render.py -- jobs=all scale=1 spp=192 set=full 2>&1 | grep -E "GEO|LAYER|Error|File|line "
bash mix.sh ${1:-full/o}
