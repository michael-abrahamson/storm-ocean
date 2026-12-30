# one scene: scn.sh name first last step spp
"/c/Program Files (x86)/Steam/steamapps/common/Blender/blender.exe" -b --factory-startup -P "$(dirname "$0")/scenes.py" -- "$@" 2>&1 | grep -E "^LEDG|^SPOTS|^DONE|^CLIFF|^PATH|Error|rror:|line " | grep -v HIP
