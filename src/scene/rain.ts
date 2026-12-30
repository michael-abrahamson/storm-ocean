import { attribute, cameraPosition, cameraWorldMatrix, cross, float, Fn, fract, hash, If, instanceIndex, int, positionGeometry, positionWorld, smoothstep, texture, uniform, uv, varying, varyingProperty, vec2, vec3, vec4 } from 'three/tsl';
import { AdditiveBlending, DoubleSide, type Group, InstancedBufferAttribute, type InstancedBufferGeometry, Matrix4, Mesh, MeshBasicNodeMaterial, type Node, Vector3 } from 'three/webgpu';
import { floats } from '../image/depth';
import { isMesh } from '../core/lod';
import { mix } from '../core/math';
import { createRng } from '../core/rng';
import { SIGHT, type Weather } from '../core/weather';
import type { SeaMaps } from '../ocean/sea-maps';
import type { SeaSurface } from '../ocean/surface';
import { settings } from '../settings/store';
import { airborneLight, night } from './night';
import { createStreak } from './spray';

type Vec3 = Node<'vec3'>;

/** Rain falls in two boxes: a dense one round the camera, and a larger one round the boat, so you also see it come down on her and on the sea beside her. */
const NEAR_YOU = { box: 34, share: 0.55, near: 0.8, clear: 3.5 };
const ROUND_BOAT = { box: 52, share: 0.45, near: 6, clear: 16 };
/** The box round the boat stands this far above her waterline, metres. */
const BOAT_BOX_UP = 12;
/** Near the sea the wind is slower than at the mast. Drops take on this part of it. */
const CARRIED = 0.85;
/** The usual drop, millimetres. */
const DROP = 2;
/** Share of the drops a squall uses. Only the thunderstorm of the opening uses them all. */
const USUAL_SHARE = 1 / 3;
/** Metres from one sheet of rain to the next. */
const SHEETS = 34;
/** Solid parts that keep rain out, in the boat's own space: middle and half size of the hull and the wheelhouse. */
const ROOFS = [[[0, 0.6, 0], [11.6, 1.5, 3]], [[-4.2, 4.6, 0], [2.85, 2.35, 2.05]]] as const;

/** Rain in a box that moves along. A drop that leaves one side comes in at the other, so the pool never grows. */
export class Rain {
  readonly mesh: Mesh<InstancedBufferGeometry, MeshBasicNodeMaterial>;
  private readonly moved = uniform(new Vector3());
  private readonly motion = uniform(new Vector3(0, -8, 0));
  private readonly strength = uniform(0);
  private readonly shutter = uniform(0.02);
  private readonly wide = uniform(0.0012);
  private readonly sheets = uniform(0);
  private readonly swept = uniform(new Vector3());
  private readonly haze = uniform(0);
  private readonly most: number;

  constructor(maps: SeaMaps, private readonly where: 'you' | 'boat') {
    const { box: BOX, share, near, clear } = where === 'you' ? NEAR_YOU : ROUND_BOAT;
    this.most = Math.round(settings.num('rain.nearCount') * share);
    const middle = (where === 'you' ? cameraPosition : night.boat.add(vec3(0, BOAT_BOX_UP, 0))) as unknown as Vec3;
    const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide });
    material.fog = false;
    const shown = varyingProperty('float', 'vRainShown');
    material.positionNode = Fn(() => {
      const start = vec3(hash(instanceIndex), hash(instanceIndex.add(this.most)), hash(instanceIndex.add(this.most * 2))).mul(BOX);
      const place = start.add(this.moved).sub(middle).mod(BOX).sub(BOX / 2).toVar();
      const world = middle.add(place).toVar() as unknown as Vec3;
      const away = world.distance(cameraPosition).toVar();
      // Wind drives the rain in sheets: thick and thin waves that hurry past.
      const flat = world.xz.sub(this.swept.xz).add(vec2(world.y.mul(0.9), world.y.mul(-0.6))).toVar();
      const sheet = texture(maps.pattern, flat.div(SHEETS * 8)).depth(int(0)).level(int(3)).y.mul(0.6).add(texture(maps.pattern, flat.div(SHEETS * 2.7)).depth(int(0)).level(int(3)).y.mul(0.4));
      shown.assign(smoothstep(0.34, 0.66, sheet).mul(1.7).add(0.12).mul(this.sheets).add(this.sheets.oneMinus()).mul(dry(world, this.motion as unknown as Vec3)));
      // A drop close to the lens would be a white bar. Drops near the end of the box fade, so its walls never show.
      shown.mulAssign(smoothstep(near, clear, away).mul(away.mul(this.haze).negate().exp()).mul(smoothstep(BOX / 2, BOX / 2 - 6, place.abs().x.max(place.abs().z).max(place.abs().y))));
      const along = this.motion.mul(this.shutter);
      const across = cross(along, world.sub(cameraPosition)).normalize();
      const width = this.wide.max(away.mul(0.00055));
      return world.add(along.mul(positionGeometry.y.sub(0.5))).add(across.mul(positionGeometry.x.mul(width)));
    })();
    material.colorNode = varying(airborneLight(positionWorld as unknown as Vec3).mul(0.8));
    material.opacityNode = this.strength.mul(shown).mul(smoothstep(0, 0.25, uv().y).mul(smoothstep(1, 0.75, uv().y)));
    floats(material, 0);
    this.mesh = new Mesh(createStreak(this.most), material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
  }

  get drops(): number {
    return this.mesh.visible ? this.mesh.geometry.instanceCount : 0;
  }

  get capacity(): number {
    return this.most;
  }

  update(weather: Weather, delta: number): void {
    const size = settings.num('rain.dropSize') / DROP;
    // Bigger drops fall faster.
    const fall = settings.num('rain.fallSpeed') * Math.min(1.4, size ** 0.45);
    const motion = this.motion.value.set(weather.windX * weather.wind * CARRIED, -fall, weather.windZ * weather.wind * CARRIED);
    const moved = this.moved.value.addScaledVector(motion, delta);
    // Keep the numbers small, or the rain would lose precision after a while.
    const { box } = this.where === 'you' ? NEAR_YOU : ROUND_BOAT;
    moved.set(moved.x % box, moved.y % box, moved.z % box);
    const swept = this.swept.value;
    swept.x = (swept.x + motion.x * 0.8 * delta) % 100_000;
    swept.z = (swept.z + motion.z * 0.8 * delta) % 100_000;
    this.mesh.geometry.instanceCount = Math.max(1, Math.round(this.most * Math.min(1, weather.rain) * mix(USUAL_SHARE, 1, weather.thunderstorm)));
    this.mesh.visible = weather.rain > 0.004;
    this.strength.value = 0.2 + 0.2 * weather.rain + 0.35 * weather.thunderstorm;
    this.haze.value = SIGHT / weather.visibility;
    this.shutter.value = settings.num('rain.streak');
    this.wide.value = 0.0007 * settings.num('rain.dropSize');
    this.sheets.value = Math.min(1, weather.meanWind / 26);
  }
}

/** 0 where the hull or the roof of the wheelhouse keeps the rain off. `motion` is the way the rain falls. */
const dry = Fn(([place, motion]: [Vec3, Vec3]) => {
  const open = float(1).toVar();
  If(place.distance(night.boat).lessThan(20), () => {
    const at = (night.toBoat.mul(vec4(place, 1)) as unknown as Node<'vec4'>).xyz.toVar();
    const back = (night.toBoat.mul(vec4(motion.negate().normalize(), 0)) as unknown as Node<'vec4'>).xyz.toVar();
    const over = vec3(1).div(back.add(vec3(1e-4))).toVar();
    for (const [middle, half] of ROOFS) {
      const a = vec3(...middle).sub(at).mul(over).toVar();
      const b = vec3(...half).mul(over.abs()).toVar();
      const enter = a.sub(b).toVar();
      const leave = a.add(b).toVar();
      const first = enter.x.max(enter.y).max(enter.z);
      const last = leave.x.min(leave.y).min(leave.z);
      If(last.greaterThan(first).and(last.greaterThan(0)), () => { open.assign(0); });
    }
  });
  return open;
});

const SPOTS = 3200;
const BLOCKED_ABOVE = 7.4;
const GRID = 0.12;
const LONG = 26;
const WIDE = 8;
const SPLASH_SECONDS = 0.16;
const SPLASH_REACH = 110;
/** Crowns on the sea: how many, how far round the boat, and how long one lives. Water throws them higher than steel. */
const SEA_SPOTS = 9000;
const SEA_REACH = 28;
const SEA_SPLASH_SECONDS = 0.24;
/** A crown is never drawn smaller than this share of its distance, about two dots, or it would flicker. */
const SMALLEST = 0.0022;
/** Water that flies up catches light from all sides, so it shines more than the air around it. */
const GLINT = 3;

type Num = Node<'float'>;

/** Droplets that jump out of a hit and fall back, as a share of full brightness. `age` runs from 0 to 1. */
const crown = (age: Num, chance: Num): Num => {
  const at = vec2(uv().x.sub(0.5).mul(2), uv().y).toVar();
  const sum = float(0).toVar();
  for (let i = 0; i < 5; i++) {
    const luck = fract(chance.mul(17.3 + i * 31.7)).toVar();
    const side = luck.sub(0.5).mul(1.1).add((i - 2) * 0.28);
    const rise = fract(luck.mul(43.1)).mul(1.9).add(1.3);
    const x = age.mul(side);
    const y = age.mul(rise).sub(age.mul(age).mul(2.7));
    sum.addAssign(smoothstep(0.13, 0.03, at.sub(vec2(x, y)).mul(vec2(1, 1.4)).length()).mul(luck.mul(0.7).add(0.3)));
  }
  const foot = smoothstep(0.75, 0.2, at.x.abs().div(age.mul(0.8).add(0.2))).mul(smoothstep(0.12, 0, at.y)).mul(0.5);
  return sum.add(foot).min(1).mul(age.oneMinus()) as unknown as Num;
};

/** Tiny crowns of water where rain hits the boat. Each one sits on a real top surface and jumps to a new moment, never to a new object. */
export class DeckSplashes {
  readonly mesh: Mesh<InstancedBufferGeometry, MeshBasicNodeMaterial>;
  private readonly time = uniform(0);
  private readonly amount = uniform(0);
  private readonly haze = uniform(0);
  private readonly fromBoat = uniform(new Matrix4());

  constructor(boat: Group) {
    const geometry = createStreak(SPOTS);
    geometry.setAttribute('spot', new InstancedBufferAttribute(findSpots(boat), 3));
    const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending });
    material.fog = false;
    const beat = this.time.div(SPLASH_SECONDS).add(hash(instanceIndex).mul(31)).toVar();
    const turn = beat.floor();
    const age = varying(fract(beat));
    // Only some places are hit at any moment. The harder it rains, the more.
    const hit = varying(hash(instanceIndex.add(turn.mod(4096).mul(977).toUint())).lessThan(this.amount).select(float(1), float(0)));
    const chance = varying(hash(instanceIndex.add(turn.mod(4096).mul(131).toUint())));
    const away = varyingProperty('float', 'vDeckDropAway');
    const corner = attribute<'vec3'>('position', 'vec3');
    const right = cameraWorldMatrix.mul(vec4(1, 0, 0, 0)).xyz;
    const place = this.fromBoat.mul(vec4(attribute<'vec3'>('spot', 'vec3'), 1)).xyz.toVar();
    material.positionNode = Fn(() => {
      away.assign(place.distance(cameraPosition));
      const size = hash(instanceIndex.add(7)).mul(0.05).add(0.05).max(away.mul(SMALLEST));
      return hit.greaterThan(0.5).and(away.lessThan(SPLASH_REACH))
        .select(place.add(right.mul(corner.x.mul(size))).add(vec3(0, 1, 0).mul(corner.y.mul(size.mul(1.5)))), vec3(0, -10_000, 0));
    })();
    material.colorNode = varying(airborneLight(place as unknown as Vec3).mul(GLINT));
    material.opacityNode = Fn(() => crown(age, chance).mul(0.8).mul(away.mul(this.haze).negate().exp()))();
    floats(material, 0);
    this.mesh = new Mesh(geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
  }

  update(time: number, weather: Weather, boat: Matrix4): void {
    this.time.value = time % 5000;
    this.amount.value = Math.min(1, settings.num('rain.deckSplash') * weather.rain * 0.8);
    this.haze.value = SIGHT / weather.visibility;
    this.fromBoat.value.copy(boat);
    this.mesh.visible = this.amount.value > 0.004;
  }
}

/** Crowns where rain hits the sea round the boat. Each one rides on the moving water and jumps to a new place when it is over. */
export class SeaSplashes {
  readonly mesh: Mesh<InstancedBufferGeometry, MeshBasicNodeMaterial>;
  private readonly time = uniform(0);
  private readonly amount = uniform(0);
  private readonly haze = uniform(0);

  constructor(sea: SeaSurface) {
    const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending });
    material.fog = false;
    const beat = this.time.div(SEA_SPLASH_SECONDS).add(hash(instanceIndex).mul(31)).toVar();
    const turn = beat.floor().mod(4096).toVar();
    const age = varying(fract(beat));
    const luck = (n: number) => hash(instanceIndex.add(turn.mul(n).toUint()));
    const chance = varying(luck(131));
    const away = varyingProperty('float', 'vSeaDropAway');
    const light = varyingProperty('vec3', 'vSeaDropLight');
    const corner = attribute<'vec3'>('position', 'vec3');
    const right = cameraWorldMatrix.mul(vec4(1, 0, 0, 0)).xyz;
    material.positionNode = Fn(() => {
      const place = vec3(0, -10_000, 0).toVar();
      away.assign(0);
      light.assign(vec3(0));
      If(luck(977).lessThan(this.amount), () => {
        // A fixed place on the calm sea, so the crown stays behind when the boat sails on.
        const off = vec2(luck(389), luck(613)).mul(SEA_REACH * 2).sub(night.boat.xz).mod(SEA_REACH * 2).sub(SEA_REACH).toVar();
        const water = sea.placeAt(night.boat.xz.add(off) as unknown as Node<'vec2'>).xyz.toVar() as unknown as Vec3;
        away.assign(water.distance(cameraPosition));
        light.assign(airborneLight(water).mul(GLINT * 1.8).mul(smoothstep(SEA_REACH, SEA_REACH * 0.6, off.length())));
        const size = luck(211).mul(0.09).add(0.07).max(away.mul(SMALLEST)).toVar();
        place.assign(water.add(right.mul(corner.x.mul(size))).add(vec3(0, 1, 0).mul(corner.y.mul(size.mul(1.8)))));
      });
      return place;
    })();
    material.colorNode = light;
    material.opacityNode = Fn(() => crown(age as unknown as Num, chance as unknown as Num).mul(0.8).mul(away.mul(this.haze).negate().exp()))();
    floats(material, 0);
    this.mesh = new Mesh(createStreak(SEA_SPOTS), material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
  }

  update(time: number, weather: Weather): void {
    this.time.value = time % 5000;
    this.haze.value = SIGHT / weather.visibility;
    this.amount.value = Math.min(1, settings.num('rain.rings') * weather.rain * 0.8);
    this.mesh.visible = this.amount.value > 0.02;
  }
}

/** Random places on the highest flat surfaces of the boat, looked at from straight above. */
function findSpots(boat: Group): Float32Array {
  const nx = Math.round(LONG / GRID);
  const nz = Math.round(WIDE / GRID);
  const top = new Float32Array(nx * nz).fill(NaN);
  const p = [new Vector3(), new Vector3(), new Vector3()];
  boat.updateMatrixWorld(true);
  boat.traverse((child) => {
    if (!isMesh(child) || child.name !== 'solid') return;
    const { position } = child.geometry.attributes;
    const { index } = child.geometry;
    for (let i = 0; i < (index?.count ?? position.count); i += 3) {
      for (let k = 0; k < 3; k++) p[k].fromBufferAttribute(position, index ? index.getX(i + k) : i + k);
      const [a, b, c] = p;
      const area = (b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z);
      const long = Math.hypot((b.y - a.y) * (c.z - a.z) - (b.z - a.z) * (c.y - a.y), area, (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x));
      if (Math.abs(area) < 1e-6 || Math.abs(area) < long * 0.85) continue;
      const cell = (value: number, half: number, count: number) => Math.min(count - 1, Math.max(0, Math.round((value + half) / GRID)));
      for (let ix = cell(Math.min(a.x, b.x, c.x), LONG / 2, nx); ix <= cell(Math.max(a.x, b.x, c.x), LONG / 2, nx); ix++) for (let iz = cell(Math.min(a.z, b.z, c.z), WIDE / 2, nz); iz <= cell(Math.max(a.z, b.z, c.z), WIDE / 2, nz); iz++) {
        const x = ix * GRID - LONG / 2;
        const z = iz * GRID - WIDE / 2;
        const v = ((x - a.x) * (c.z - a.z) - (c.x - a.x) * (z - a.z)) / area;
        const w = ((b.x - a.x) * (z - a.z) - (x - a.x) * (b.z - a.z)) / area;
        if (v < 0 || w < 0 || v + w > 1) continue;
        const y = a.y + (b.y - a.y) * v + (c.y - a.y) * w;
        const n = iz * nx + ix;
        if (y < BLOCKED_ABOVE && !(top[n] >= y)) top[n] = y;
      }
    }
  });
  const found: number[] = [];
  for (let n = 0; n < top.length; n++) if (!Number.isNaN(top[n])) found.push(n);
  const random = createRng(61);
  const out = new Float32Array(SPOTS * 3);
  for (let i = 0; i < SPOTS && found.length > 0; i++) {
    const n = found[Math.floor(random() * found.length)];
    out.set([(n % nx) * GRID - LONG / 2 + (random() - 0.5) * GRID, top[n] + 0.005, Math.floor(n / nx) * GRID - WIDE / 2 + (random() - 0.5) * GRID], i * 3);
  }
  return out;
}
