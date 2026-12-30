/**
 * Makes the light grey models in public/models from our own finished models in design/.
 * Drops textures, joins parts that share a job (solid, glass, lamps, lens) and welds equal corners.
 * Also copies the chosen map and storm plan into src/, so the scene never reads design/ at run time.
 * The boat has its own tool, boat-model.mjs, and the coast has coast.py.
 * Run: npm run models
 */
import fs from 'node:fs';
import path from 'node:path';
import { Matrix3, Vector3 } from 'three';
import { readPng } from './png.mjs';
import { readGlb, worldMatrices, writeGlb as write } from './glb.mjs';

const root = path.resolve(import.meta.dirname, '..');
const out = path.join(root, 'public/models');
class Part {
  positions = []; normals = []; indices = []; seen = new Map();
  add(p, n, paint) {
    const key = `${Math.round(p.x * 2000)},${Math.round(p.y * 2000)},${Math.round(p.z * 2000)},${Math.round(n.x * 40)},${Math.round(n.y * 40)},${Math.round(n.z * 40)}${paint ? `,${paint}` : ''}`;
    let i = this.seen.get(key);
    if (i === undefined) {
      i = this.positions.length / 3;
      this.seen.set(key, i);
      this.positions.push(p.x, p.y, p.z);
      this.normals.push(Math.round(n.x * 127), Math.round(n.y * 127), Math.round(n.z * 127), 0);
      if (paint) (this.parts ??= []).push(...paint);
    }
    return i;
  }
}

function collect(file, jobOf, paintOf, colourAt) {
  const { json, read } = readGlb(file);
  const world = worldMatrices(json);
  const parts = new Map();
  json.nodes.forEach((node, i) => {
    if (node.mesh === undefined || !world[i]) return;
    const normalMatrix = new Matrix3().getNormalMatrix(world[i]);
    for (const prim of json.meshes[node.mesh].primitives) {
      const job = jobOf(node.name, json.materials?.[prim.material]?.name ?? '');
      if (!job) continue;
      const paint = paintOf?.(json.materials?.[prim.material]?.name ?? '');
      if (!parts.has(job)) parts.set(job, new Part());
      const part = parts.get(job);
      const pos = read(prim.attributes.POSITION);
      const nor = read(prim.attributes.NORMAL);
      const uvs = colourAt && read(prim.attributes.TEXCOORD_0);
      const map = new Uint32Array(pos.length / 3);
      const p = new Vector3(), n = new Vector3();
      for (let v = 0; v < map.length; v++) {
        p.fromArray(pos, v * 3).applyMatrix4(world[i]);
        n.fromArray(nor, v * 3).applyMatrix3(normalMatrix).normalize();
        map[v] = part.add(p, n, uvs ? colourAt(uvs[v * 2], uvs[v * 2 + 1]) : paint);
      }
      const index = prim.indices === undefined ? map.map((_, v) => v) : read(prim.indices);
      for (let t = 0; t < index.length; t += 3) {
        const a = map[index[t]], b = map[index[t + 1]], c = map[index[t + 2]];
        if (a !== b && b !== c && a !== c) part.indices.push(a, b, c);
      }
    }
  });
  return parts;
}

const writeGlb = (name, parts) => write(path.join(out, `${name}.glb`), parts);
const towerJob = (node, material) => {
  if (/^(l_|optic)/.test(node)) return 'lens';
  return material === 'glass' || material === 'lampglass' ? 'glass' : 'solid';
};
const solid = () => 'solid';
/** Colour and kind of each material of the lighthouse. Kinds: 0 plaster, 1 painted metal, 2 stone, 3 lens glass, 4 brass, 5 lamp. */
const TOWER = {
  tower_wall: [0.6, 0.6, 0.57, 0], white: [0.62, 0.62, 0.6, 1], render: [0.52, 0.5, 0.46, 0], washed: [0.55, 0.54, 0.5, 0], quoin: [0.3, 0.29, 0.27, 2], stone: [0.3, 0.29, 0.26, 2], slate: [0.07, 0.075, 0.085, 2],
  red: [0.33, 0.025, 0.02, 1], black: [0.012, 0.012, 0.012, 1], dark: [0.006, 0.007, 0.007, 1], door: [0.1, 0.012, 0.01, 1], iron: [0.045, 0.045, 0.043, 1], lensiron: [0.07, 0.1, 0.08, 1], pot: [0.25, 0.1, 0.05, 2],
  prism: [0.05, 0.06, 0.06, 3], bulbglass: [0.05, 0.06, 0.06, 3], brass: [0.5, 0.33, 0.12, 4], fil: [1, 1, 1, 5],
};
/** The colours are light, stored as their square root so the dark ones stay exact. */
const towerPaint = (material) => {
  const [r, g, b, kind] = TOWER[material.replace(/\d+$/, '')] ?? TOWER.white;
  return [...[r, g, b].map((v) => Math.round(Math.sqrt(v) * 255)), kind];
};

const pictures = new Map();
/** The colour of our own painted feathers at each corner of a bird, as the square root of light. Birds are never close enough to need the whole picture. */
function feathers(name) {
  if (!pictures.has(name)) pictures.set(name, readPng(path.join(root, `design/birds/work/${name}.png`)));
  const { wide, tall, at } = pictures.get(name);
  const reach = Math.max(1, Math.round(wide / 700));
  return (u, v) => {
    const sum = [0, 0, 0];
    let count = 0;
    for (let j = -reach; j <= reach; j++) for (let i = -reach; i <= reach; i++, count++) {
      const c = at(Math.min(wide - 1, Math.max(0, Math.round(u * wide) + i)), Math.min(tall - 1, Math.max(0, Math.round(v * tall) + j)));
      for (let k = 0; k < 3; k++) sum[k] += (c[k] / 255) ** 2.2;
    }
    return [...sum.map((value) => Math.round(Math.sqrt(value / count) * 255)), 0];
  };
}

fs.mkdirSync(out, { recursive: true });
for (const level of [0, 1, 2]) {
  writeGlb(`tower${level}`, collect(path.join(root, `design/land/work/tower_lod${level}.glb`), towerJob, towerPaint));
  writeGlb(`rock${level}`, collect(path.join(root, `design/land/work/rock_lod${level}.glb`), solid));
  for (const [name, file, picture] of [['gull', 'gull', level === 2 ? 'gull_far' : 'gull_color'], ['fulmar', 'fulmar', level === 2 ? 'fulmar_far' : 'fulmar_color'], ['sitting', 'fulmar-sit', 'fulmar_color']]) {
    writeGlb(`${name}${level}`, collect(path.join(root, `design/birds/work/${file}-lod${level}.glb`), solid, undefined, feathers(picture)));
  }
}

const layouts = JSON.parse(fs.readFileSync(path.join(root, 'design/layouts.json'), 'utf8'));
const chosen = layouts.layouts.find((l) => l.id === 'A');
fs.writeFileSync(path.join(root, 'src/scene/map.json'), JSON.stringify({ common: layouts.common, ...chosen }, null, 1));
const storm = JSON.parse(fs.readFileSync(path.join(root, 'design/storm/storm.json'), 'utf8'));
fs.writeFileSync(path.join(root, 'src/core/storm-plan.json'), JSON.stringify({ columns: storm.cols, rows: storm.data.B, events: storm.events.B }));
