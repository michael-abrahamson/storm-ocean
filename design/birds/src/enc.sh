"/c/Program Files (x86)/Steam/steamapps/common/Blender/blender.exe" -b --factory-startup -P "$(dirname "$0")/encode.py" -- "$@" 2>&1 | grep -E "^MP4|rror"
