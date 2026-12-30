"""Packs the chosen rock, turf and plaster into public/land, 1024 dots each. Shape pictures hold the slopes and the height. Run: blender -b -P tools/land-pictures.py"""
import os, bpy, numpy as np
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))).replace('\\', '/'); T = ROOT + '/design/assets/textures/'; OUT = ROOT + '/public/land/'
def load(p):
    im = bpy.data.images.load(T + p); im.colorspace_settings.name = 'Non-Color'; w, h = im.size; a = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a); bpy.data.images.remove(im); a = a.reshape(h, w, 4)[..., :3]
    while a.shape[0] > 1024: a = (a[::2, ::2] + a[1::2, ::2] + a[::2, 1::2] + a[1::2, 1::2]) / 4
    return a
def save(a, name):
    h, w = a.shape[:2]; im = bpy.data.images.new(name, w, h, alpha=False); im.colorspace_settings.name = 'Non-Color'; im.pixels.foreach_set(np.concatenate([a, np.ones((h, w, 1), np.float32)], -1).astype(np.float32).ravel())
    im.filepath_raw = OUT + name + '.jpg'; im.file_format = 'JPEG'; im.save(quality=88); bpy.data.images.remove(im)
for name, folder in (('rock', 'dark_rock'), ('beds', 'marble_cliff_05'), ('turf', 'aerial_grass_rock'), ('plaster', 'painted_plaster_wall')):
    c = load(folder + '/Diffuse.jpg'); s = load(folder + '/nor_gl.jpg'); d = load(folder + '/Displacement.png')[..., 0]; lo, hi = np.percentile(d, (1, 99)); s[..., 2] = np.clip((d - lo) / (hi - lo), 0, 1)
    print(name, c.shape, 'mean', c.mean((0, 1)).round(3)); save(c, name + '-colour'); save(s, name + '-shape')
