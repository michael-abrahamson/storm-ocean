import { Fn, If, int, smoothstep, texture, uniform, vec2 } from 'three/tsl';
import { DataTexture, HalfFloatType, LinearFilter, type Node, RedFormat, type Vector3, DataUtils } from 'three/webgpu';
import { landHeight, SHORE } from './terrain';

/** The shadow of the rock ends softly, because the moon is half a degree wide and the rock is rough, metres. */
const SOFT = 2.5;
/** A place looks this far towards the moon first, so a rock face does not shade itself. */
const STEP_OUT = 9;
const NOTHING = -100;

const { wide, tall, step } = SHORE;
const heights = new Float32Array(wide * tall);
const tops = new Float32Array(wide * tall);
const picture = new DataTexture(new Uint16Array(wide * tall).fill(DataUtils.toHalfFloat(NOTHING)), wide, tall, RedFormat, HalfFloatType);
picture.minFilter = picture.magFilter = LinearFilter;
const fall = uniform(0.3);
const wayX = uniform(0);
const wayZ = uniform(0);
let doneX = 9;
let doneY = 9;

/**
 * Works out how high the moon shadow of the land reaches over every place of the coast. The shadow is handed on from dot to
 * dot, away from the moon, and sinks a little at each step. Runs again only when the moon has moved.
 */
export function castMoonShadow(moon: Vector3): void {
  if (Math.abs(moon.x - doneX) + Math.abs(moon.y - doneY) < 1e-4) return;
  if (doneX === 9) for (let j = 0; j < tall; j++) for (let i = 0; i < wide; i++) heights[j * wide + i] = landHeight(SHORE.x + (i + 0.5) * step, SHORE.north + (j + 0.5) * step);
  doneX = moon.x;
  doneY = moon.y;
  const flat = Math.max(Math.hypot(moon.x, moon.z), 1e-4);
  const x = moon.x / flat;
  const north = -moon.z / flat;
  const sideways = Math.abs(x) >= Math.abs(north);
  const main = sideways ? x : north;
  const drop = (step / Math.abs(main)) * (Math.max(moon.y, 0.01) / flat);
  const lean = (sideways ? north : x) / Math.abs(main);
  const length = sideways ? wide : tall;
  const width = sideways ? tall : wide;
  const at = (a: number, b: number) => (sideways ? b * wide + a : a * wide + b);
  // Start at the side the moon stands on.
  const from = main > 0 ? length - 1 : 0;
  const go = main > 0 ? -1 : 1;
  for (let n = 0, a = from; n < length; n++, a += go) for (let b = 0; b < width; b++) {
    let top = heights[at(a, b)];
    if (n > 0) {
      const beside = Math.min(Math.max(b + lean, 0), width - 1.001);
      const k = Math.floor(beside);
      const f = beside - k;
      top = Math.max(top, tops[at(a - go, k)] * (1 - f) + tops[at(a - go, k + 1)] * f - drop);
    }
    tops[at(a, b)] = top;
  }
  const data = picture.image.data as unknown as Uint16Array;
  for (let i = 0; i < tops.length; i++) data[i] = DataUtils.toHalfFloat(Math.max(tops[i], NOTHING));
  picture.needsUpdate = true;
  fall.value = Math.max(moon.y, 0.01) / flat;
  wayX.value = moon.x / flat;
  wayZ.value = moon.z / flat;
}

/** 1 where the moon shines past the land, 0 in the shadow of the rock. */
export const pastLand = Fn(([place]: [Node<'vec3'>]) => {
  const open = place.x.mul(0).add(1).toVar();
  const out = place.xz.add(vec2(wayX, wayZ).mul(STEP_OUT)).toVar();
  const at = vec2(out.x.sub(SHORE.x).div(wide * step), out.y.negate().sub(SHORE.north).div(tall * step)).toVar();
  If(at.x.min(at.y).greaterThan(0).and(at.x.max(at.y).lessThan(1)), () => {
    open.assign(smoothstep(-SOFT, SOFT, place.y.add(fall.mul(STEP_OUT)).sub(texture(picture, at).level(int(0)).x)));
  });
  return open;
});
