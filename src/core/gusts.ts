import { createRng } from './rng';

/** The gust picture has this many dots a side and repeats. */
export const GUST_DOTS = 256;
const HILLS = 32;
/** The second, finer set of gusts. No whole number, so the pattern takes very long to repeat. */
export const FINER = 2.7;
export const FINER_SHARE = 0.35;
/** Metres of a gust per second of its length, at the usual speed of the wind. */
export const GUST_SPEED = 22;

/** Soft hills from -1 to 1, on a tile that repeats. The graphics card reads the same list, so sea and boat feel the same gust. */
export const gustPicture = (() => {
  const random = createRng(7117);
  const hills = Float32Array.from({ length: HILLS * HILLS }, () => random() * 2 - 1);
  const out = new Float32Array(GUST_DOTS * GUST_DOTS);
  const ease = (t: number) => t * t * (3 - 2 * t);
  const step = HILLS / GUST_DOTS;
  for (let j = 0; j < GUST_DOTS; j++) for (let i = 0; i < GUST_DOTS; i++) {
    const x = i * step;
    const y = j * step;
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const at = (a: number, b: number) => hills[((y0 + b) % HILLS) * HILLS + ((x0 + a) % HILLS)];
    const u = ease(x - x0);
    const v = ease(y - y0);
    out[j * GUST_DOTS + i] = (at(0, 0) * (1 - u) + at(1, 0) * u) * (1 - v) + (at(0, 1) * (1 - u) + at(1, 1) * u) * v;
  }
  return out;
})();
/** One hill in tiles. */
export const HILL = 1 / HILLS;

function read(u: number, v: number): number {
  const x = (u - Math.floor(u)) * GUST_DOTS - 0.5;
  const y = (v - Math.floor(v)) * GUST_DOTS - 0.5;
  const i = Math.floor(x);
  const j = Math.floor(y);
  const fx = x - i;
  const fy = y - j;
  const at = (a: number, b: number) => gustPicture[((j + b + GUST_DOTS) % GUST_DOTS) * GUST_DOTS + ((i + a + GUST_DOTS) % GUST_DOTS)];
  return (at(0, 0) * (1 - fx) + at(1, 0) * fx) * (1 - fy) + (at(0, 1) * (1 - fx) + at(1, 1) * fx) * fy;
}

/** How strong the gust is, about -1 to 1. `u` runs along the wind, `v` across it, in tiles. */
export function gust(u: number, v: number): number {
  return read(u, v) * (1 - FINER_SHARE) + read(u * FINER + 0.37, v * FINER + 0.61) * FINER_SHARE;
}
