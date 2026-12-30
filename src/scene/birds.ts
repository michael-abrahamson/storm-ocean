import { attribute, cameraPosition, Fn, If, normalWorld, positionGeometry, positionLocal, positionWorld } from 'three/tsl';
import { type BufferGeometry, DoubleSide, Euler, Group, InstancedBufferAttribute, Matrix4, MeshBasicNodeMaterial, type Node, Quaternion, Vector3 } from 'three/webgpu';
import { reportsMotion } from '../image/motion';
import { levelTint, LodInstances } from '../core/lod';
import { approach, clamp, RAD } from '../core/math';
import { createRng, smoothNoise } from '../core/rng';
import type { Weather } from '../core/weather';
import { settings } from '../settings/store';
import type { WaterPoint, Waves } from '../ocean/waves';
import type { CoastData } from './coast';
import { beamStrength, forLamps, moonGap, night } from './night';
import { edgeDistance, landHeight, shorePoints } from './terrain';

type Vec3 = Node<'vec3'>;

const MOST_GULLS = 40;
const MOST_FULMARS = 60;
const ONE = new Vector3(1, 1, 1);
const TURN = Math.PI * 2;
/** A bird that flies off is dropped from the picture this far away, in the dark. */
const GONE = 330;
const GULL_BEATS = 2.9;
/** Birds near the waves fly in slower wind than the mast feels. */
const LOW_WIND = 0.6;
/** Few birds stay out when it blows harder than this, m/s. */
const HARD_WIND = 27;
const BELLY = 0.075;

interface Bird {
  place: Vector3;
  velocity: Vector3;
  /** Wing beat place in its cycle, and how hard it flaps now, 0 to 1. */
  beat: number;
  effort: number;
  seed: number;
  home: Vector3;
  /** 0 to 1 while it is about, below 0 while it flies off or is away. */
  here: boolean;
  drawn: boolean;
}
export interface BirdModels { gull: readonly BufferGeometry[]; fulmar: readonly BufferGeometry[]; sitting: readonly BufferGeometry[] }

/** Two small groups with fixed pools: gulls that hang in the wind behind the lamps, fulmars that soar and sit at the cliff. They come and go. */
export class Birds {
  readonly group = new Group();
  shown = 0;
  gullsShown = 0;
  readonly capacity = MOST_GULLS + MOST_FULMARS * 2;
  private readonly gulls: Flock;
  private readonly fulmars: Flock;
  private readonly sitting: LodInstances;
  private readonly ledges: Matrix4[];
  private readonly at = new Vector3();
  private readonly changes = [0, 0];

  constructor(models: BirdModels, coast: CoastData, private readonly waves: Waves) {
    const random = createRng(55);
    // Homes are ways from the boat. The slider sets how far.
    this.gulls = new Flock(MOST_GULLS, models.gull, (i) => new Vector3(-0.35 - 0.8 * random(), 0.35 + 0.4 * random(), (i % 2 ? 1 : -1) * (0.35 + 0.75 * random())));
    const points = shorePoints(12).filter((p) => p.x > -480 && p.x < 260);
    this.fulmars = new Flock(MOST_FULMARS, models.fulmar, () => {
      const p = points[Math.floor(random() * points.length)];
      const out = 10 + 22 * random();
      return new Vector3(p.x + p.outX * out, 18 + 45 * random(), p.z + p.outZ * out);
    });
    this.ledges = findLedges(coast);
    this.sitting = new LodInstances(MOST_FULMARS, models.sitting.map((geometry) => ({ geometry, material: feathers(false) })));
    this.group.add(this.gulls.instances.group, this.fulmars.instances.group, this.sitting.group);
  }

  update(time: number, delta: number, boat: Vector3, forward: Vector3, eye: Vector3, weather: Weather): void {
    const count = Math.round(settings.num('birds.count'));
    const all = Math.round(settings.num('birds.fulmars'));
    const down = Math.round(all * settings.num('birds.onLedges'));
    const away = settings.num('birds.gullDistance') * 1.25;
    this.shown = this.gullsShown = this.gulls.update(time, delta, count, eye, weather, this.waves, settings.num('birds.gullSpeed'), GULL_BEATS, (bird, target) => {
      target.copy(boat).addScaledVector(forward, bird.home.x * away);
      target.x -= forward.z * bird.home.z * away;
      target.z += forward.x * bird.home.z * away;
      target.y = boat.y * 0.6 + bird.home.y * away;
    });
    this.shown += this.fulmars.update(time, delta, all - down, eye, weather, this.waves, settings.num('birds.fulmarSpeed'), settings.num('birds.flapRate'), (bird, target) => target.copy(bird.home));
    this.changes[0] = settings.num('birds.lodNear');
    this.changes[1] = settings.num('birds.lodFar');
    this.sitting.begin();
    for (let i = 0; i < Math.min(down, this.ledges.length); i++) {
      this.sitting.add(i, this.ledges[i], eye.distanceTo(this.at.setFromMatrixPosition(this.ledges[i])), this.changes);
      this.shown++;
    }
    this.sitting.end();
  }
}

class Flock {
  readonly instances: LodInstances;
  private readonly birds: Bird[];
  /** For each level: how far the arm and the hand of the wing lift, as arrows in the world. */
  private readonly wings: { arm: InstancedBufferAttribute; hand: InstancedBufferAttribute; step: InstancedBufferAttribute }[];
  private readonly changes = [0, 0];
  private readonly target = new Vector3();
  private readonly want = new Vector3();
  private readonly air = new Vector3();
  private readonly turn = new Quaternion();
  private readonly euler = new Euler(0, 0, 0, 'YZX');
  private readonly matrix = new Matrix4();
  private readonly water: WaterPoint = { height: 0, vx: 0, vy: 0, vz: 0 };
  private started = false;

  constructor(size: number, levels: readonly BufferGeometry[], home: (index: number) => Vector3) {
    this.birds = Array.from({ length: size }, (_, i) => ({ place: new Vector3(), velocity: new Vector3(), beat: i * 1.7, effort: 0, seed: 400 + i * 7, home: home(i), here: false, drawn: false }));
    this.wings = levels.map((geometry) => {
      const arm = new InstancedBufferAttribute(new Float32Array(size * 3), 3);
      const hand = new InstancedBufferAttribute(new Float32Array(size * 3), 3);
      geometry.setAttribute('arm', arm);
      geometry.setAttribute('hand', hand);
      const step = new InstancedBufferAttribute(new Float32Array(size * 3), 3);
      geometry.setAttribute('step', step);
      return { arm, hand, step };
    });
    this.instances = new LodInstances(size, levels.map((geometry) => ({ geometry, material: feathers(true) })));
  }

  /** Answers how many birds are drawn. */
  update(time: number, delta: number, count: number, eye: Vector3, weather: Weather, waves: Waves, speed: number, beats: number, aim: (bird: Bird, target: Vector3) => void): number {
    this.changes[0] = settings.num('birds.lodNear');
    this.changes[1] = settings.num('birds.lodFar');
    const glide = settings.num('birds.glide');
    const react = settings.num('birds.gustReact');
    this.instances.begin();
    let shown = 0;
    for (let i = 0; i < Math.min(count, this.birds.length); i++) {
      const bird = this.birds[i];
      aim(bird, this.target);
      // Each bird keeps its own hours: about for a minute or so, then away again. Hard wind sends most of them off.
      const mood = smoothNoise(bird.seed + 5, time / 47 + i * 0.37) - 0.5 * clamp((weather.meanWind - HARD_WIND) / 5, 0, 1);
      bird.here = mood > (bird.here ? -0.12 : 0.05);
      if (!this.started && bird.here) {
        bird.place.copy(this.target);
        bird.drawn = true;
      }
      const away = bird.place.distanceTo(this.target);
      if (bird.here && !bird.drawn) {
        // It comes up from down wind, out of the dark.
        bird.place.copy(this.target).addScaledVector(this.air.set(weather.windX, 0, weather.windZ), GONE * 0.8);
        bird.place.y += 14;
        bird.velocity.set(0, 0, 0);
        bird.drawn = true;
      } else if (!bird.here && away > GONE) bird.drawn = false;
      if (!bird.drawn) continue;
      if (!bird.here) {
        this.target.addScaledVector(this.air.set(weather.windX, 0, weather.windZ), GONE * 1.4);
        this.target.y += 40;
      }
      if (delta > 0) this.fly(bird, time, delta, weather, waves, speed, beats, glide, react);
      this.draw(bird, i, eye, weather, delta);
      shown++;
    }
    this.started = true;
    this.instances.end();
    for (const { arm, hand, step } of this.wings) arm.needsUpdate = hand.needsUpdate = step.needsUpdate = true;
    return shown;
  }

  private fly(bird: Bird, time: number, delta: number, weather: Weather, waves: Waves, speed: number, beats: number, glide: number, react: number): void {
    const { seed, place, velocity } = bird;
    // Each bird has its own slow wander, so no two paths match and none repeats.
    this.target.x += 9 * smoothNoise(seed, time / 5.3);
    this.target.y += 5 * smoothNoise(seed + 1, time / 3.7);
    this.target.z += 9 * smoothNoise(seed + 2, time / 6.1);
    this.want.copy(this.target).sub(place).multiplyScalar(0.55).clampLength(0, speed * 1.25);
    velocity.lerp(this.want, approach(1.5, delta));
    // The gust that crosses the sea throws the bird the moment it gets there.
    const gust = weather.gustRange * weather.gustAt(place.x, place.z) * react * 0.4;
    place.x += (velocity.x + weather.windX * gust) * delta;
    place.z += (velocity.z + weather.windZ * gust) * delta;
    place.y += (velocity.y + gust * 0.5 * smoothNoise(seed + 3, time)) * delta;
    const floor = Math.max(waves.sample(place.x, place.z, time, this.water).height, landHeight(place.x, -place.z)) + 1.5;
    if (place.y < floor) place.y += (floor - place.y) * approach(6, delta);
    // Flap when climbing or falling behind, and in short bursts now and then. Otherwise lock the wings and glide.
    const burst = smoothNoise(seed + 9, time / 1.9) > glide * 1.55 - 0.75 ? 0.75 : 0;
    const need = clamp(Math.max(velocity.y * 0.4 + this.want.length() / speed - 0.55, burst) - Math.abs(gust) * 0.05, 0, 1);
    bird.effort += (need - bird.effort) * approach(2.2, delta);
    bird.beat += delta * TURN * beats * (0.85 + 0.15 * bird.effort);
  }

  private draw(bird: Bird, index: number, eye: Vector3, weather: Weather, delta: number): void {
    // A bird points into the air it flies through, not along its path over the sea.
    const wind = weather.windAt(bird.place.x, bird.place.z) * LOW_WIND;
    this.air.set(bird.velocity.x - weather.windX * wind, bird.velocity.y, bird.velocity.z - weather.windZ * wind);
    const level = Math.hypot(this.air.x, this.air.z);
    const heading = Math.atan2(-this.air.z, this.air.x);
    const sideways = (bird.velocity.x * this.air.z - bird.velocity.z * this.air.x) / Math.max(level, 1);
    const rock = 0.16 * smoothNoise(bird.seed + 6, bird.beat / 6);
    this.euler.set(clamp(-sideways * 0.09, -0.9, 0.9) + rock, heading, clamp(this.air.y / Math.max(level, 1), -0.4, 0.4));
    this.matrix.compose(bird.place, this.turn.setFromEuler(this.euler), ONE);
    const used = this.instances.add(index, this.matrix, eye.distanceTo(bird.place), this.changes);
    // The hand of the wing follows a quarter beat behind the arm.
    const { arm, hand, step } = this.wings[used];
    const { slot } = this.instances;
    const lift = 0.1 + Math.sin(bird.beat) * 0.62 * bird.effort;
    const bend = -0.1 + Math.sin(bird.beat - 1.2) * 0.8 * bird.effort;
    const up = this.air.set(0, 1, 0).applyQuaternion(this.turn);
    arm.setXYZ(slot, up.x * lift, up.y * lift, up.z * lift);
    hand.setXYZ(slot, up.x * bend, up.y * bend, up.z * bend);
    step.setXYZ(slot, bird.velocity.x * delta, bird.velocity.y * delta, bird.velocity.z * delta);
  }
}

/** Feathers in their own colours, lit like everything else in the scene. */
function feathers(flies: boolean): MeshBasicNodeMaterial {
  const material = new MeshBasicNodeMaterial({ side: DoubleSide });
  if (flies) {
    // Wings run along z. The arm swings at the shoulder, the hand bends on from the wrist.
    const span = positionGeometry.z.abs();
    // positionLocal already stands at the place of this bird.
    material.positionNode = positionLocal.add(attribute<'vec3'>('arm', 'vec3').mul(span.sub(0.05).max(0))).add(attribute<'vec3'>('hand', 'vec3').mul(span.sub(0.3).max(0)));
  }
  const paint = attribute<'vec4'>('_part', 'vec4').xyz;
  const tint = levelTint();
  if (flies) reportsMotion(material, positionWorld.sub(attribute<'vec3'>('step', 'vec3')) as unknown as Vec3);
  material.colorNode = Fn(() => {
    const place = positionWorld.toVar() as unknown as Vec3;
    const toEye = cameraPosition.sub(place).normalize();
    const n = normalWorld.toVar();
    const normal = n.dot(toEye).lessThan(0).select(n.negate(), n).toVar() as unknown as Vec3;
    const lit = night.sky.mul(normal.y.mul(0.35).add(0.65)).toVar();
    // Thin wings let some light through from the other side.
    const add = (way: Vec3, light: Vec3) => { const c = normal.dot(way); lit.addAssign(light.mul(c.max(0).add(c.negate().max(0).mul(0.22)))); };
    add(night.sunWay as unknown as Vec3, night.sun.mul(moonGap(place)) as unknown as Vec3);
    forLamps(place, (way, strength) => add(way, night.lampColour.mul(strength) as unknown as Vec3));
    const beam = beamStrength(place).toVar();
    If(beam.greaterThan(0.00005), () => add(night.tower.sub(place).normalize() as unknown as Vec3, night.beamColour.mul(beam) as unknown as Vec3));
    return paint.mul(paint).mul(lit).mul(tint);
  })();
  return material;
}

/** Flat places in the real rock face, high above the surf, where a fulmar can sit. */
function findLedges(coast: CoastData): Matrix4[] {
  const random = createRng(77);
  const found: { x: number; y: number; z: number }[] = [];
  const p = [new Vector3(), new Vector3(), new Vector3()];
  const side = new Vector3();
  const face = new Vector3();
  for (const { min, max, levels } of coast.shapes) {
    const { position } = levels[0].attributes;
    const index = levels[0].index!;
    for (let i = 0; i < index.count; i += 3) {
      for (let k = 0; k < 3; k++) {
        const n = index.getX(i + k);
        p[k].set(min[0] + position.getX(n) * (max[0] - min[0]), min[1] + position.getY(n) * (max[1] - min[1]), min[2] + position.getZ(n) * (max[2] - min[2]));
      }
      face.subVectors(p[1], p[0]).cross(side.subVectors(p[2], p[0]));
      const area = face.length();
      if (area < 0.12 || face.y < area * 0.86) continue;
      const x = (p[0].x + p[1].x + p[2].x) / 3;
      const y = (p[0].y + p[1].y + p[2].y) / 3;
      const z = (p[0].z + p[1].z + p[2].z) / 3;
      if (y > 14 && y < 52 && edgeDistance(x, -z) > 1.2) found.push({ x, y, z });
    }
  }
  const turn = new Quaternion();
  const up = new Vector3(0, 1, 0);
  const places: Matrix4[] = [];
  for (let tries = 0; tries < 600 && places.length < MOST_FULMARS && found.length > 0; tries++) {
    const { x, y, z } = found[Math.floor(random() * found.length)];
    const at = new Vector3(x, y + BELLY, z);
    if (places.some((place) => side.setFromMatrixPosition(place).distanceTo(at) < 1.1)) continue;
    // They look out to sea, each its own way.
    places.push(new Matrix4().compose(at, turn.setFromAxisAngle(up, (-90 + (random() - 0.5) * 130) * RAD), ONE));
  }
  return places;
}
