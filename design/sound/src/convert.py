# Blender python: recordings -> work/rec/<id>.wav, 48 kHz float, at most 2 channels. Sources are only read.
import aud, os, sys, glob, struct, numpy as np
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); src = os.path.join(root, '..', 'assets', 'sounds')
part, parts = map(int, sys.argv[sys.argv.index('--') + 1:])
for f in sorted(glob.glob(os.path.join(src, '*')))[part::parts]:
    i = os.path.basename(f).split('__')[0]
    try:
        s = aud.Sound.file(f); r, c = s.specs
        if r != 48000: s = s.resample(48000, 3) if hasattr(s, 'resample') else s
        d = s.data(); r2 = s.specs[0]; d = np.asarray(d, np.float32); d = d.reshape(len(d), -1)[:, :2]
        if d.shape[1] == 1: d = np.repeat(d, 2, 1)
        b = d.tobytes(); h = b'RIFF' + struct.pack('<I', 36 + len(b)) + b'WAVEfmt ' + struct.pack('<IHHIIHH', 16, 3, 2, int(r2), int(r2) * 8, 8, 32) + b'data' + struct.pack('<I', len(b))
        open(os.path.join(root, 'work', 'rec', i + '.wav'), 'wb').write(h + b); print('CONV', i, r, c, '->', r2, round(len(d) / r2, 1), 's peak', round(float(abs(d).max()), 3))
    except Exception as e: print('CONVERR', i, repr(e)[:200])
