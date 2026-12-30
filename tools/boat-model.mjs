/**
 * Makes public/models/boat0-2.glb and public/boat/shadows.bin from our own trawler in design/boats.
 * Every corner keeps its place on the paint sheet and four small numbers: material, how wet it gets, how far it swings, which moving part it is.
 * shadows.bin says for each deck lamp which directions the boat itself blocks, so no lamp shines through the hull.
 * Run: npm run boat
 */
import fs from 'node:fs';
import path from 'node:path';
import { Vector3 } from 'three';
import { buildTree } from '../src/core/bvh.ts';
import { readGlb, worldMatrices, writeGlb } from './glb.mjs';

const root = path.resolve(import.meta.dirname, '..');
const materialOf = JSON.parse(fs.readFileSync(path.join(root, 'design/boats/work/web/parts.json'), 'utf8'));
const { lamps, movers } = JSON.parse(fs.readFileSync(path.join(root, 'src/scene/boat-parts.json'), 'utf8'));

/** The numbers the paint code in src/scene/boat-paint.ts knows. */
const KIND = { paint: 0, hull: 1, deck: 2, steel: 3, rubber: 4, rope: 5, plain: 6 };
const kindOf = (material) => {
  if (material === 'hull') return KIND.hull;
  if (material === 'deck') return KIND.deck;
  if (/steel|anchor|bronze|flange paint/.test(material)) return KIND.steel;
  if (/rubber/.test(material)) return KIND.rubber;
  if (/rope|net|wire/.test(material)) return KIND.rope;
  return /paint|gear|trim|winch/.test(material) ? KIND.paint : KIND.plain;
};
const INSIDE = /^(wheelhouse_inside|wheelhouse\.001|screens)/;
const GLOW = { 'lamp glass': 0, 'port light': 1, 'starboard light': 2, 'white light': 3, 'red led': 4, 'green led': 5, 'amber led': 6, 'cabin light': 7, 'screen radar': 8, 'screen plotter': 9, 'screen sounder': 10, 'screen radio': 11 };

/** Two screens lay partly on top of the next one and flickered. They are cut off here, metres across the boat. */
const SCREEN_ENDS = { 'screen plotter': 0.624, 'screen radio': -0.83 };

/** Triangles of one part, split into pieces that touch each other. Gives a piece number per corner. */
function pieces(position, index) {
  const ids = new Map();
  const key = (v) => `${Math.round(position[v * 3] * 1000)},${Math.round(position[v * 3 + 1] * 1000)},${Math.round(position[v * 3 + 2] * 1000)}`;
  const node = Uint32Array.from({ length: position.length / 3 }, (_, v) => { const k = key(v); if (!ids.has(k)) ids.set(k, ids.size); return ids.get(k); });
  const parent = Uint32Array.from({ length: ids.size }, (_, i) => i);
  const find = (i) => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
  for (let t = 0; t < index.length; t += 3) for (const k of [1, 2]) parent[find(node[index[t]])] = find(node[index[t + k]]);
  return Array.from(node, find);
}

/** How far each corner swings in the wind, 0 to 1. Wires move most in the middle, aerials at the top, loose net at the bottom. */
function swing(name, position, index) {
  const count = position.length / 3;
  const base = name.split('.')[0];
  if (!/^(rigging|warps|aerials|net end)$/.test(base)) return new Float32Array(count);
  const piece = pieces(position, index);
  const box = new Map();
  for (let v = 0; v < count; v++) {
    const b = box.get(piece[v]) ?? [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
    for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], position[v * 3 + k]); b[k + 3] = Math.max(b[k + 3], position[v * 3 + k]); }
    box.set(piece[v], b);
  }
  return Float32Array.from({ length: count }, (_, v) => {
    const b = box.get(piece[v]);
    const size = [0, 1, 2].map((k) => b[k + 3] - b[k]);
    const at = (k) => (size[k] > 0.02 ? (position[v * 3 + k] - b[k]) / size[k] : 0);
    if (base === 'aerials') return size[1] > 0.8 ? at(1) ** 2 : 0;
    if (base === 'net end') return size[1] > 0.1 ? 1 - at(1) : 0;
    const long = size.indexOf(Math.max(...size));
    const length = Math.hypot(...size);
    return Math.min(1, length / 9) * 4 * at(long) * (1 - at(long));
  });
}

class Part {
  positions = []; normals = []; uvs = []; parts = []; indices = []; seen = new Map();
  add(p, n, uv, part) {
    const u = [0, 1].map((k) => Math.round(Math.min(1, Math.max(0, uv[k])) * 65535));
    const key = `${Math.round(p.x * 4000)},${Math.round(p.y * 4000)},${Math.round(p.z * 4000)},${Math.round(n.x * 40)},${Math.round(n.y * 40)},${Math.round(n.z * 40)},${u[0] >> 3},${u[1] >> 3},${part}`;
    let i = this.seen.get(key);
    if (i === undefined) {
      i = this.positions.length / 3;
      this.seen.set(key, i);
      this.positions.push(p.x, p.y, p.z);
      this.normals.push(Math.round(n.x * 127), Math.round(n.y * 127), Math.round(n.z * 127), 0);
      this.uvs.push(...u);
      this.parts.push(...part);
    }
    return i;
  }
}

const moverOf = (name, x, y, z) => {
  const match = movers.findIndex((m) => new RegExp(m.part).test(name) && Math.hypot(x - m.at[0], y - m.at[1], z - m.at[2]) < m.reach);
  return match + 1;
};

function collect(file) {
  const { json, read } = readGlb(file);
  const world = worldMatrices(json);
  const parts = new Map();
  json.nodes.forEach((node, i) => {
    if (node.mesh === undefined || !world[i]) return;
    for (const prim of json.meshes[node.mesh].primitives) {
      const own = json.materials[prim.material].name;
      const material = materialOf[node.name]?.[0] ?? (/net/.test(node.name) ? 'net twine' : undefined);
      if (!material) throw new Error(`No material known for ${node.name}`);
      const job = own === 'glass' ? 'glass' : own in GLOW ? 'lamps' : 'solid';
      if (!parts.has(job)) parts.set(job, new Part());
      const part = parts.get(job);
      const pos = read(prim.attributes.POSITION);
      const nor = read(prim.attributes.NORMAL);
      const uv = read(prim.attributes.TEXCOORD_0);
      const index = prim.indices === undefined ? Uint32Array.from({ length: pos.length / 3 }, (_, v) => v) : read(prim.indices);
      const swings = swing(node.name, pos, index);
      const piece = /^(wipers|radar)/.test(node.name) ? pieces(pos, index) : null;
      const middles = new Map();
      if (piece) piece.forEach((id, v) => {
        const m = middles.get(id) ?? [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
        for (let k = 0; k < 3; k++) { m[k] = Math.min(m[k], pos[v * 3 + k]); m[k + 3] = Math.max(m[k + 3], pos[v * 3 + k]); }
        middles.set(id, m);
      });
      const p = new Vector3(), n = new Vector3();
      const map = Array.from({ length: pos.length / 3 }, (_, v) => {
        p.fromArray(pos, v * 3).applyMatrix4(world[i]);
        n.fromArray(nor, v * 3).normalize();
        const m = piece && middles.get(piece[v]);
        const mover = m ? moverOf(node.name, (m[0] + m[3]) / 2, (m[1] + m[4]) / 2, (m[2] + m[5]) / 2) : 0;
        const kind = job === 'lamps' ? GLOW[own] : kindOf(material);
        const place = [uv[v * 2], uv[v * 2 + 1]];
        if (own in SCREEN_ENDS && p.z > SCREEN_ENDS[own]) {
          const wide = [0, 1, 2, 3].map((c) => new Vector3().fromArray(pos, c * 3).applyMatrix4(world[i]).z);
          const start = Math.min(...wide);
          place[0] *= (SCREEN_ENDS[own] - start) / (Math.max(...wide) - start);
          p.z = SCREEN_ENDS[own];
        }
        // The four screens lie two by two on one picture. Pictures in glTF start at the top.
        if (kind >= 8 && job === 'lamps') { place[0] = (place[0] + ((kind - 8) % 2)) / 2; place[1] = (place[1] + 1 - Math.floor((kind - 8) / 2)) / 2; }
        return part.add(p, n, place, [kind, INSIDE.test(node.name) ? 0 : 255, Math.round(swings[v] * 255), mover]);
      });
      for (let t = 0; t < index.length; t += 3) {
        const a = map[index[t]], b = map[index[t + 1]], c = map[index[t + 2]];
        if (a !== b && b !== c && a !== c) part.indices.push(a, b, c);
      }
    }
  });
  return parts;
}

let middle;
for (const level of [0, 1, 2]) {
  const parts = collect(path.join(root, `design/boats/work/boat-G-lod${level}.glb`));
  writeGlb(path.join(root, `public/models/boat${level}.glb`), parts);
  if (level === 1) middle = parts.get('solid');
}

// ---- what each lamp cannot see ----
const SIZE = 128;
const START = 0.45;
const { indices, positions } = middle;
const corners = Float32Array.from({ length: indices.length * 3 }, (_, i) => positions[indices[Math.floor(i / 3)] * 3 + (i % 3)]);
const tree = buildTree({ corners, extra: new Float32Array(indices.length) }, 0, 0);
function blocked(o, d) {
  const { nodes, triangles: T } = tree;
  const stack = [0];
  while (stack.length) {
    const n = stack.pop() * 8;
    let near = START, far = 60;
    for (let k = 0; k < 3; k++) {
      const a = (nodes[n + k] - o[k]) / d[k], b = (nodes[n + 4 + k] - o[k]) / d[k];
      near = Math.max(near, Math.min(a, b)); far = Math.min(far, Math.max(a, b));
    }
    if (far < near) continue;
    if (nodes[n + 7] === 0) { stack.push(n / 8 + 1, nodes[n + 3]); continue; }
    for (let i = nodes[n + 3]; i < nodes[n + 3] + nodes[n + 7]; i++) {
      const t = i * 12;
      const e1 = [T[t + 4], T[t + 5], T[t + 6]], e2 = [T[t + 8], T[t + 9], T[t + 10]];
      const c = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]];
      const det = e1[0] * c[0] + e1[1] * c[1] + e1[2] * c[2];
      if (Math.abs(det) < 1e-9) continue;
      const s = [o[0] - T[t], o[1] - T[t + 1], o[2] - T[t + 2]];
      const u = (s[0] * c[0] + s[1] * c[1] + s[2] * c[2]) / det;
      if (u < 0 || u > 1) continue;
      const r = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]];
      const v = (d[0] * r[0] + d[1] * r[1] + d[2] * r[2]) / det;
      if (v < 0 || u + v > 1) continue;
      if ((e2[0] * r[0] + e2[1] * r[1] + e2[2] * r[2]) / det > START) return true;
    }
  }
  return false;
}
const sheet = new Uint8Array(SIZE * SIZE * lamps.length);
lamps.forEach(([x, y, z], l) => {
  let open = 0;
  for (let j = 0; j < SIZE; j++) for (let i = 0; i < SIZE; i++) {
    // The whole ball of directions folded onto a square, with straight up in the middle.
    const a = ((i + 0.5) / SIZE) * 2 - 1, b = ((j + 0.5) / SIZE) * 2 - 1;
    const up = 1 - Math.abs(a) - Math.abs(b);
    const fold = Math.max(-up, 0);
    const d = [a - Math.sign(a) * fold, up, b - Math.sign(b) * fold].map((v) => (Math.abs(v) < 1e-6 ? 1e-6 : v));
    const seen = !blocked([x, y, z], d.map((v) => v / Math.hypot(...d)));
    open += seen;
    sheet[l * SIZE * SIZE + j * SIZE + i] = seen ? 255 : 0;
  }
  console.log(`lamp ${l}: sees ${((open / SIZE / SIZE) * 100).toFixed(0)}% of all directions`);
});
fs.writeFileSync(path.join(root, 'public/boat/shadows.bin'), sheet);
