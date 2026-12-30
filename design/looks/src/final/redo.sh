. ./env.sh; python prep.py eh=256 ids=coming
blender -b --python render.py -- jobs=m1/boat:look3,m2/boat:look3,m3/boat:look3,m4/boat:look3,m5/boat:look3,m6/boat:look3,m2/sky:coming scale=1 spp=160 set=full > $LOOKTMP/r2.log 2>&1
grep -E "Error|GEO" $LOOKTMP/r2.log | cut -c1-120; for l in look3 look2 look1; do bash six.sh $l full; done
