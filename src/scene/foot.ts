import { attribute, float, Fn, hash, instanceIndex, normalGeometry, positionGeometry, uniform, vec3 } from 'three/tsl';
import { BufferAttribute, BufferGeometry, DoubleSide, Group, InstancedBufferAttribute, InstancedBufferGeometry, InstancedMesh, type Material, Mesh, MeshBasicNodeMaterial, type Node, Object3D, type PerspectiveCamera, Vector3 } from 'three/webgpu';
import { settings } from '../settings/store';
import { land, lightStone } from './land-paint';
import { edgeDistance, groundHeight, landHeight, map, shorePoints } from './terrain';

const TUFTS = 14_000;
const TUFT_REACH = 95;
const BLADES = 5;
const spin = new Object3D();

/** Fallen boulders along the foot of the cliff, and grass on the headland. */
export class CliffFoot {
  readonly group = new Group();
  private boulders: InstancedMesh | null = null;
  private readonly tufts: Mesh;
  private readonly middle = new Vector3(map.lighthouse.pos[0], groundHeight(map.lighthouse.pos[0], map.lighthouse.pos[1]), -map.lighthouse.pos[1]);

  constructor(private readonly shape: BufferGeometry, private readonly stone: Material) {
    this.tufts = this.plant();
    this.group.add(this.tufts);
    this.drop();
    settings.on('cliff.boulders', () => this.drop());
  }

  update(camera: PerspectiveCamera): void {
    blade.value = settings.num('cliff.grassHeight');
    this.tufts.visible = settings.num('cliff.grass') > 0 && camera.position.distanceTo(this.middle) < 230;
  }

  private drop(): void {
    if (this.boulders) {
      this.group.remove(this.boulders);
      this.boulders.dispose();
    }
    const count = Math.round(settings.num('cliff.boulders'));
    const mesh = this.boulders = new InstancedMesh(this.shape, this.stone, Math.max(1, count));
    mesh.count = count;
    mesh.frustumCulled = false;
    this.shape.computeBoundingBox();
    const box = this.shape.boundingBox!;
    const wide = Math.max(box.max.x - box.min.x, box.max.z - box.min.z);
    const random = numbers(77);
    const points = shorePoints(3);
    // Rocks fall in heaps, so they gather at a few places.
    for (let i = 0; i < count; i++) {
      const heap = Math.floor(random() ** 1.3 * 22);
      const from = points[Math.floor((((heap * 0.618) % 1) * 0.92 + 0.04) * points.length + (random() + random() - 1) * 9)];
      const size = 1.4 + 5.5 * random() ** 3;
      const out = -1 + random() * 6;
      spin.position.set(from.x + from.outX * out, -1.6 + random() * 2.2 - size * 0.25, from.z + from.outZ * out);
      spin.rotation.set((random() - 0.5) * 1.2, random() * 6.28, (random() - 0.5) * 1.2);
      spin.scale.set(size / wide, (size * (0.7 + random() * 0.6)) / wide, (size * (0.7 + random() * 0.6)) / wide);
      spin.updateMatrix();
      mesh.setMatrixAt(i, spin.matrix);
    }
    this.group.add(mesh);
  }

  private plant(): Mesh<InstancedBufferGeometry, Material> {
    const roots = new Float32Array(TUFTS * 4);
    const random = numbers(5);
    let n = 0;
    for (let tries = 0; n < TUFTS && tries < TUFTS * 6; tries++) {
      const away = TUFT_REACH * Math.sqrt(random());
      const angle = random() * Math.PI * 2;
      const x = this.middle.x + Math.cos(angle) * away;
      const z = this.middle.z + Math.sin(angle) * away;
      const inYard = x > -393 && x < -369 && -z > 183 && -z < 228;
      if (inYard || edgeDistance(x, -z) > -14 || landHeight(x, -z) < 20) continue;
      roots.set([x, groundHeight(x, -z) - 0.03, z, 0.6 + random() * 0.9], n++ * 4);
    }
    const geometry = createTuft();
    geometry.setAttribute('root', new InstancedBufferAttribute(roots, 4));
    geometry.instanceCount = n;
    const mesh = new Mesh(geometry, grassPaint());
    mesh.frustumCulled = false;
    return mesh;
  }
}

const blade = uniform(0.2);

/** A few thin leaning blades. */
function createTuft(): InstancedBufferGeometry {
  const random = numbers(9);
  const place: number[] = [];
  const normal: number[] = [];
  for (let i = 0; i < BLADES; i++) {
    const angle = random() * 6.28;
    const x = (random() - 0.5) * 0.5;
    const z = (random() - 0.5) * 0.5;
    const cx = Math.cos(angle) * 0.022;
    const cz = Math.sin(angle) * 0.022;
    const lx = (random() - 0.5) * 0.9;
    const lz = (random() - 0.5) * 0.9;
    place.push(x - cx, 0, z - cz, x + cx, 0, z + cz, x + lx * 0.3, 1.6, z + lz * 0.3);
    for (let k = 0; k < 3; k++) normal.push(0, 1, 0);
  }
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(place), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
  return geometry;
}

function grassPaint(): MeshBasicNodeMaterial {
  const material = new MeshBasicNodeMaterial({ side: DoubleSide });
  const chance = hash(instanceIndex);
  // The storm presses the blades down, away from the wind, and shakes them.
  material.positionNode = Fn(() => {
    const p = positionGeometry.toVar();
    const root = attribute<'vec4'>('root', 'vec4');
    const turn = chance.mul(6.28);
    const tall = p.y.mul(blade).mul(root.w).toVar();
    const lean = tall.mul(land.time.mul(chance.mul(5).add(9)).add(chance.mul(40)).sin().mul(0.16).add(0.75)).toVar();
    const x = p.x.mul(turn.cos()).add(p.z.mul(turn.sin()));
    const z = p.z.mul(turn.cos()).sub(p.x.mul(turn.sin()));
    return root.xyz.add(vec3(x.add(lean.mul(0.6)), tall.mul(0.8), z.sub(lean.mul(0.35))));
  })();
  material.colorNode = Fn(() => {
    const body = vec3(0.09, 0.095, 0.034).mul(chance.mul(0.7).add(0.6)).mul(positionGeometry.y.mul(0.4).add(0.4));
    return lightStone({ body: body as unknown as Node<'vec3'>, rough: float(0.95) as unknown as Node<'float'>, normal: normalGeometry as unknown as Node<'vec3'>, open: float(1) as unknown as Node<'float'>, wet: float(0) as unknown as Node<'float'> });
  })();
  return material;
}

/** The same row of random numbers every time. */
function numbers(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16_807) % 2_147_483_647;
    return s / 2_147_483_647;
  };
}
