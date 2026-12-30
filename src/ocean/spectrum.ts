import { GRAVITY, RAD } from '../core/math';
import { createRng } from '../core/rng';

/** Dots along one side of a wave layer. */
export const GRID = 256;
const TWO_PI = Math.PI * 2;
/** Where the short-wave tail starts, counted in peak speeds. Brings the steepness near the 0.156 measured at sea in 30 m/s wind. */
const TAIL = 3.9;

/**
 * Width of each square wave layer, metres. No width divides into another, so the pattern does not line up.
 * The widest is 1913 m, not about 1000 as in the brief: the storm waves are 260 m long, and only four of
 * them would fit in 1000 m, which shows as a repeat from above.
 */
export const LAYER_SIZE = [1913, 317, 53, 11.3] as const;
export const LAYERS = LAYER_SIZE.length;
/** Each layer holds the waves between two lengths, so no wave is counted twice. */
const LONGEST = [Infinity, 48, 8, 1.35] as const;
const SHORTEST = [48, 8, 1.35, 0.2] as const;
/** Sideways movement of each layer. The smallest ripples move half as far, or they would fold through each other. */
export const SIDEWAYS = [1, 1, 1, 0.5] as const;

/**
 * The biggest wave of the opening. Its top reaches `crest` metres above calm water at this place and time.
 * The shape is the most likely shape of an extreme wave in this very sea (the NewWave method), so it is
 * steep and rare, but real.
 */
export const MEETING = { x: -92, z: -1, time: 816, crest: 8 };

export interface SeaRecipe {
  /** Storm waves. Direction is where they come from, compass degrees. */
  period: number;
  direction: number;
  spread: number;
  peakFactor: number;
  swellPeriod: number;
  swellDirection: number;
  /** 1 is true speed. */
  speed: number;
  seed: number;
  /** Wave heights at the opening, for sizing the big wave. */
  openingStorm: number;
  openingSwell: number;
  /** How high the top of the opening wave reaches, metres above calm water. */
  openingTop?: number;
}

/** How fast a wave goes through its cycle in deep water, radians a second. */
export const cycleSpeed = (k: number) => Math.sqrt(GRAVITY * k);

/** Wave number of a place in the grid: 0 to 127 go up, 128 to 255 are the negative ones. */
export const signed = (i: number) => (i < GRID / 2 ? i : i - GRID);

/**
 * Starting size and phase of every wave, for a storm sea and a swell that are both exactly 1 m high
 * (significant height). Four numbers per wave: storm real, storm imaginary, swell real, swell imaginary.
 */
export function createSpectrum(recipe: SeaRecipe): Float32Array {
  const out = new Float32Array(LAYERS * GRID * GRID * 4);
  fill(out, 0, system(recipe.period, recipe.peakFactor, recipe.direction, recipe.spread, 2, Infinity), recipe.seed * 2 + 1);
  // The swell came from far away: it keeps its long waves only and runs in a narrow band.
  fill(out, 2, system(recipe.swellPeriod, 6, recipe.swellDirection, recipe.spread * 0.5, 2, 2.2), recipe.seed * 2 + 2);
  addBigWave(out, recipe);
  return out;
}

type Energy = (kx: number, kz: number, k: number) => number;

/** Energy for each wave number: a JONSWAP sea with a direction fan that widens for short waves. */
function system(period: number, peak: number, from: number, spread: number, narrow: number, cut: number): Energy {
  const middle = TWO_PI / period;
  const towardsX = -Math.sin(from * RAD);
  const towardsZ = Math.cos(from * RAD);
  const sharpest = Math.max(1, narrow * (2 / (spread * RAD) ** 2 - 1));
  const fans = new Map<number, number>();
  return (kx, kz, k) => {
    const w = cycleSpeed(k);
    const r = w / middle;
    if (r < 0.55 || r > cut) return 0;
    const s = Math.round(Math.min(75, Math.max(0.6, sharpest * (r < 1 ? r ** 4.06 : r ** -2.33))) * 20) / 20;
    let whole = fans.get(s);
    if (whole === undefined) fans.set(s, whole = fanTotal(s));
    const along = (kx * towardsX + kz * towardsZ) / k;
    const fan = ((1 + along) / 2) ** s / whole;
    const width = w <= middle ? 0.07 : 0.09;
    const bump = Math.exp(-((r - 1) ** 2) / (2 * width * width));
    // Short wind waves carry more than JONSWAP says: past this point the energy falls with the fourth power, not the fifth.
    const tail = Math.max(1, r / TAIL);
    return (tail * r ** -5 * Math.exp(-1.25 * r ** -4) * peak ** bump * fan * GRAVITY) / (2 * w * k);
  };
}

/** Sum of the direction fan over a full circle. */
function fanTotal(s: number): number {
  let total = 0;
  for (let i = 0; i < 360; i++) total += ((1 + Math.cos(i * RAD)) / 2) ** s;
  return total * RAD;
}

function forEachWave(visit: (index: number, kx: number, kz: number, k: number, area: number) => void): void {
  for (let layer = 0; layer < LAYERS; layer++) {
    const step = TWO_PI / LAYER_SIZE[layer];
    const low = TWO_PI / LONGEST[layer];
    const high = TWO_PI / SHORTEST[layer];
    for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) {
      const kx = signed(i) * step;
      const kz = signed(j) * step;
      const k = Math.hypot(kx, kz);
      if (k > low && k <= high) visit(layer * GRID * GRID + j * GRID + i, kx, kz, k, step * step);
    }
  }
}

function fill(out: Float32Array, part: number, energy: Energy, seed: number): void {
  const random = createRng(seed);
  let total = 0;
  forEachWave((index, kx, kz, k, area) => {
    // Two random numbers per wave, always drawn, so a slider does not reshuffle the whole sea.
    const size = Math.sqrt(-Math.log(Math.max(random(), 1e-9)));
    const phase = random() * TWO_PI;
    const amount = size * Math.sqrt((energy(kx, kz, k) * area) / 2);
    out[index * 4 + part] = amount * Math.cos(phase);
    out[index * 4 + part + 1] = amount * Math.sin(phase);
    total += 2 * amount * amount;
  });
  // Significant height is four times the root of the energy. Scale so it is exactly 1 m.
  const scale = 1 / (4 * Math.sqrt(total));
  for (let n = part; n < out.length; n += 4) {
    out[n] *= scale;
    out[n + 1] *= scale;
  }
}

/** Adds just enough of the sea's own extreme wave to the storm part to reach the wanted height. */
function addBigWave(out: Float32Array, recipe: SeaRecipe): void {
  if (recipe.openingStorm < 1) return;
  const energy = system(recipe.period, recipe.peakFactor, recipe.direction, recipe.spread, 2, Infinity);
  const { x, z, time } = MEETING;
  const crest = recipe.openingTop ?? MEETING.crest;
  let there = 0;
  let total = 0;
  const phase = (kx: number, kz: number, k: number) => kx * x + kz * z - cycleSpeed(k) * recipe.speed * time;
  forEachWave((index, kx, kz, k, area) => {
    const p = phase(kx, kz, k);
    const n = index * 4;
    there += 2 * recipe.openingStorm * (out[n] * Math.cos(p) - out[n + 1] * Math.sin(p));
    there += 2 * recipe.openingSwell * (out[n + 2] * Math.cos(p) - out[n + 3] * Math.sin(p));
    total += energy(kx, kz, k) * area;
  });
  const missing = (crest - there) / recipe.openingStorm;
  forEachWave((index, kx, kz, k, area) => {
    const p = phase(kx, kz, k);
    const share = (missing * energy(kx, kz, k) * area) / total / 2;
    out[index * 4] += share * Math.cos(p);
    out[index * 4 + 1] -= share * Math.sin(p);
  });
}
