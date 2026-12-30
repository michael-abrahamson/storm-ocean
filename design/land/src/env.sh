export PATH="/c/Program Files (x86)/Steam/steamapps/common/Blender/5.3/python/bin:/c/Program Files (x86)/Steam/steamapps/common/Blender:$PATH"
SP=C:/Users/Michael/AppData/Local/Temp/claude/s/366122297875/scratchpad
export S=$SP/land LOCK=$SP/gpu.lock PYTHONDONTWRITEBYTECODE=1
ROOT=C:/Users/Michael/Documents/storm-ocean; LAND=$ROOT/design/land; SRC=$LAND/src
SHEET=$ROOT/design/looks/src/sheet.py
# lock: wait for the shared GPU, run one command, always release
lock(){ until mkdir "$LOCK" 2>/dev/null; do sleep 1; done; trap 'rmdir "$LOCK" 2>/dev/null' EXIT INT TERM; "$@"; r=$?; rmdir "$LOCK"; trap - EXIT INT TERM; return $r; }
# LAND_CPU=1 renders on the processor. auto: graphics card (with the lock) unless something else, like a game, fills its memory
[ -z "$LAND_CPU" ] && { [ "$(nvidia-smi --query-gpu=memory.used --format=csv,noheader,nounits)" -lt 2600 ] && LAND_CPU=0 || LAND_CPU=1; }; export LAND_CPU
