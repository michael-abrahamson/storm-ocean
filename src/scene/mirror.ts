import { cameraPosition, float, Fn, If, int, positionWorld, screenUV, storage, texture, uniform, vec4, wgslFn } from 'three/tsl';
import { type BufferGeometry, type Camera, HalfFloatType, LinearFilter, Matrix4, Mesh, type MeshBasicNodeMaterial, type Node, NoBlending, type Object3D, RenderTarget, Scene, StorageBufferAttribute, Vector2, Vector3, type WebGPURenderer } from 'three/webgpu';
import { buildTree, type Soup, type Tree } from '../core/bvh';
import { isMesh } from '../core/lod';
import type { SeaSurface } from '../ocean/surface';
import { settings } from '../settings/store';
import { airColour, lampLightOnBoat, moonGap, night } from './night';

/** Beyond this distance the mirror picture is only sky. */
const REACH = 1500;
const LONGEST_RAY = 700;
/** Land under water is never seen in a mirror. */
const DEEPEST = -6;
const ROCK = 0.1;
/** Brightness of each material of the boat, in the order of tools/boat-model.mjs. */
const BOAT_PAINT = [0.45, 0.07, 0.1, 0.12, 0.03, 0.12, 0.15];

/** Finds the first triangle on a line. Answers with distance, triangle, and the place on it. Triangle -1 means nothing. */
const findHit = wgslFn(/* wgsl */`
fn findHit(o: vec3f, d: vec3f, longest: f32, root: i32, nodes: ptr<storage, array<vec4<f32>>, read>, tris: ptr<storage, array<vec4<f32>>, read>) -> vec4f {
  var hit = vec4f(longest, -1.0, 0.0, 0.0);
  let iv = 1.0 / select(d, vec3f(1e-7), abs(d) < vec3f(1e-7));
  var stack: array<i32, 32>; var top = 0; var n = root;
  for (var guard = 0; guard < 600; guard++) {
    let a = nodes[n * 2]; let b = nodes[n * 2 + 1];
    let p = (a.xyz - o) * iv; let q = (b.xyz - o) * iv; let lo = min(p, q); let hi = max(p, q);
    let into = max(max(lo.x, lo.y), max(lo.z, 0.0)); let out = min(min(hi.x, hi.y), min(hi.z, hit.x));
    if (out >= into) {
      let count = i32(b.w);
      if (count == 0) {
        // Look first at the side that is nearer.
        let right = i32(a.w); let l = n + 1;
        let lm = nodes[l * 2].xyz + nodes[l * 2 + 1].xyz; let rm = nodes[right * 2].xyz + nodes[right * 2 + 1].xyz;
        let leftFirst = dot(rm - lm, d) > 0.0;
        if (top < 31) { stack[top] = select(l, right, leftFirst); top++; }
        n = select(right, l, leftFirst);
        continue;
      }
      let first = i32(a.w);
      for (var i = first; i < first + count; i++) {
        let e1 = tris[i * 3 + 1].xyz; let e2 = tris[i * 3 + 2].xyz; let c = cross(d, e2); let det = dot(e1, c);
        if (abs(det) < 1e-9) { continue; }
        let s = o - tris[i * 3].xyz; let u = dot(s, c) / det; if (u < 0.0 || u > 1.0) { continue; }
        let r = cross(s, e1); let v = dot(d, r) / det; if (v < 0.0 || u + v > 1.0) { continue; }
        let t = dot(e2, r) / det; if (t > 0.05 && t < hit.x) { hit = vec4f(t, f32(i), u, v); }
      }
    }
    if (top == 0) { break; }
    top--; n = stack[top];
  }
  return hit;
}`);

/**
 * The boat, cliff and tower as the water mirrors them. At half size, every piece of water sends one ray to the real shapes,
 * so things outside the picture are mirrored too. Light models are used, because rough water never shows fine detail.
 */
export class Mirror {
  /** Colour of what is mirrored, and 1 where something was hit. */
  readonly picture: Node<'vec4'>;
  readonly triangles: number;
  readonly buildMs: number;
  private readonly target = new RenderTarget(2, 2, { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter });
  private readonly scene = new Scene();
  private empty = false;
  private readonly size = new Vector2();
  private readonly fromBoat = uniform(new Matrix4());
  private readonly toBoat = uniform(new Matrix4());

  constructor(sea: SeaSurface, boat: Object3D, still: readonly Object3D[]) {
    const start = performance.now();
    const moving = buildTree(gather([boat], 0, true), 0, 0);
    const fixed = buildTree(gather(still, ROCK, false), moving.nodes.length / 8, moving.triangles.length / 12);
    this.triangles = (moving.triangles.length + fixed.triangles.length) / 12;
    this.buildMs = performance.now() - start;
    this.scene.add(new Mesh(sea.mesh.geometry, this.createMaterial(sea, moving, fixed)));
    this.scene.children[0].frustumCulled = false;
    this.picture = texture(this.target.texture, screenUV) as unknown as Node<'vec4'>;
  }

  render(renderer: WebGPURenderer, camera: Camera, boat: Matrix4): void {
    renderer.getDrawingBufferSize(this.size);
    this.target.setSize(Math.ceil(this.size.x / 2), Math.ceil(this.size.y / 2));
    if (!settings.bool('quality.reflections')) {
      if (!this.empty) this.clear(renderer);
      this.empty = true;
      return;
    }
    this.empty = false;
    this.fromBoat.value.copy(boat);
    this.toBoat.value.copy(boat).invert();
    renderer.setRenderTarget(this.target);
    renderer.render(this.scene, camera);
    renderer.setRenderTarget(null);
  }

  /** Nothing in the mirror: the water then shows only sky and lamps. */
  private clear(renderer: WebGPURenderer): void {
    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.setRenderTarget(null);
  }

  private createMaterial(sea: SeaSurface, moving: Tree, fixed: Tree): MeshBasicNodeMaterial {
    const list = (a: Float32Array, b: Float32Array) => {
      const all = new Float32Array(a.length + b.length);
      all.set(a);
      all.set(b, a.length);
      return storage(new StorageBufferAttribute(all, 4), 'vec4').toReadOnly();
    };
    const nodes = list(moving.nodes, fixed.nodes);
    const tris = list(moving.triangles, fixed.triangles);
    const material = sea.createMaterial();
    material.fog = false;
    material.blending = NoBlending;
    material.outputNode = Fn(() => {
      const out = vec4(0).toVar();
      const place = positionWorld.toVar();
      const away = place.distance(cameraPosition).toVar();
      If(away.lessThan(REACH).and(night.day.lessThan(0.5)), () => {
        const { normal } = sea.shape(cameraPosition.sub(place).div(away) as unknown as Node<'vec3'>);
        const way = place.sub(cameraPosition).div(away).reflect(normal).toVar();
        way.y.assign(way.y.lessThan(0).select(way.y.mul(-0.3), way.y));
        way.assign(way.normalize());
        const hit = (o: Node<'vec3'>, d: Node<'vec3'>, longest: Node<'float'>, root: number) =>
          (findHit({ o, d, longest, root: int(root), nodes, tris } as never) as unknown as Node<'vec4'>).toVar();
        const near = hit(this.toBoat.mul(vec4(place, 1)).xyz as Node<'vec3'>, this.toBoat.mul(vec4(way, 0)).xyz as Node<'vec3'>, float(LONGEST_RAY) as Node<'float'>, 0);
        const far = hit(place as unknown as Node<'vec3'>, way as unknown as Node<'vec3'>, near.x as Node<'float'>, moving.nodes.length / 8);
        const boatHit = far.y.lessThan(0);
        const best = boatHit.select(near, far).toVar();
        If(best.y.greaterThanEqual(0), () => {
          const first = int(best.y).mul(3).toVar();
          const a = tris.element(first).toVar();
          const e1 = tris.element(first.add(1)).toVar();
          const e2 = tris.element(first.add(2)).toVar();
          const face = e1.xyz.cross(e2.xyz).normalize().toVar();
          face.assign(boatHit.select(this.fromBoat.mul(vec4(face, 0)).xyz, face));
          face.assign(face.dot(way).greaterThan(0).select(face.negate(), face));
          // The three spare numbers: how much light it sends back, light of its own, lamp light that falls on it.
          const light = night.sky.mul(face.y.mul(0.35).add(0.65)).add(night.moon.mul(moonGap(place as unknown as Node<'vec3'>)).mul(face.dot(night.moonWay).max(0)));
          const lamps = night.lampColour.mul(night.lampPower);
          const colour = light.add(lamps.mul(e2.w)).mul(a.w).add(lamps.mul(e1.w));
          const seen = best.x.mul(night.haze).negate().exp();
          out.assign(vec4(colour.mul(seen).add(airColour(way as unknown as Node<'vec3'>).mul(seen.oneMinus())), 1));
        });
      });
      return out;
    })();
    return material;
  }
}

/** Collects the triangles of the given models in their parents' space. */
function gather(things: readonly Object3D[], paint: number, lamps: boolean): Soup {
  const corners: number[] = [];
  const extra: number[] = [];
  const p = [new Vector3(), new Vector3(), new Vector3()];
  const middle = new Vector3();
  const side = new Vector3();
  const face = new Vector3();
  for (const thing of things) {
    thing.updateWorldMatrix(true, true);
    thing.traverse((child) => {
      if (!isMesh(child) || child.name === 'glass' || child.name === 'depth') return;
      const glows = child.name === 'lamps';
      // Material numbers of the boat. Land and tower have none.
      const kinds = (child.geometry as BufferGeometry).getAttribute('_part');
      const { index, attributes } = child.geometry as BufferGeometry;
      const count = index?.count ?? attributes.position.count;
      for (let i = 0; i < count; i += 3) {
        for (let k = 0; k < 3; k++) p[k].fromBufferAttribute(attributes.position, index ? index.getX(i + k) : i + k).applyMatrix4(child.matrixWorld);
        if (Math.max(p[0].y, p[1].y, p[2].y) < DEEPEST) continue;
        face.subVectors(p[1], p[0]).cross(side.subVectors(p[2], p[0])).normalize();
        middle.copy(p[0]).add(p[1]).add(p[2]).divideScalar(3);
        for (const corner of p) corners.push(corner.x, corner.y, corner.z);
        const kind = lamps ? Math.round(kinds.getX(index ? index.getX(i) : i) * 255) : 0;
        extra.push(lamps ? (glows ? 0.1 : BOAT_PAINT[kind]) : paint, glows && kind === 0 ? 1.2 : 0, lamps ? lampLightOnBoat(middle, face) : 0);
      }
    });
  }
  return { corners: new Float32Array(corners), extra: new Float32Array(extra) };
}
