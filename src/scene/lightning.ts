import { attribute, cameraPosition, cross, Fn, mix, positionGeometry, smoothstep, uniform, varying, vec3 } from 'three/tsl';
import { AdditiveBlending, BufferAttribute, BufferGeometry, DoubleSide, Group, Mesh, MeshBasicNodeMaterial, type Node, Vector3 } from 'three/webgpu';
import { createRng } from '../core/rng';
import type { Weather } from '../core/weather';
import { floats } from '../image/depth';

type Vec3 = Node<'vec3'>;
type Point = [x: number, y: number, z: number];

const SHAPES = 5;
/** Half the width of the light round the channel, as a share of the distance, and the channel's own part of that. */
const HALO = 0.012;
const CORE = 0.05;
/** The channel is so bright that you see it through rain that hides everything else. Light lost per metre. */
const LOST = 0.00042;
const LIGHT = new Vector3(0.74, 0.8, 1);
const POWER = 1.6;

/** Channels of lightning between cloud and sea. All shapes are made once, and a strike shows one of them. */
export class Lightning {
  readonly group = new Group();
  private readonly place = uniform(new Vector3());
  private readonly tall = uniform(1000);
  private readonly power = uniform(0);

  constructor() {
    const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide });
    material.fog = false;
    const corner = attribute<'vec3'>('corner', 'vec3');
    const at = (point: Vec3) => point.mul(this.tall).add(this.place);
    material.positionNode = Fn(() => {
      const a = at(positionGeometry as unknown as Vec3).toVar();
      const b = at(attribute<'vec3'>('other', 'vec3') as unknown as Vec3).toVar();
      const to = a.sub(cameraPosition).toVar();
      const across = cross(b.sub(a).mul(corner.y), to).normalize();
      return a.add(across.mul(corner.x).mul(to.length()).mul(HALO).mul(mix(0.3, 1, corner.z)));
    })();
    const across = varying(corner.x);
    const strength = varying(corner.z);
    const high = varying(positionGeometry.y);
    const lost = varying(this.place.sub(cameraPosition).length().mul(-LOST).exp());
    material.colorNode = vec3(LIGHT.x, LIGHT.y, LIGHT.z).mul(this.power).mul(lost);
    material.opacityNode = Fn(() => {
      const off = across.abs().toVar();
      const core = smoothstep(CORE * 1.6, CORE * 0.5, off);
      const halo = off.oneMinus().max(0).pow(3).mul(0.035).mul(strength);
      // The top is lost inside the cloud.
      return core.mul(strength).add(halo).mul(smoothstep(1, 0.72, high));
    })();
    floats(material, 0);
    for (let shape = 0; shape < SHAPES; shape++) {
      const mesh = new Mesh(createChannel(90 + shape), material);
      mesh.frustumCulled = false;
      mesh.renderOrder = 1;
      mesh.visible = false;
      this.group.add(mesh);
    }
  }

  update({ strike, flash }: Weather): void {
    const { children } = this.group;
    for (let i = 0; i < children.length; i++) children[i].visible = i === strike.shape && flash > 0.004;
    this.place.value.set(strike.x, 0, strike.z);
    this.tall.value = strike.y;
    this.power.value = POWER * flash;
  }
}

/** A crooked channel one unit high, with branches that hang down and out from it. */
function createChannel(seed: number): BufferGeometry {
  const random = createRng(seed);
  const spread = (size: number) => (random() - 0.5) * 2 * size;
  const lines: { points: Point[]; from: number; to: number }[] = [];
  /** Breaks a line in halves again and again and pushes each middle aside. */
  const crooked = (a: Point, b: Point, times: number, rough: number): Point[] => {
    let points = [a, b];
    for (let n = 0; n < times; n++) {
      const next: Point[] = [points[0]];
      for (let i = 1; i < points.length; i++) {
        const [p, q] = [points[i - 1], points[i]];
        const push = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) * rough;
        next.push([(p[0] + q[0]) / 2 + spread(push), (p[1] + q[1]) / 2 + spread(push * 0.5), (p[2] + q[2]) / 2 + spread(push)], q);
      }
      points = next;
    }
    return points;
  };
  const branch = (from: Point, length: number, power: number, times: number) => {
    const turn = random() * Math.PI * 2;
    const out = length * (0.45 + 0.5 * random());
    const end: Point = [from[0] + Math.cos(turn) * out, Math.max(0.02, from[1] - length * (0.35 + 0.6 * random())), from[2] + Math.sin(turn) * out];
    const points = crooked(from, end, times, 0.26);
    lines.push({ points, from: power, to: power * 0.12 });
    if (times > 4) for (let i = 0; i < 2; i++) branch(points[Math.floor((0.2 + 0.6 * random()) * points.length)], length * 0.45, power * 0.55, times - 1);
  };
  const main = crooked([spread(0.22), 1, spread(0.22)], [0, 0, 0], 7, 0.21);
  lines.push({ points: main, from: 1, to: 1 });
  const branches = 5 + Math.floor(random() * 4);
  for (let i = 0; i < branches; i++) branch(main[Math.floor((0.12 + 0.68 * random()) * main.length)], 0.12 + 0.26 * random(), 0.4, 5);

  const position: number[] = [];
  const other: number[] = [];
  const corner: number[] = [];
  const index: number[] = [];
  for (const { points, from, to } of lines) for (let i = 1; i < points.length; i++) {
    const first = position.length / 3;
    const [p, q] = [points[i - 1], points[i]];
    const strong = (n: number) => from + (to - from) * (n / (points.length - 1));
    for (const side of [-1, 1]) {
      position.push(...p); other.push(...q); corner.push(side, 1, strong(i - 1));
    }
    for (const side of [-1, 1]) {
      position.push(...q); other.push(...p); corner.push(side, -1, strong(i));
    }
    index.push(first, first + 1, first + 2, first + 2, first + 1, first + 3);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  geometry.setAttribute('other', new BufferAttribute(new Float32Array(other), 3));
  geometry.setAttribute('corner', new BufferAttribute(new Float32Array(corner), 3));
  geometry.setIndex(index);
  return geometry;
}
