/** Reads the plain 8-bit PNG pictures that our own Blender scripts write. */
import fs from 'node:fs';
import zlib from 'node:zlib';

export function readPng(file) {
  const b = fs.readFileSync(file);
  const wide = b.readUInt32BE(16), tall = b.readUInt32BE(20);
  const size = { 2: 3, 6: 4 }[b[25]];
  if (b[24] !== 8 || !size || b[28]) throw new Error(`${file} is not a plain 8-bit colour PNG.`);
  const parts = [];
  for (let at = 8; at < b.length;) {
    const length = b.readUInt32BE(at);
    if (b.toString('latin1', at + 4, at + 8) === 'IDAT') parts.push(b.subarray(at + 8, at + 8 + length));
    at += length + 12;
  }
  const raw = zlib.inflateSync(Buffer.concat(parts));
  const line = wide * size;
  const out = new Uint8Array(line * tall);
  for (let y = 0; y < tall; y++) {
    const kind = raw[y * (line + 1)];
    for (let x = 0; x < line; x++) {
      const n = y * line + x;
      const left = x >= size ? out[n - size] : 0;
      const up = y ? out[n - line] : 0;
      const corner = x >= size && y ? out[n - line - size] : 0;
      let guess = 0;
      if (kind === 1) guess = left;
      else if (kind === 2) guess = up;
      else if (kind === 3) guess = (left + up) >> 1;
      else if (kind === 4) {
        const p = left + up - corner;
        const a = Math.abs(p - left), c = Math.abs(p - up), d = Math.abs(p - corner);
        guess = a <= c && a <= d ? left : c <= d ? up : corner;
      }
      out[n] = raw[y * (line + 1) + 1 + x] + guess;
    }
  }
  return { wide, tall, at: (x, y) => out.subarray((y * wide + x) * size, (y * wide + x) * size + 3) };
}
