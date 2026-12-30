# Blender python: work/*.wav -> clips/*.mp3 at 192 kbit/s
import aud, os, sys
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); names = sys.argv[sys.argv.index('--') + 1:]
for n in names:
    s = aud.Sound.file(os.path.join(root, 'work', n + '.wav')); out = os.path.join(root, 'clips', n + '.mp3')
    s.write(out, 48000, aud.CHANNELS_STEREO, aud.FORMAT_FLOAT32, aud.CONTAINER_MP3, aud.CODEC_MP3, 192000, 4096); print('ENC', n, os.path.getsize(out))
