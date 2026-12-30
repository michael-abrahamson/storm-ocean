import { attribute, cameraPosition, cross, Discard, float, Fn, hash, If, instancedArray, instanceIndex, int, Loop, max, mix, output, select, smoothstep, texture, uint, uniform, uniformArray, uv, varying, vec2, vec3, vec4 } from 'three/tsl';
import { BufferAttribute, CustomBlending, InstancedBufferGeometry, Mesh, MeshBasicNodeMaterial, type Node, OneFactor, OneMinusSrcAlphaFactor, Vector3, Vector4, type WebGPURenderer } from 'three/webgpu';
import { floats } from '../image/depth';
import { settings } from '../settings/store';
import { airborneLight, night } from './night';

export const SPRAY_CAPACITY = 20_000;
const BURSTS = 72;
/** Heavy drops fall almost freely. Torn sheets are the water before it breaks up. Mist hangs and blows away. */
export const DROPS = 0;
export const SHEET = 1;
export const MIST = 2;
/** Torn water of a wave that hits the cliff: like a sheet, but metres wide. */
export const WALL = 3;
export type SprayKind = typeof DROPS | typeof SHEET | typeof MIST | typeof WALL;
/** The kind travels with the drop: life in seconds plus this for each kind. */
const KIND = 100;

/**
 * Spray as one ring of drops that lives on the graphics card. A burst takes the oldest places in the ring,
 * so 20,000 drops are made once and reused for ever. Nothing is created or read back while it runs.
 */
export class Spray {
  readonly mesh: Mesh<InstancedBufferGeometry, MeshBasicNodeMaterial>;
  /** Drops still in the air, counted from what was sent out. */
  live = 0;

  private readonly origin = uniformArray(vectors(), 'vec4');
  private readonly speed = uniformArray(vectors(), 'vec4');
  private readonly shape = uniformArray(vectors(), 'vec4');
  private readonly cursor = uniform(0, 'uint');
  private readonly spawned = uniform(0, 'uint');
  private readonly bursts = uniform(0, 'uint');
  private readonly limit = uniform(SPRAY_CAPACITY, 'uint');
  private readonly delta = uniform(0);
  private readonly seed = uniform(0);
  /** How fast drops take on the wind. 1 is as measured by eye. */
  private readonly grip = uniform(1);
  private readonly look = { drop: uniform(1), streak: uniform(0.014) };
  private readonly wind = uniform(new Vector3());
  private readonly program;
  private pending = 0;
  private pendingDrops = 0;
  private next = 0;
  private readonly history = new Float64Array(256);
  private readonly historyCount = new Uint32Array(256);
  private historyAt = 0;

  constructor(pattern: Parameters<typeof texture>[0]) {
    const place = instancedArray(SPRAY_CAPACITY, 'vec4');
    const motion = instancedArray(SPRAY_CAPACITY, 'vec4');

    this.program = Fn(() => {
      const p = place.element(instanceIndex);
      const v = motion.element(instanceIndex);
      const slot = instanceIndex.add(this.limit).sub(this.cursor).mod(this.limit).toVar();
      If(instanceIndex.lessThan(this.limit).and(slot.lessThan(this.spawned)), () => {
        const from = vec4(0).toVar();
        const to = vec4(0).toVar();
        const form = vec4(0).toVar();
        // Bursts are stored one after another. The last one that starts at or before this drop owns it.
        Loop({ start: uint(0), end: this.bursts, type: 'uint', condition: '<' }, ({ i }) => {
          const o = this.origin.element(i) as unknown as Node<'vec4'>;
          If(float(slot).greaterThanEqual(o.w), () => {
            from.assign(o);
            to.assign(this.speed.element(i) as unknown as Node<'vec4'>);
            form.assign(this.shape.element(i) as unknown as Node<'vec4'>);
          });
        });
        const r = (n: number) => hash(instanceIndex.add(uint(this.seed).mul(uint(7919))).add(uint(n * 104_729)));
        const spread = vec3(r(1), r(2), r(3)).sub(0.5).mul(2);
        p.assign(vec4(from.xyz.add(spread.mul(form.xyz)), 0));
        const throwing = vec3(r(4), r(5), r(6)).sub(0.5).mul(2).mul(to.w);
        v.assign(vec4(to.xyz.mul(mix(0.45, 1.15, r(7))).add(throwing), form.w.mod(KIND).mul(mix(0.5, 1, r(8))).add(form.w.div(KIND).floor().mul(KIND))));
      }).ElseIf(p.w.lessThan(v.w.mod(KIND)), () => {
        // Small drops are carried off by the wind. Big ones fall almost freely.
        const kind = v.w.div(KIND).floor();
        const isMist = kind.sub(MIST).abs().lessThan(0.5);
        const grip = select(isMist, mix(1.8, 3.4, hash(instanceIndex)), select(kind.greaterThan(0.5), select(kind.greaterThan(2.5), float(0.28), float(0.5)), mix(0.25, 1.5, hash(instanceIndex).pow(2)).div(this.look.drop))).mul(this.grip).toVar();
        const weight = select(isMist, float(1.6), float(9.81));
        const moved = v.xyz.add(this.wind.sub(v.xyz).mul(grip.mul(this.delta).min(1))).sub(vec3(0, weight.mul(this.delta), 0));
        v.assign(vec4(moved, v.w));
        p.assign(vec4(p.xyz.add(moved.mul(this.delta)), p.w.add(this.delta)));
      });
    })().compute(SPRAY_CAPACITY);

    this.mesh = new Mesh(createStreak(SPRAY_CAPACITY), createMaterial(place.toAttribute() as unknown as Node<'vec4'>, motion.toAttribute() as unknown as Node<'vec4'>, pattern, this.look));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
  }

  /** Throws `drops` drops from a box around a place. `scatter` is random speed, m/s. Later bursts wait for the next frame. */
  burst(at: Vector3, size: Vector3, speed: Vector3, scatter: number, seconds: number, drops: number, kind: SprayKind = DROPS): void {
    if (this.pending >= BURSTS || drops < 1) return;
    const i = this.pending++;
    (this.origin.array as Vector4[])[i].set(at.x, at.y, at.z, this.pendingDrops);
    (this.speed.array as Vector4[])[i].set(speed.x, speed.y, speed.z, scatter);
    (this.shape.array as Vector4[])[i].set(size.x, size.y, size.z, seconds + kind * KIND);
    this.pendingDrops += Math.round(drops);
  }

  update(renderer: WebGPURenderer, time: number, delta: number, wind: Vector3, capacity: number): void {
    const limit = Math.min(SPRAY_CAPACITY, Math.max(1, Math.round(capacity)));
    const drops = Math.min(this.pendingDrops, limit);
    this.limit.value = limit;
    this.next %= limit;
    this.cursor.value = this.next;
    this.spawned.value = drops;
    this.bursts.value = this.pending;
    this.delta.value = delta;
    this.seed.value = (this.seed.value + 1) % 4096;
    this.wind.value.copy(wind);
    this.grip.value = settings.num('foam.sprayWind') / 0.8;
    this.look.drop.value = settings.num('foam.sprayDropSize') / 4;
    this.look.streak.value = settings.num('foam.sprayStreak');
    this.next = (this.next + drops) % limit;
    this.count(time, drops, limit);
    this.pending = 0;
    this.pendingDrops = 0;
    this.mesh.geometry.instanceCount = limit;
    this.mesh.visible = this.live > 0;
    if (delta > 0 && (this.live > 0 || drops > 0)) renderer.compute(this.program);
  }

  private count(time: number, drops: number, limit: number): void {
    if (drops > 0) {
      this.history[this.historyAt] = time + 3;
      this.historyCount[this.historyAt] = drops;
      this.historyAt = (this.historyAt + 1) % this.history.length;
    }
    let live = 0;
    for (let i = 0; i < this.history.length; i++) if (this.history[i] > time) live += this.historyCount[i];
    this.live = Math.min(live, limit);
  }
}

const vectors = () => Array.from({ length: BURSTS }, () => new Vector4());

/** A flat strip from tail to nose. The material turns it to face you. */
export function createStreak(copies: number): InstancedBufferGeometry {
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3));
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.instanceCount = copies;
  return geometry;
}

function createMaterial(place: Node<'vec4'>, motion: Node<'vec4'>, pattern: Parameters<typeof texture>[0], look: { drop: Node<'float'>; streak: Node<'float'> }): MeshBasicNodeMaterial {
  const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  const life = motion.w.mod(KIND);
  const kind = motion.w.div(KIND).floor();
  const isWall = kind.greaterThan(2.5);
  const isSheet = kind.sub(SHEET).abs().lessThan(0.5).or(isWall);
  const isMist = kind.sub(MIST).abs().lessThan(0.5);
  const age = place.w.div(max(life, 0.001));
  const alive = place.w.lessThan(life);
  const corner = attribute<'vec3'>('position', 'vec3');
  const chance = hash(instanceIndex);
  material.positionNode = Fn(() => {
    const toEye = cameraPosition.sub(place.xyz);
    const distance = toEye.length();
    const speed = motion.xyz.length().max(0.01);
    const across = cross(motion.xyz, toEye).normalize();
    // Never thinner than about a pixel, or far spray would flicker.
    const width = select(isMist, mix(0.5, 1.1, chance).mul(age.mul(3.4).add(0.7)), select(isSheet, mix(0.1, 0.42, chance.pow(2)).mul(age.mul(1.8).add(0.45)).mul(select(isWall, float(4.5), float(1))), max(look.drop.mul(0.011).mul(chance.add(0.6)), distance.mul(0.0008)))).toVar();
    // Mist is a round puff, the others are drawn out along their flight.
    const long = select(isMist, width, select(isSheet, width.mul(1.6).add(speed.mul(0.15)), max(width, speed.mul(look.streak)))).toVar();
    const along = select(isMist, cross(toEye, across).normalize(), motion.xyz.div(speed));
    const point = place.xyz.add(along.mul(corner.y.sub(0.5)).mul(long)).add(across.mul(corner.x.mul(width)));
    return alive.select(point, vec3(0, -10_000, 0));
  })();
  // Light changes slowly from drop to drop, so it is worked out once per drop. Some hang in the shade of others.
  material.colorNode = varying(airborneLight(place.xyz as Node<'vec3'>).mul(select(kind.lessThan(0.5), float(0.8), mix(0.28, 0.95, hash(instanceIndex.add(uint(77)))))));
  const kindHere = varying(kind);
  const chanceHere = varying(chance);
  const isTorn = kindHere.lessThan(1.5).or(kindHere.greaterThan(2.5));
  material.opacityNode = Fn(() => {
    Discard(alive.not());
    const at = uv().sub(0.5).mul(2).toVar();
    const near = place.xyz.distance(cameraPosition).toVar();
    const alpha = float(0).toVar();
    If(kindHere.lessThan(0.5), () => {
      // A drop right in front of the eye would be a big white bar.
      alpha.assign(smoothstep(1, 0.2, at.x.abs()).mul(smoothstep(1, 0.55, age)).mul(smoothstep(1.5, 7, near)).mul(0.85));
    }).Else(() => {
      const torn = texture(pattern, uv().mul(select(isTorn, vec2(0.1, 0.09), vec2(0.16))).add(vec2(chanceHere, fract01(chanceHere.mul(37))))).depth(int(0)).level(int(1)).xyz;
      const round = smoothstep(1, 0.1, at.length());
      const sheet = round.mul(smoothstep(0.36, 0.7, torn.x.mul(0.85).add(torn.y.mul(0.5)).sub(age.mul(0.3)))).mul(smoothstep(1, 0.35, age)).mul(0.62);
      const mist = round.mul(round).mul(torn.y.mul(1.4).sub(0.2).max(0)).mul(smoothstep(0, 0.12, age)).mul(age.oneMinus().max(0).pow(1.5)).mul(0.085);
      alpha.assign(select(isTorn, sheet, mist).mul(smoothstep(0.8, 5, near)));
    });
    return alpha;
  })();
  floats(material, 0.35);
  // This layer lies over the finished mist. Far spray is behind most of that mist, so it adds its light and covers little.
  const away = varying(place.xyz.distance(cameraPosition));
  const seen = away.mul(night.haze).negate().exp().toVar();
  material.outputNode = vec4(output.xyz.mul(output.w).mul(seen), output.w.mul(seen).mul(smoothstep(240, 40, away).mul(0.9).add(0.1)));
  Object.assign(material, { blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor });
  return material;
}

const fract01 = (x: Node<'float'>) => x.fract();
