"""
Makes the whole coast from the approved cliff B: beds, joints, gullies and caves along 2.4 km, with the low headland.
Writes public/land/coast.bin (shapes, three detail levels a piece), coast-normal.jpg, coast-marks.jpg and src/scene/coast.json.
Run: blender -b -P tools/coast.py            (about two minutes)
"""
import json, os, sys, time
import bpy, numpy as np
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))).replace('\\', '/')
sys.path.insert(0, ROOT + '/design/land/src'); sys.dont_write_bytecode = True
import cliffshape as C
OUT = ROOT + '/public/land'; os.makedirs(OUT, exist_ok=True)
PIECE, WIDE, FACE_ROWS, TOP_ROWS = 96., 640, 448, 64      # one piece: 96 m of coast, picture 640 x 512 dots
ROWS = FACE_ROWS + TOP_ROWS
ZLO, STRIP, TRIS = -9., 14., (20000, 5200, 1300)
RES = PIECE / WIDE
G = 30.6                                                  # ground at the lighthouse
TOWER = np.array([-380., 195.])
ss = C.ss

# --- the smooth line of the coast -------------------------------------------------------------------------------------
line = C.COAST; seg = np.r_[0, np.cumsum(np.hypot(*np.diff(line, axis=0).T))]
t = np.arange(0, seg[-1], .5); q = np.stack([np.interp(t, seg, line[:, i]) for i in (0, 1)], 1)
def smooth(v, sigma, step):
    n = int(3 * sigma / step); k = np.exp(-np.arange(-n, n + 1) ** 2 * step * step / (2 * sigma * sigma)); k /= k.sum()
    return np.convolve(np.pad(v, n, mode='reflect', reflect_type='odd'), k, 'valid')
q = np.stack([smooth(q[:, i], 13., .5) for i in (0, 1)], 1)
arc = np.r_[0, np.cumsum(np.hypot(*np.diff(q, axis=0).T))]; LENGTH = arc[-1]; COUNT = int(LENGTH // PIECE)
d = np.gradient(q, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True); normal = np.stack([d[:, 1], -d[:, 0]], 1)
at70 = float(np.interp(-70, q[:, 0], arc))                # cliff B keeps its place: its middle is at x = -70

def ground(x, y):
    """height of the open land; src/scene/terrain.ts has the same formula"""
    on = ss(-470, -440, x) * (1 - ss(-320, -290, x)); h = 70 + 5 * ss(0, 200, y - 420)
    h = h + (G - 1.5 + (h - G + 1.5) * ss(262, 372, y) - h) * on
    h = h + .9 * np.sin(x * .031 + y * .047 + 1) + .6 * np.sin(x * -.083 + y * .061 + 4) + .3 * np.sin(x * .19 + y * .14)
    r = np.hypot(x - TOWER[0], y - TOWER[1]); k = 1 - ss(13, 24, r); return h + (G - h) * k
def fold(s):
    """place in the pattern of beds. It runs from -290 to 230 and back again, like a fold in the rock"""
    u = (s - at70 - 70 + 290) % 1040; return np.where(u < 520, u, 1040 - u) - 290

def piece(n):
    """points and marks of one piece with a border, on the grid of the picture"""
    pad = 24; s = (np.arange(-pad, WIDE + pad + 1)) * RES + n * PIECE
    base = np.stack([np.interp(s, arc, q[:, i]) for i in (0, 1)], 1); N = np.stack([np.interp(s, arc, normal[:, i]) for i in (0, 1)], 1)
    X = fold(s); H = ground(base[:, 0], base[:, 1]) + (C.top(X) - 70) * .8
    f = np.linspace(0, 1, FACE_ROWS)[:, None]; z = ZLO + f * (H - ZLO); xx = np.broadcast_to(X, z.shape).copy()
    low = np.clip((H - 30) / 40, 0, 1); gul = .35 + .65 * low
    D, tint, _ = C.face(xx, z, H, gul, near=True)
    k = .6 / RES; D = np.minimum(D, C.blur(D, .8, .8) + .04)
    B = C.blur(D, 1.6 / RES, 1.6 / RES); hollow = np.clip((B - D) / 1.2, -1, 1)
    _, th, sl = C.turf(X); sl = sl * (.3 + .7 * low); zt = H - th - sl; turf = z > zt; up = np.maximum(z - zt, 0)
    R = np.minimum(1.7, th * .85); rr = np.clip((z - (H - R)) / R, 0, 1); Ds = C.blur(D, k * 2, k * 2)
    over = .4 + .22 * C.noise(X / 22, .9, 56) + .17 * C.noise(X / 5, .4, 57, 1.3)
    lump = .16 * C.noise(xx / 7, z / 7, 53, 1.2) + .1 * C.noise(xx / 1.9, z / 1.9, 60, 1.1)
    D = np.where(turf, Ds + np.maximum(over, .1) * np.sqrt(np.clip(up / .6, 0, 1)) - 1.15 * R * (1 - np.sqrt(1 - rr ** 2)) + lump, D)
    P = np.concatenate([base[None] + N[None] * D[..., None], z[..., None]], -1)
    edge = P[-1]; back = np.stack([smooth(edge[:, i], 3., RES) for i in (0, 1)], 1)
    u = (np.linspace(0, 1, TOP_ROWS + 1)[1:] ** 1.6 * STRIP)[:, None]
    T = edge[None, :, :2] - N[None] * u[..., None] + (back - edge[:, :2])[None] * (1 - np.exp(-u / .9))[..., None]
    k = ss(0, 9, u); top = H + (ground(T[..., 0], T[..., 1]) - H) * k + k * (.17 * C.noise(xx[:1] / 6.3, u / 6.3, 59, 1.3)) - .35 * ss(11, STRIP, u)
    P = np.concatenate([P, np.concatenate([T, top[..., None]], -1)]).astype(np.float64)
    zero = np.zeros((TOP_ROWS, len(s)))
    marks = [np.concatenate([a, b]) for a, b in ((np.where(turf, 0, tint), zero), (np.where(turf, 0, hollow), zero), (np.clip(up / .25, 0, 1), zero + 1))]
    foot = P[np.argmin(np.abs(z[:, 0] + .5)):np.argmin(np.abs(z[:, 0] - 2.5)) + 1, :, :2]
    out = ((foot - base[None]) * N[None]).sum(-1).max(0); feet = base + N * out[:, None]
    dx = np.gradient(P, axis=1); dy = np.gradient(P, axis=0); m = np.cross(dx, dy); m /= np.maximum(np.linalg.norm(m, axis=-1, keepdims=True), 1e-9)
    cut = slice(pad, pad + WIDE + 1)
    return P[:, cut], m[:, cut], [a[:, cut] for a in marks], feet[cut], edge[cut, :2]

def reduce(P, tris, inward):
    """a lighter shape with a hem along its sides, so pieces of different detail show no gap"""
    r, c = P.shape[:2]; me = bpy.data.meshes.new('p'); F = C.quads(r, c)
    me.from_pydata(P.reshape(-1, 3).tolist(), [], F.tolist()); uv = me.uv_layers.new(name='uv')
    v, u = np.meshgrid(np.linspace(0, 1, r), np.linspace(0, 1, c), indexing='ij'); lay = np.stack([u.ravel(), v.ravel()], 1)
    loops = np.empty(len(me.loops), int); me.loops.foreach_get('vertex_index', loops); uv.data.foreach_set('uv', lay[loops].ravel())
    o = bpy.data.objects.new('p', me); bpy.context.scene.collection.objects.link(o); m = o.modifiers.new('d', 'DECIMATE'); m.ratio = tris / (2 * len(F)); m.use_collapse_triangulate = True
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); lo = e.to_mesh(); lo.calc_loop_triangles()
    V = np.empty(len(lo.vertices) * 3); lo.vertices.foreach_get('co', V); V = V.reshape(-1, 3); T = np.empty(len(lo.loop_triangles) * 3, int); lo.loop_triangles.foreach_get('vertices', T)
    L = np.empty(len(lo.loop_triangles) * 3, int); lo.loop_triangles.foreach_get('loops', L); W = np.empty(len(lo.loops) * 2); lo.uv_layers[0].data.foreach_get('uv', W); W = W.reshape(-1, 2)
    U = np.zeros((len(V), 2)); U[T] = W[L]; T = T.reshape(-1, 3)
    e.to_mesh_clear(); bpy.data.objects.remove(o); bpy.data.meshes.remove(me)
    for side in (0, 1):
        i = np.where(np.abs(U[:, 0] - side) < 1e-4)[0]; i = i[np.argsort(U[i, 1])]; hem = V[i].copy(); hem[:, :2] += inward[-side] * 1.6; hem[:, 2] -= .5; j = np.arange(len(i)) + len(V)
        V = np.concatenate([V, hem]); U = np.concatenate([U, U[i]]); a, b, x, y = i[:-1], i[1:], j[:-1], j[1:]
        f = np.concatenate([np.stack([a, b, x], 1), np.stack([b, y, x], 1)]); T = np.concatenate([T, f if side else f[:, ::-1]])
    return V, np.clip(U, 0, 1), T

def save(path, a, quality):
    """a: rows from the bottom up, values 0..1"""
    h, w = a.shape[:2]; im = bpy.data.images.new('i', w, h, alpha=False); im.colorspace_settings.name = 'Non-Color'
    im.pixels.foreach_set(np.concatenate([a, np.ones((h, w, 1))], -1).astype(np.float32).ravel()); im.filepath_raw = path; im.file_format = 'JPEG'; im.save(quality=quality); bpy.data.images.remove(im)

start = time.time(); info = []; blob = []; size = 0; normals = []; marked = []; feet = []; edges = []
def put(a):
    global size
    b = a.tobytes(); b += b'\0' * (-len(b) % 4); at = size; blob.append(b); size += len(b); return at
only = int(os.environ.get('PIECES', COUNT))
for n in range(min(COUNT, only)):
    P, m, marks, foot, edge = piece(n)
    P = np.stack([P[..., 0], P[..., 1], P[..., 2]], -1); inward = -np.stack([np.interp([n * PIECE, (n + 1) * PIECE], arc, normal[:, i]) for i in (0, 1)], 1)
    lo, hi = P.reshape(-1, 3).min(0) - 3, P.reshape(-1, 3).max(0) + 3; levels = []
    for want in TRIS:
        V, U, T = reduce(P[::2, ::2], want, inward); w = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1)
        k = np.clip(np.round((V - lo) / (hi - lo) * 65535), 0, 65535).astype(np.uint16); k[:, 2], k[:, 1] = 65535 - k[:, 1].copy(), k[:, 2].copy()
        k = np.concatenate([k, np.zeros((len(k), 1), np.uint16)], 1)
        levels.append(dict(points=len(V), corners=T.size, at=put(k), uv=put(np.round(U * 65535).astype(np.uint16)), index=put(T.astype(np.uint16))))
    info.append(dict(min=[lo[0], lo[2], -hi[1]], max=[hi[0], hi[2], -lo[1]], levels=levels))
    world = np.stack([m[..., 0], m[..., 2], -m[..., 1]], -1)
    normals.append(world[:, :WIDE] * .5 + .5); marked.append(np.stack([np.clip(marks[0][:, :WIDE] * .25 + .5, 0, 1), marks[1][:, :WIDE] * .5 + .5, marks[2][:, :WIDE]], -1))
    step = int(3 / RES); feet += foot[:-1:step].tolist(); edges += edge[:-1:step].tolist(); print('PIECE', n, 'of', COUNT, [l['corners'] // 3 for l in levels], round(time.time() - start), 's', flush=True)
# In the file the first piece is at the top, and each piece stands with its foot down.
save(OUT + '/coast-normal.jpg', np.concatenate(normals[::-1]), 90); save(OUT + '/coast-marks.jpg', np.concatenate(marked[::-1]), 88)
open(OUT + '/coast.bin', 'wb').write(b''.join(blob))
r = lambda v, k=2: [[round(float(x), k) for x in p] for p in v]
for p in info: p['min'] = [round(float(x), 3) for x in p['min']]; p['max'] = [round(float(x), 3) for x in p['max']]
json.dump(dict(pieceLength=PIECE, wide=WIDE, tall=ROWS, foot=r(feet, 1), edge=r(edges, 1), pieces=info), open(ROOT + '/src/scene/coast.json', 'w'), separators=(',', ':'))
print('DONE', COUNT, 'pieces', round(LENGTH), 'm', round(size / 1e6, 1), 'MB', round(time.time() - start), 's')
