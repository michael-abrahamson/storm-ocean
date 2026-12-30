// Packs the light values of the approved pictures for hdr-scene.html: node hdr_light.mjs <folder with look1-N.bin>
import fs from 'node:fs';
const W = 1290, H = 540, dir = process.argv[2];
for (const n of [1, 6]) {
  const b = fs.readFileSync(`${dir}/look1-${n}.bin`), f = new Float32Array(b.buffer, b.byteOffset, b.length / 4);
  const o = new Float16Array(W * H); // brightest colour of each point is all the HDR step needs
  for (let i = 0; i < o.length; i++) o[i] = Math.max(f[4 * i], f[4 * i + 1], f[4 * i + 2]);
  fs.writeFileSync(`${import.meta.dirname}/hdr-light-${n}.bin`, Buffer.from(o.buffer));
  const s = Array.from(o).sort((a, b) => a - b), q = (p) => s[Math.floor(p * (s.length - 1))].toPrecision(3);
  console.log(n, 'middle', q(.5), '95%', q(.95), '99%', q(.99), '99.5%', q(.995), '99.9%', q(.999), 'top', q(1));
}
