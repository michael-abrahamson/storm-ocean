# six.sh look set : mix one look and make a check sheet
. ./env.sh; for m in 1 2 3 4 5 6; do python comp.py ids=$1-$m set=$2 out=$LOOKTMP/o-$2 & done; wait; cd $LOOKTMP/o-$2; W=${3:-1290}; H=$((W*540/1290))
blender -b --python $SRC/../sheet.py -- ../$1-$2.jpg 2 $W $H $1-[1-6].jpg | grep -i error
