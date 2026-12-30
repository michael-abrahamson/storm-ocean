import { atan, cameraPosition, float, Fn, If, int, Loop, min, mix, select, smoothstep, texture, uniform, uniformArray, vec2, vec3, vec4 } from 'three/tsl';
import { DataArrayTexture, DataTexture, FloatType, LinearFilter, Matrix4, type Node, RedFormat, RepeatWrapping, Vector3, Vector4 } from 'three/webgpu';
import { RAD } from '../core/math';
import parts from './boat-parts.json';
import { SHADE_TILE } from './cloud-code';
import { pastLand } from './moon-shade';

/**
 * All light of the night in one place: moon, sky, deck lamps and lighthouse beams. Water, boat, land and spray ask the same
 * functions, so a lamp that lights the deck also lights the wave beside it.
 * Strengths are the brightness of a white surface that faces the light.
 */
export const night = {
  /** 1 in the plain grey daylight, 0 at night. */
  day: uniform(0),
  moonWay: uniform(new Vector3(0, 1, 0)),
  moon: uniform(new Vector3()),
  /** The moon at night or the sun in the grey daylight, for things that do all their own light. */
  sunWay: uniform(new Vector3(0, 1, 0)),
  sun: uniform(new Vector3()),
  /** Even light from the whole sky. */
  sky: uniform(new Vector3()),
  /** Share of the moonlight that gets through the rain of a squall. */
  moonRain: uniform(1),
  skyLevel: uniform(1),
  /** How dark the shadows of the clouds are, 0 to 1. */
  cloudShade: uniform(1),
  /** How dark the moon shadows of things are, 0 to 1. */
  shadowDark: uniform(1),
  /** How dark corners and hollows are. 1 is as baked. */
  corners: uniform(1),
  haze: uniform(0.002),
  lampColour: uniform(new Vector3(1, 0.6, 0.27)),
  lampPower: uniform(0),
  boat: uniform(new Vector3()),
  /** From the world to the boat's own space. */
  toBoat: uniform(new Matrix4()),
  signalPower: uniform(0),
  tower: uniform(new Vector3()),
  /** Turn of the first beam, step between beams, number of beams, strength. */
  beam: uniform(new Vector4()),
  beamColour: uniform(new Vector3(1, 0.97, 0.9)),
  /** Half width of a beam, radians. */
  beamHalf: uniform(0.013),
  /** Upper and lower edge of a beam, radians above level. */
  beamTop: uniform(0.05),
  beamBottom: uniform(-0.157),
  /** 1 when land and boat block the beams. */
  beamBlocked: uniform(1),
};

/** The ten work lamps as they stand on the boat model: place, then the way they point. x is forward, y is up. */
const LAMPS = parts.lamps;
/** Small lights every boat must show: place, reach of light in front (1), behind (-1) or both sides (0), side (z), colour. */
const SIGNALS = [
  { at: [-3.45, 7.58, -2.12], way: [0.38, -0.92], colour: [1, 0.03, 0.02] },
  { at: [-3.45, 7.58, 2.12], way: [0.38, 0.92], colour: [0.02, 1, 0.3] },
  { at: [4.15, 11.55, 0], way: [1, 0], colour: [1, 0.86, 0.66] },
  { at: [-12.2, 5.17, 0], way: [-1, 0], colour: [1, 0.86, 0.66] },
] as const;
const SIGNAL_STRENGTH = 2.5 / (4 * Math.PI ** 2);
const SIGNAL_REACH = 30;
/** A lamp of about 150 watts of light, from the approved picture. */
const LAMP_STRENGTH = 150 / (4 * Math.PI ** 2);
const LAMP_REACH = 70;
/** Lit rain shows up to this far from the boat, metres, and with this many looks for each lamp. */
const LAMP_AIR_REACH = 45;
const LAMP_LOOKS = 5;
const LAMP_CONE = [0.216, 0.6] as const;

const lampAt = uniformArray(LAMPS.map(() => new Vector4()), 'vec4');
const lampWay = uniformArray(LAMPS.map(() => new Vector4()), 'vec4');
const signalAt = uniformArray(SIGNALS.map(() => new Vector4()), 'vec4');
const signalColour = uniformArray(SIGNALS.map(({ colour }) => new Vector4(...colour, 0)), 'vec4');
const signalWay = uniformArray(SIGNALS.map(({ way }) => new Vector4(way[0], 0, way[1], 0)), 'vec4');
const turned = new Vector3();

/** Dots along one side of the picture that says what one lamp can see. */
const OPEN_SIZE = 128;
/** Which directions each lamp can see past the boat itself. Made by tools/boat-model.mjs. */
const lampOpen = new DataArrayTexture(new Uint8Array(OPEN_SIZE * OPEN_SIZE * LAMPS.length).fill(255), OPEN_SIZE, OPEN_SIZE, LAMPS.length);
lampOpen.format = RedFormat;
lampOpen.minFilter = lampOpen.magFilter = LinearFilter;
lampOpen.needsUpdate = true;

export function setLampShadows(data: ArrayBuffer): void {
  (lampOpen.image.data as Uint8Array).set(new Uint8Array(data));
  lampOpen.needsUpdate = true;
}

/** Moves the lamps with the boat. */
export function moveLamps(boat: Matrix4): void {
  LAMPS.forEach(([x, y, z, wx, wy, wz], i) => {
    turned.set(x, y, z).applyMatrix4(boat);
    (lampAt.array as Vector4[])[i].set(turned.x, turned.y, turned.z, 0);
    turned.set(wx, wy, wz).transformDirection(boat);
    (lampWay.array as Vector4[])[i].set(turned.x, turned.y, turned.z, 0);
  });
  SIGNALS.forEach(({ at }, i) => {
    turned.set(at[0], at[1], at[2]).applyMatrix4(boat);
    (signalAt.array as Vector4[])[i].set(turned.x, turned.y, turned.z, 0);
  });
  night.boat.value.setFromMatrixPosition(boat);
  night.toBoat.value.copy(boat).invert();
}

/** Lamp light that has already fallen on a still part of the boat, for the mirror picture. Colour and power come later. */
export function lampLightOnBoat(p: Vector3, n: Vector3): number {
  let sum = 0;
  for (const [x, y, z, wx, wy, wz] of LAMPS) {
    turned.set(x, y, z).sub(p);
    const far = Math.max(turned.lengthSq(), 0.09);
    turned.divideScalar(Math.sqrt(far));
    const t = Math.min(1, Math.max(0, (-(turned.x * wx + turned.y * wy + turned.z * wz) / Math.hypot(wx, wy, wz) - LAMP_CONE[0]) / (LAMP_CONE[1] - LAMP_CONE[0])));
    sum += (Math.max(0, turned.dot(n)) * t * t * (3 - 2 * t) * LAMP_STRENGTH) / far;
  }
  return sum;
}

type Vec3 = Node<'vec3'>;
type Num = Node<'float'>;

const blankList = new DataArrayTexture(new Uint8Array(12), 1, 1, 3);
const blank = new DataTexture(new Uint8Array(4), 1, 1);

/** The pictures that clouds.ts draws. Every sky, shadow and mirror in the scene reads these two. */
export const sky = {
  picture: texture(blankList),
  /** Share of moonlight that reaches the sea. */
  shade: texture(blank),
  before: uniform(0, 'int'),
  after: uniform(0, 'int'),
  blend: uniform(1),
  /** Lightning now, 0 to about 1. */
  flash: uniform(0),
};
export const FLASH_LIGHT = vec3(0.62, 0.7, 0.85);

/** Colour of the sky without the moon's face, and how much you see through the clouds. A higher `blur` gives a softer picture. */
export function skySeen(way: Vec3, blur: Num | number = 0): Node<'vec4'> {
  const at = skyPlace(way).toVar();
  return skyLit(skyRead(at, typeof blur === 'number' ? float(blur) : blur));
}

const skyPlace = (way: Vec3) => vec2(atan(way.x, way.z).div(Math.PI * 2).add(0.5), way.y.clamp(0, 1).asin().div(Math.PI / 2).sqrt());

function skyRead(at: Node<'vec2'>, blur: Num): Node<'vec4'> {
  const read = (layer: typeof sky.before) => (sky.picture.sample(at) as unknown as typeof sky.picture).depth(layer).level(blur);
  return mix(read(sky.before), read(sky.after), sky.blend) as unknown as Node<'vec4'>;
}

function skyLit(share: Node<'vec4'>): Node<'vec4'> {
  const part = share.toVar();
  const colour = night.moon.mul(part.x).add(vec3(0.0042, 0.0046, 0.005).mul(night.skyLevel).mul(part.y)).add(FLASH_LIGHT.mul(sky.flash).mul(part.z));
  return vec4(mix(colour, vec3(0.62, 0.64, 0.66), night.day), part.w) as unknown as Node<'vec4'>;
}

/** The sky as wet steel, glass and water show it: a little blurred. */
export const skyColour = (way: Vec3, blur: Num | number = 3): Vec3 => skySeen(way, blur).xyz as unknown as Vec3;

/** Colour of the far air when you look this way: the soft light of the low sky there. */
export function airColour(way: Vec3): Vec3 {
  // Four soft looks close together. One look at so small a picture shows its square dots.
  const at = skyPlace(vec3(way.x, way.y.max(0.12), way.z).normalize() as unknown as Vec3).toVar();
  const near = (x: number, y: number) => skyRead(at.add(vec2(x / 32, y / 8)) as unknown as Node<'vec2'>, float(6) as unknown as Num);
  const soft = near(-0.9, -0.4).add(near(0.4, -0.9)).add(near(0.9, 0.4)).add(near(-0.4, 0.9)).div(4);
  return skyLit(soft as unknown as Node<'vec4'>).xyz.mul(mix(float(0.8), 1, night.day)) as unknown as Vec3;
}

/** Share of the moonlight that comes through the clouds and past the cliff to this place, 0 to 1. */
export const moonGap = Fn(([place]: [Vec3]) => {
  const at = place.xz.sub(night.moonWay.xz.div(night.moonWay.y.max(0.05)).mul(place.y.max(0))).toVar();
  const share = (sky.shade.sample(at.div(SHADE_TILE)) as unknown as typeof sky.shade).level(int(0)).x;
  const clouds = mix(float(1), mix(share.mul(night.moonRain), 0.4, smoothstep(9000, 11_500, at.distance(cameraPosition.xz))), night.cloudShade);
  return mix(clouds.mul(mix(float(1), pastLand(place), night.shadowDark)), 1, night.day);
});

/** 1 where lamp `i` can see past the boat in this world direction, 0 where the boat is in the way. */
function past(way: Vec3, i: Node<'int'>): Num {
  const d = (night.toBoat.mul(vec4(way, 0)) as unknown as Node<'vec4'>).xyz.toVar();
  const flat = d.xz.div(d.x.abs().add(d.y.abs()).add(d.z.abs())).toVar();
  const side = vec2(select(flat.x.lessThan(0), float(-1), float(1)), select(flat.y.lessThan(0), float(-1), float(1)));
  const place = select(d.y.lessThan(0), flat.yx.abs().oneMinus().mul(side), flat);
  return texture(lampOpen, place.mul(0.5).add(0.5)).depth(i).level(int(0)).x as unknown as Num;
}

/**
 * Calls `each` for every lamp near enough, with the way to it and its strength there. Use inside Fn.
 * With `shaded`, the boat throws its shadow. The boat itself does not need this: its shadows are baked.
 */
export function forLamps(place: Vec3, each: (way: Vec3, strength: Num) => void, shaded = false): void {
  If(night.lampPower.greaterThan(0).and(place.distance(night.boat).lessThan(LAMP_REACH)), () => {
    Loop(LAMPS.length, ({ i }) => {
      const to = (lampAt.element(i) as unknown as Node<'vec4'>).xyz.sub(place).toVar();
      const square = to.dot(to).max(0.09).toVar();
      const way = to.div(square.sqrt()).toVar();
      const cone = smoothstep(LAMP_CONE[0], LAMP_CONE[1], way.dot((lampWay.element(i) as unknown as Node<'vec4'>).xyz).negate()).toVar();
      If(cone.greaterThan(0), () => {
        if (shaded) cone.mulAssign(past(way.negate() as unknown as Vec3, i as unknown as Node<'int'>));
        each(way as unknown as Vec3, cone.mul(LAMP_STRENGTH).div(square).mul(night.lampPower).toVar() as Num);
      });
    });
  });
}

/**
 * Rain and mist lit by the deck lamps, along the view from the eye up to `far`. Every lamp gets a few looks, crowded where the
 * view passes closest to it, because its light is strongest there. `forward` says how much light the drops send to the eye.
 */
export function lampsInAir(way: Vec3, far: Num, jitter: Num, forward: (cos: Num) => Num): Num {
  const sum = float(0).toVar();
  const from = night.boat.sub(cameraPosition).toVar();
  const nearest = from.sub(way.mul(from.dot(way).clamp(0, far))).length();
  If(night.lampPower.greaterThan(0).and(nearest.lessThan(LAMP_AIR_REACH)), () => {
    Loop(LAMPS.length, ({ i }) => {
      const to = (lampAt.element(i) as unknown as Node<'vec4'>).xyz.sub(cameraPosition).toVar();
      const closest = to.dot(way).toVar();
      const miss = to.sub(way.mul(closest)).length().max(0.12).toVar();
      const a = closest.negate().div(miss).atan().toVar();
      // Kept before the inner loop, which reuses the name of the counter.
      const lamp = int(i).toVar();
      const points = (lampWay.element(i) as unknown as Node<'vec4'>).xyz.toVar();
      const part = far.sub(closest).div(miss).atan().sub(a).div(LAMP_LOOKS).toVar();
      Loop({ start: int(0), end: int(LAMP_LOOKS), type: 'int', condition: '<' }, ({ i: n }) => {
        const s = a.add(part.mul(float(n).add(jitter.add(float(lamp).mul(0.618)).fract()))).tan().mul(miss).add(closest);
        const out = way.mul(s).sub(to).normalize().toVar();
        const cone = smoothstep(LAMP_CONE[0], LAMP_CONE[1], out.dot(points)).toVar();
        If(cone.greaterThan(0), () => {
          cone.mulAssign(past(out as unknown as Vec3, lamp as unknown as Node<'int'>));
          sum.addAssign(cone.mul(forward(out.dot(way).negate() as unknown as Num)).mul(part).div(miss));
        });
      });
    });
  });
  return sum.mul(LAMP_STRENGTH).mul(night.lampPower) as unknown as Num;
}

/** Calls `each` for the red, green and white signal lights, with the way to each and its coloured light. */
export function forSignals(place: Vec3, each: (way: Vec3, light: Vec3) => void): void {
  If(night.signalPower.greaterThan(0).and(place.distance(night.boat).lessThan(SIGNAL_REACH)), () => {
    Loop(SIGNALS.length, ({ i }) => {
      const to = (signalAt.element(i) as unknown as Node<'vec4'>).xyz.sub(place).toVar();
      const square = to.dot(to).max(0.04).toVar();
      const way = to.div(square.sqrt()).toVar();
      const out = (night.toBoat.mul(vec4(way.negate(), 0)) as unknown as Node<'vec4'>).xyz;
      const sector = smoothstep(-0.15, 0.15, out.dot((signalWay.element(i) as unknown as Node<'vec4'>).xyz));
      each(way as unknown as Vec3, (signalColour.element(i) as unknown as Node<'vec4'>).xyz.mul(sector.mul(SIGNAL_STRENGTH).mul(night.signalPower).div(square)).toVar() as unknown as Vec3);
    });
  });
}

/** Directions round the lamp, and heights from 12 degrees down to 6 degrees up. */
const ROUND = 1024;
const RISES = 48;
const LOWEST = -12 * RAD;
const HIGHEST = 6 * RAD;
const landFar = new DataTexture(new Float32Array(ROUND * RISES).fill(1e5), ROUND, RISES, RedFormat, FloatType);
landFar.wrapS = RepeatWrapping;
landFar.minFilter = landFar.magFilter = LinearFilter;

/** Works out once how far each ray of the lamp gets before it meets land. */
export function castLandShadow(lamp: Vector3, height: (x: number, north: number) => number): void {
  const far = landFar.image.data as Float32Array;
  far.fill(1e5);
  for (let i = 0; i < ROUND; i++) {
    const angle = ((i + 0.5) / ROUND) * Math.PI * 2;
    let blocked = 0;
    for (let r = 14; r < 1500 && blocked < RISES; r += 2.5 + r * 0.012) {
      const rise = Math.atan((height(lamp.x + Math.cos(angle) * r, -(lamp.z + Math.sin(angle) * r)) - lamp.y) / r);
      const upTo = Math.min(RISES, Math.floor(((rise - LOWEST) / (HIGHEST - LOWEST)) * RISES));
      for (; blocked < upTo; blocked++) far[blocked * ROUND + i] = r;
    }
  }
  landFar.needsUpdate = true;
}

/** 1 where the lamp sees this place, 0 behind land. `from` is counted from the lamp. */
export const landShadow = Fn(([from]: [Vec3]) => {
  const flat = from.xz.length().max(0.1).toVar();
  const rise = from.y.div(flat).atan();
  const first = texture(landFar, vec2(atan(from.z, from.x).div(Math.PI * 2), rise.sub(LOWEST).div(HIGHEST - LOWEST).clamp(0.01, 0.99))).level(int(0)).x;
  return mix(float(1), smoothstep(first.mul(1.05).add(16), first.mul(1.02).add(7), flat), night.beamBlocked);
});

/** Solid blocks of the boat that stop a beam: hull, wheelhouse and mast. Middle and half size in the boat's own space. */
const BLOCKS = [[[0, 0.1, 0], [11.6, 1.4, 3.1]], [[-4.2, 4.2, 0], [2.8, 2.7, 2]], [[4.15, 7, 0], [0.16, 4.6, 0.16]]] as const;

/** 0 where the boat stands between this place and a far light. `to` points at the light. */
const behindBoat = Fn(([place, to]: [Vec3, Vec3]) => {
  const open = float(1).toVar();
  const away = place.sub(night.boat).toVar();
  const near = away.dot(to).negate().toVar();
  // Only places behind the boat and close to the line from the lamp can be in its shadow.
  If(near.greaterThan(-14).and(away.dot(away).sub(near.mul(near)).lessThan(300)), () => {
    const start = (night.toBoat.mul(vec4(place, 1)) as unknown as Node<'vec4'>).xyz.toVar();
    const way = (night.toBoat.mul(vec4(to, 0)) as unknown as Node<'vec4'>).xyz.toVar();
    const over = vec3(1).div(way.abs().max(1e-4).mul(way.sign())).toVar();
    for (const [middle, half] of BLOCKS) {
      const a = vec3(...middle).sub(start).mul(over).toVar();
      const b = vec3(...half).mul(over.abs()).toVar();
      const enter = a.sub(b).toVar();
      const leave = a.add(b).toVar();
      const first = enter.x.max(enter.y).max(enter.z);
      const last = leave.x.min(leave.y).min(leave.z);
      // A place on the block itself must not shade itself.
      If(last.greaterThan(first).and(first.greaterThan(0.25)), () => { open.assign(0); });
    }
  });
  return open;
});

/** 0 behind the boat, seen from the lighthouse. */
export const boatShadow = (place: Vec3): Num => mix(float(1), behindBoat(place, night.tower.sub(place).normalize() as unknown as Vec3), night.beamBlocked) as unknown as Num;

/** Moonlight on the water: past the clouds, the cliff and the boat. */
export const moonOnWater = (place: Vec3): Num => moonGap(place).mul(mix(float(1), behindBoat(place, night.moonWay as unknown as Vec3), night.shadowDark)) as unknown as Num;

/** Strength of the lighthouse beam that passes this place now. */
export const beamStrength = Fn(([place]: [Vec3]) => {
  const to = place.sub(night.tower).toVar();
  const flat = to.xz.length().max(1).toVar();
  const { x: turn, y: step, z: count, w: power } = night.beam;
  const whole = float(Math.PI * 2);
  const angle = atan(to.z, to.x).add(turn).mod(whole).toVar();
  const nearest = angle.div(step).round().clamp(0, count.sub(1));
  const off = min(angle.sub(nearest.mul(step)).abs(), whole.sub(angle)).div(night.beamHalf).toVar();
  const rise = atan(to.y, flat).toVar();
  const tall = smoothstep(night.beamBottom, night.beamBottom.add(0.06), rise).mul(smoothstep(night.beamTop, night.beamTop.sub(0.03), rise));
  const light = off.mul(off).mul(-1.4).exp().mul(tall).toVar();
  If(light.greaterThan(0.002), () => {
    light.mulAssign(landShadow(to).mul(boatShadow(place)));
    light.mulAssign(power.mul(flat.mul(night.haze).mul(-0.6).exp()).div(flat.mul(flat).max(2500)));
  }).Else(() => { light.assign(0); });
  return light;
});

/** Light on something small and white in the air, such as spray. It brightens when the light is behind it. */
export const airborneLight = Fn(([place]: [Vec3]) => {
  const look = place.sub(cameraPosition).normalize().toVar();
  const forward = (way: Vec3) => look.dot(way).mul(0.5).add(0.5).pow(4).mul(1.6).add(0.35);
  const sum = night.sky.add(night.moon.mul(moonGap(place)).mul(forward(night.moonWay as unknown as Vec3))).toVar();
  forLamps(place, (way, strength) => sum.addAssign(night.lampColour.mul(strength).mul(forward(way)) as Vec3));
  forSignals(place, (way, light) => sum.addAssign(light.mul(forward(way)) as Vec3));
  const way = night.tower.sub(place).normalize();
  sum.addAssign(night.beamColour.mul(beamStrength(place)).mul(forward(way as unknown as Vec3)));
  return select(night.day.greaterThan(0.5), vec3(0.75), sum);
});
