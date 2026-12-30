"""opens a finished clip, prints its facts and saves a few frames from it"""
import bpy,sys
p,o=sys.argv[sys.argv.index('--')+1:][:2]; c=bpy.data.movieclips.load(p); print('CLIP',tuple(c.size),c.frame_duration,'frames',c.fps,'fps')
