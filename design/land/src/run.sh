# run.sh script.py key=value ...   one Blender of ours at a time (memory); the GPU lock is taken inside common.out, only while a picture renders
. C:/Users/Michael/Documents/storm-ocean/design/land/src/env.sh
[ "$1" = -l ] && shift
s=$1; shift
until mkdir $S/one.lock 2>/dev/null; do sleep 2; done; trap 'rmdir $S/one.lock 2>/dev/null' EXIT
for p in $OLDPIDS; do while tasklist //FI "PID eq $p" 2>/dev/null | grep -q blender; do sleep 3; done; done
unset LAND_CPU; . $SRC/env.sh
blender -b --python-expr "import sys;sys.path.insert(0,'$SRC')" --python $SRC/$s -- "$@" 2>&1 | grep --line-buffered -vE "^(Blender|Fra:|Read|Saved| Time|$)|glTF|io_import"
