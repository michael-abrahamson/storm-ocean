"""
Makes src/boat/deck.json from the lines of our own trawler: how wide the hull is at every length and height,
how high the deck and the things that stand on it are, and where the openings are that let water out.
Run: blender -b -P tools/boat-deck.py (Blender brings the number library this needs)
"""
import json, struct, pathlib
import numpy as np

ROOT = pathlib.Path(__file__).resolve().parent.parent
exec((ROOT / 'design/boats/src/lines_G.py').read_text(encoding='utf8'))

# Half width of the hull, in millimetres. Above the rail the outline of the rail goes straight up.
X = np.linspace(-12.4, 12.4, 125); Y = np.linspace(-3.2, 5.6, 45)
T = np.linspace(0, 1, 1200)
half = np.zeros((len(Y), len(X)))
for j, y in enumerate(Y):
    line = np.array([hull(t, min(y, float(sheer(XA + t * (XF - XA))))) if y > zb(t) else (np.nan,) * 3 for t in T])
    keep = ~np.isnan(line[:, 0])
    if keep.sum() < 2: continue
    p = line[keep]; o = np.argsort(p[:, 0])
    half[j] = np.interp(X, p[o, 0], p[o, 1], left=0, right=0)
rail = [float(sheer(x)) for x in X]

# Deck cells of a quarter of a metre.
CELL = .25; NX, NZ = 98, 32; X0, Z0 = -12.25, -4.
cx = X0 + (np.arange(NX) + .5) * CELL; cz = Z0 + (np.arange(NZ) + .5) * CELL
wide = lambda x, y: float(np.interp(x, X, half[int(np.clip(round((y + 3.2) / .2), 0, len(Y) - 1))]))
WX = 6.6
base = np.full((NX, NZ), np.nan)
for i, x in enumerate(cx):
    s = float(sheer(x)); w = wide(x, s)
    for k, z in enumerate(cz):
        if abs(z) >= w: continue
        u = abs(z) / max(w, .1)
        if x < PX1: base[i, k] = PZ + .05 * (1 - u * u)
        elif x < WX: base[i, k] = s - BUL + .07 * (1 - u * u)
        else: base[i, k] = s + .02 + .26 * (1 - u ** 2.4) * min(1, w / 1.2)
base[np.ix_((cx > -6.9) & (cx < -1.95), abs(cz) < 2.1)] = 9.

# Things on the working deck: hatch, winch, boxes. Four looks straight down per cell. Water runs round or over them.
b = (ROOT / 'public/models/boat0.glb').read_bytes(); n = struct.unpack_from('<I', b, 12)[0]; g = json.loads(b[20:20 + n]); data = b[28 + n:]
def read(i):
    a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]; t = {5121: 'u1', 5123: '<u2', 5125: '<u4', 5126: '<f4'}[a['componentType']]
    c = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4}[a['type']]; start = v.get('byteOffset', 0) + a.get('byteOffset', 0)
    step = v.get('byteStride') or np.dtype(t).itemsize * c
    return np.ndarray((a['count'], c), t, data, start, (step, np.dtype(t).itemsize))
prim = g['meshes'][0]['primitives'][0]; P = read(prim['attributes']['POSITION']); I = read(prim['indices']).reshape(-1, 3); part = read(prim['attributes']['_PART'])[:, 0]
FINE = CELL / 2; top = np.full((NX * 2, NZ * 2), -9.)
for a, q, c in P[I[(part[I[:, 0]] <= 3)]]:
    lo, hi = np.minimum(np.minimum(a, q), c), np.maximum(np.maximum(a, q), c)
    if hi[1] < 1.4 or lo[1] > 3.3 or hi[0] < PX1 or lo[0] > WX: continue
    d = (q[0] - a[0]) * (c[2] - a[2]) - (q[2] - a[2]) * (c[0] - a[0])
    if abs(d) < 1e-9: continue
    for i in range(max(0, int((lo[0] - X0) / FINE - .5)), min(NX * 2, int((hi[0] - X0) / FINE + .5) + 1)):
        for k in range(max(0, int((lo[2] - Z0) / FINE - .5)), min(NZ * 2, int((hi[2] - Z0) / FINE + .5) + 1)):
            x, z = X0 + (i + .5) * FINE, Z0 + (k + .5) * FINE
            u = ((x - a[0]) * (c[2] - a[2]) - (z - a[2]) * (c[0] - a[0])) / d; v = ((q[0] - a[0]) * (z - a[2]) - (q[2] - a[2]) * (x - a[0])) / d
            if u >= 0 and v >= 0 and u + v <= 1:
                y = a[1] + u * (q[1] - a[1]) + v * (c[1] - a[1])
                if y < sheer(x) + .15: top[i, k] = max(top[i, k], y)
for i, x in enumerate(cx):
    if not PX1 < x < WX: continue
    for k in range(NZ):
        if np.isnan(base[i, k]) or abs(cz[k]) > wide(x, float(sheer(x))) - .3: continue
        over = np.sort((top[i * 2:i * 2 + 2, k * 2:k * 2 + 2] - base[i, k]).ravel())
        if over[1] > .12: base[i, k] += float(over[1])

ports = [(-.7, .3), (1.1, 2.1), (2.9, 3.9), (4.7, 5.6)]
out = dict(
    half=dict(x0=-12.4, dx=.2, nx=len(X), y0=-3.2, dy=.2, ny=len(Y), mm=[int(round(v * 1000)) for v in half.ravel()]),
    rail=[round(v, 3) for v in rail],
    deck=dict(x0=X0, z0=Z0, cell=CELL, nx=NX, nz=NZ, wellFrom=PX1, wellTo=WX, cm=[None if np.isnan(v) else int(round(v * 100)) for v in base.ravel()]),
    ports=dict(spans=ports, low=.06, high=.34), scuppers=[-2.45, -5.35, -8.05, -10.75])
(ROOT / 'src/boat/deck.json').write_text(json.dumps(out, separators=(',', ':')) + '\n')
print('widest', half.max(), 'deck cells', int((~np.isnan(base)).sum()), 'size kB', (ROOT / 'src/boat/deck.json').stat().st_size // 1000)
for k in range(NZ): print(''.join(' ' if np.isnan(v) else '#' if v > 8 else 'a' if x < PX1 else 'w' if x > WX else '.' if v < sheer(x) - BUL + .1 else 'o' for x, v in zip(cx, base[:, k])))
