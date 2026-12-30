/**
 * Turns the closed physics hull from Blender into src/boat/hull.json: corners in metres (x to the bow, y up from
 * the waterline, z to starboard) and three corner numbers per triangle, going round so the outside faces out.
 * Run: npm run hull
 */
import fs from 'node:fs';
import path from 'node:path';
import { readGlb } from './glb.mjs';

const root = path.resolve(import.meta.dirname, '..');
const { json, read } = readGlb(path.join(root, 'design/boats/work/physics-G.glb'));
const part = json.meshes[0].primitives[0];
const places = read(part.attributes.POSITION);
const index = read(part.indices);
const ids = new Map();
const points = [];
const id = (v) => {
  const p = [0, 1, 2].map((k) => Math.round(places[v * 3 + k] * 1000) / 1000 || 0);
  const key = p.join();
  if (!ids.has(key)) { ids.set(key, points.length); points.push(p); }
  return ids.get(key);
};
const faces = [];
for (let t = 0; t < index.length; t += 3) faces.push([id(index[t]), id(index[t + 1]), id(index[t + 2])]);

let volume = 0;
const edges = new Map();
for (const [a, b, c] of faces) {
  const [p, q, r] = [points[a], points[b], points[c]];
  volume += (p[0] * (q[1] * r[2] - q[2] * r[1]) - p[1] * (q[0] * r[2] - q[2] * r[0]) + p[2] * (q[0] * r[1] - q[1] * r[0])) / 6;
  for (const [i, j] of [[a, b], [b, c], [c, a]]) edges.set(`${i},${j}`, (edges.get(`${i},${j}`) ?? 0) + 1);
}
const open = [...edges.keys()].filter((key) => !edges.has(key.split(',').reverse().join())).length;
if (volume < 0 || open) throw new Error(`The hull is not closed: ${open} open edges, volume ${volume}`);
fs.writeFileSync(path.join(root, 'src/boat/hull.json'), `${JSON.stringify({ points: points.flat(), faces: faces.flat() })}\n`);
console.log(`${points.length} corners, ${faces.length} triangles, ${volume.toFixed(1)} cubic metres`);
