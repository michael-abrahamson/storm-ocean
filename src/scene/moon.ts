import { float, Fn, fract, sin, smoothstep, uniform, vec2, vec3 } from 'three/tsl';
import { type Node, Vector3 } from 'three/webgpu';
import { RAD } from '../core/math';
import { night } from './night';

type Vec3 = Node<'vec3'>;

export const moon = {
  /** Cosine of half its width. */
  size: uniform(0.99999),
  bright: uniform(60),
  stars: uniform(0.3),
  /** Way to the east side and to the north of the moon, as we see it. */
  side: uniform(new Vector3(1, 0, 0)),
  up: uniform(new Vector3(0, 1, 0)),
};

/** The large dark plains of the near side: latitude and longitude of the middle, half size north-south and east-west in degrees, darkness. */
const PLAINS = [
  [33, -16, 17, 21, 0.9], [18, -57, 27, 17, 0.85], [28, 17, 11, 12, 1], [8.5, 31, 13, 15, 1], [-8, 51, 14, 9, 0.9], [17, 59, 7, 9, 1],
  [-15, 35, 7, 6, 0.8], [-24, -39, 7, 7, 1], [-21, -17, 11, 12, 0.85], [-10, -23, 7, 9, 0.7], [56, 0, 4, 32, 0.6], [7, -31, 9, 12, 0.6], [13, 3, 6, 6, 0.6],
] as const;
/** Young craters with bright rays: Tycho, Copernicus, Kepler. */
const BRIGHT = [[-43, -11, 9, 0.35], [10, -20, 5, 0.3], [8, -38, 4, 0.25]] as const;

const flat = (latitude: number, longitude: number) => [Math.cos(latitude * RAD) * Math.sin(longitude * RAD), Math.sin(latitude * RAD)] as const;

/** The face of the full moon, half a degree wide. Its light goes through the clouds in front of it. */
export const moonFace = Fn(([way]: [Vec3]) => {
  const toMoon = way.dot(night.moonWay).toVar();
  const radius = float(1).sub(moon.size.mul(moon.size)).sqrt();
  const at = vec2(way.dot(moon.side), way.dot(moon.up)).div(radius).toVar();
  const far = at.length();
  const edge = far.fwidth().clamp(0.001, 0.4);
  const bright = float(1).toVar();
  for (const [latitude, longitude, tall, wide, dark] of PLAINS) {
    const [x, y] = flat(latitude, longitude);
    const off = at.sub(vec2(x, y)).div(vec2(Math.sin(wide * RAD) * Math.cos(longitude * RAD) ** 0.7, Math.sin(tall * RAD))).length();
    bright.mulAssign(smoothstep(0.75, 1.2, off).oneMinus().mul(0.46 * dark).oneMinus());
  }
  for (const [latitude, longitude, size, more] of BRIGHT) {
    const [x, y] = flat(latitude, longitude);
    bright.addAssign(at.sub(vec2(x, y)).length().div(-Math.sin(size * RAD)).exp().mul(more));
  }
  const shape = smoothstep(float(1).add(edge), float(1).sub(edge), far).mul(toMoon.greaterThan(0).select(float(1), float(0)));
  return night.moon.mul(shape.mul(bright.max(0.4)).mul(moon.bright));
});

/** A few stars in the open gaps. Next to a full moon only the bright ones show. */
export const stars = Fn(([way]: [Vec3]) => {
  const grid = way.mul(190).toVar();
  const cell = grid.floor().toVar();
  const chance = fract(sin(cell.dot(vec3(12.99, 78.23, 37.72))).mul(43758.5)).toVar();
  const place = vec3(fract(chance.mul(9173)), fract(chance.mul(5171)), fract(chance.mul(3319))).mul(0.5).add(0.25);
  // Every star stands on the sky, in the direction of its place in the grid.
  const far = way.sub(cell.add(place).normalize()).length().mul(190);
  const size = smoothstep(0.9965, 1, chance);
  return vec3(0.9, 0.95, 1).mul(smoothstep(0.13, 0.02, far)).mul(size.mul(size).mul(0.9).add(0.1)).mul(chance.greaterThan(0.9965).select(float(1), float(0))).mul(moon.stars).mul(0.35).mul(smoothstep(0.05, 0.4, way.y));
});
