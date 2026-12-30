/** Reads and writes the model files that the tools share. */
import fs from 'node:fs';
import path from 'node:path';
import { Matrix4, Quaternion, Vector3 } from 'three';

const COMPONENT = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };

export function readGlb(file) {
  const b = fs.readFileSync(file);
  const jsonLength = b.readUInt32LE(12);
  const json = JSON.parse(b.subarray(20, 20 + jsonLength));
  const bin = b.subarray(28 + jsonLength);
  const read = (index) => {
    const a = json.accessors[index];
    const view = json.bufferViews[a.bufferView];
    const T = COMPONENT[a.componentType];
    const n = SIZE[a.type];
    const start = bin.byteOffset + (view.byteOffset ?? 0) + (a.byteOffset ?? 0);
    const stride = view.byteStride ?? n * T.BYTES_PER_ELEMENT;
    const result = new T(a.count * n);
    for (let i = 0; i < a.count; i++) result.set(new T(bin.buffer.slice(start + i * stride, start + i * stride + n * T.BYTES_PER_ELEMENT)), i * n);
    return result;
  };
  return { json, read };
}

export function worldMatrices(json) {
  const world = new Array(json.nodes.length);
  const visit = (i, parent) => {
    const n = json.nodes[i];
    const local = n.matrix ? new Matrix4().fromArray(n.matrix) : new Matrix4().compose(
      new Vector3(...(n.translation ?? [0, 0, 0])), new Quaternion(...(n.rotation ?? [0, 0, 0, 1])), new Vector3(...(n.scale ?? [1, 1, 1])));
    world[i] = local.premultiply(parent);
    for (const c of n.children ?? []) visit(c, world[i]);
  };
  for (const i of json.scenes[json.scene ?? 0].nodes) visit(i, new Matrix4());
  return world;
}

/** Writes one mesh per part. Parts may also carry places on a picture (uvs) and four small numbers per corner (parts). */
export function writeGlb(file, parts) {
  const json = { asset: { version: '2.0', generator: 'storm-ocean grey-models' }, extensionsUsed: ['KHR_mesh_quantization'], extensionsRequired: ['KHR_mesh_quantization'], scene: 0, scenes: [{ nodes: [] }], nodes: [], meshes: [], accessors: [], bufferViews: [], buffers: [] };
  const chunks = [];
  let offset = 0;
  const push = (array, accessor, target) => {
    const bytes = Buffer.from(array.buffer, array.byteOffset, array.byteLength);
    json.bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: bytes.length, target, ...(accessor.stride ? { byteStride: accessor.stride } : {}) });
    delete accessor.stride;
    json.accessors.push({ bufferView: json.bufferViews.length - 1, ...accessor });
    chunks.push(bytes);
    offset += bytes.length;
    const pad = (4 - (offset % 4)) % 4;
    if (pad) { chunks.push(Buffer.alloc(pad)); offset += pad; }
    return json.accessors.length - 1;
  };
  let triangles = 0;
  for (const [job, part] of parts) {
    const position = new Float32Array(part.positions);
    const min = [1e9, 1e9, 1e9], max = [-1e9, -1e9, -1e9];
    for (let i = 0; i < position.length; i++) { min[i % 3] = Math.min(min[i % 3], position[i]); max[i % 3] = Math.max(max[i % 3], position[i]); }
    const count = position.length / 3;
    const index = count < 65536 ? new Uint16Array(part.indices) : new Uint32Array(part.indices);
    triangles += index.length / 3;
    const attributes = {
      POSITION: push(position, { componentType: 5126, count, type: 'VEC3', min, max }, 34962),
      NORMAL: push(new Int8Array(part.normals), { componentType: 5120, normalized: true, count, type: 'VEC3', stride: 4 }, 34962),
    };
    if (part.uvs) attributes.TEXCOORD_0 = push(new Uint16Array(part.uvs), { componentType: 5123, normalized: true, count, type: 'VEC2' }, 34962);
    if (part.parts) attributes._PART = push(new Uint8Array(part.parts), { componentType: 5121, normalized: true, count, type: 'VEC4' }, 34962);
    const indices = push(index, { componentType: count < 65536 ? 5123 : 5125, count: index.length, type: 'SCALAR' }, 34963);
    json.meshes.push({ name: job, primitives: [{ attributes, indices }] });
    json.nodes.push({ name: job, mesh: json.meshes.length - 1 });
    json.scenes[0].nodes.push(json.nodes.length - 1);
  }
  json.buffers.push({ byteLength: offset });
  let text = JSON.stringify(json);
  text += ' '.repeat((4 - (text.length % 4)) % 4);
  const head = Buffer.alloc(20);
  head.write('glTF', 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + text.length + offset, 8); head.writeUInt32LE(text.length, 12); head.write('JSON', 16);
  const binHead = Buffer.alloc(8);
  binHead.writeUInt32LE(offset, 0); binHead.write('BIN\0', 4);
  const data = Buffer.concat([head, Buffer.from(text), binHead, ...chunks]);
  fs.writeFileSync(file, data);
  console.log(path.basename(file).padEnd(14), String(triangles).padStart(7), 'triangles', (data.length / 1e6).toFixed(2), 'MB', [...parts.keys()].join(' '));
}
