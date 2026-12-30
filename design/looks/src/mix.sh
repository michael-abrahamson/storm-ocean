# mix.sh outfolder [ids...] : 5 workers
. ./env.sh; O=$1; shift; I="$*"; [ -z "$I" ] && I=$(python -c "import scenes;print(*scenes.IDS)")
python comp.py ids=default set=full out=$LOOKTMP/full/o
for k in 0 1 2 3 4; do L=$(echo $I | tr ' ' '\n' | awk "NR%5==$k" | paste -sd,); [ -n "$L" ] && python comp.py ids=$L set=full out=$LOOKTMP/$O & done; wait
