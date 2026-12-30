import { DataUtils } from 'three/webgpu';
import { clamp, RAD, smoothstep } from '../core/math';
import { depthAt, SHORE, shoreDistance } from '../scene/terrain';

const { wide: WIDE, tall: TALL, step: STEP } = SHORE;
const COUNT = WIDE * TALL;
/** From this far out the sea floor no longer matters. */
const DEEP = 340;
/** Part of a wave that a rough cliff throws back. */
const SENT_BACK = 0.5;
const FADE_BACK = 70;
const BACK_TO = 125;
/** Waves behind the headland keep at least this part of their height. */
const LEAST = 0.35;
/** Numbers for each dot, in three layers of four. */
export const SHORE_LAYERS = 3;
const PER_DOT = SHORE_LAYERS * 4;

/** What the shore does to the waves at one place. */
export interface ShorePlace {
  /** The wave that is here belongs this far ahead in the open sea. */
  aheadX: number; aheadZ: number;
  height: number;
  /** Where the wave that comes back from the rock belongs, how strong it is, and the way out to sea. */
  backX: number; backZ: number; back: number; outX: number; outZ: number;
}

/**
 * What shallow water and rock do to the big waves. Every wave keeps its rhythm, but over a shallow floor it runs slower. So its
 * crests stand closer together, turn towards the shore and arrive later. That is one map: how much further each place lies "along
 * the wave" than it does in the open sea. The rock then sends part of the wave back, as if it came out of a mirror.
 */
export class ShoreWaves {
  /** Layer 1: ahead, change of ahead along x and z, height. Layer 2: way to the mirrored wave x and z, its strength, distance to rock. Layer 3: way out x and z. */
  readonly values = new Float32Array(COUNT * PER_DOT);
  dirX = 1;
  dirZ = 0;

  /** `from` is where the waves come from, in degrees. `strength` 1 is what a real sea floor does. */
  build(from: number, period: number, strength = 1, sentBack = SENT_BACK): void {
    const dirX = this.dirX = -Math.sin(from * RAD);
    const dirN = -Math.cos(from * RAD);
    this.dirZ = -dirN;
    const k0 = (2 * Math.PI) ** 2 / (9.81 * period * period);
    const away = new Float32Array(COUNT);
    const slow = new Float32Array(COUNT);
    const xOf = (i: number) => SHORE.x + (i + 0.5) * STEP;
    const nOf = (j: number) => SHORE.north + (j + 0.5) * STEP;
    for (let j = 0, n = 0; j < TALL; j++) for (let i = 0; i < WIDE; i++, n++) {
      away[n] = shoreDistance(xOf(i), nOf(j));
      // The land is a mirror of the sea, so the wave that comes back can be read there.
      const off = Math.abs(away[n]);
      slow[n] = 1 + (shorter(k0 * depthAt(off)) - 1) * strength * (1 - smoothstep(DEEP * 0.7, DEEP, off));
    }
    const ahead = arrive(slow, away, dirX, dirN);
    const soft = blur(blur(away, 4), 4);
    const shelter = this.shelter(dirX, dirN);
    const { values } = this;
    const at = (list: Float32Array, i: number, j: number) => list[clamp(j, 0, TALL - 1) * WIDE + clamp(i, 0, WIDE - 1)];
    const between = (list: Float32Array, x: number, north: number) => {
      const u = (x - SHORE.x) / STEP - 0.5;
      const v = (north - SHORE.north) / STEP - 0.5;
      const i = Math.floor(u);
      const j = Math.floor(v);
      const fu = u - i;
      const fv = v - j;
      return (at(list, i, j) * (1 - fu) + at(list, i + 1, j) * fu) * (1 - fv) + (at(list, i, j + 1) * (1 - fu) + at(list, i + 1, j + 1) * fu) * fv;
    };
    for (let j = 0, n = 0; j < TALL; j++) for (let i = 0; i < WIDE; i++, n++) {
      const sx = (at(soft, i + 1, j) - at(soft, i - 1, j)) / (2 * STEP);
      const sn = (at(soft, i, j + 1) - at(soft, i, j - 1)) / (2 * STEP);
      const length = Math.hypot(sx, sn);
      const outX = sx / Math.max(length, 0.05);
      const outN = sn / Math.max(length, 0.05);
      const d = soft[n];
      const x = xOf(i) - 2 * d * outX;
      const north = nOf(j) - 2 * d * outN;
      const w = between(ahead, x, north);
      const near = 1 - smoothstep(DEEP * 0.75, DEEP, Math.abs(away[n]));
      const side = smoothstep(0, 30, Math.min(i, WIDE - 1 - i));
      // Where two rocks face each other there is no single way back, so the returning wave fades there.
      const back = sentBack * (Math.exp(-Math.max(0, d) / FADE_BACK) * (1 - smoothstep(BACK_TO * 0.6, BACK_TO, d))) * smoothstep(0.6, 0.95, length) * smoothstep(-30, -8, d) * side;
      const tall = 1 + (rises(k0 * depthAt(Math.max(0, d))) ** strength * shelter(xOf(i), nOf(j)) - 1) * near * side;
      const v = n * PER_DOT;
      values[v] = ahead[n];
      values[v + 1] = (at(ahead, i + 1, j) - at(ahead, i - 1, j)) / (2 * STEP);
      values[v + 2] = -(at(ahead, i, j + 1) - at(ahead, i, j - 1)) / (2 * STEP);
      values[v + 3] = tall;
      values[v + 4] = back > 0 ? x + dirX * w - xOf(i) : 0;
      values[v + 5] = back > 0 ? -(north + dirN * w - nOf(j)) : 0;
      values[v + 6] = back * tall;
      values[v + 7] = away[n];
      values[v + 8] = outX;
      values[v + 9] = -outN;
    }
  }

  /** The same numbers for the graphics card, layer after layer. */
  half(): Uint16Array {
    const out = new Uint16Array(COUNT * PER_DOT);
    for (let layer = 0; layer < SHORE_LAYERS; layer++) for (let n = 0; n < COUNT; n++) for (let c = 0; c < 4; c++) {
      out[(layer * COUNT + n) * 4 + c] = DataUtils.toHalfFloat(this.values[n * PER_DOT + layer * 4 + c]);
    }
    return out;
  }

  /** False where the open sea is not changed at all. */
  look(x: number, z: number, out: ShorePlace): boolean {
    const u = (x - SHORE.x) / STEP - 0.5;
    const v = (-z - SHORE.north) / STEP - 0.5;
    if (u < 0 || v < 0 || u >= WIDE - 1 || v >= TALL - 1) return false;
    const i = Math.floor(u);
    const j = Math.floor(v);
    const n = (j * WIDE + i) * PER_DOT;
    const { values } = this;
    if (values[n + 7] > DEEP + 10) return false;
    const fu = u - i;
    const fv = v - j;
    const a = (1 - fu) * (1 - fv);
    const b = fu * (1 - fv);
    const c = (1 - fu) * fv;
    const d = fu * fv;
    const up = WIDE * PER_DOT;
    const get = (k: number) => values[n + k] * a + values[n + PER_DOT + k] * b + values[n + up + k] * c + values[n + up + PER_DOT + k] * d;
    const ahead = get(0);
    out.aheadX = this.dirX * ahead;
    out.aheadZ = this.dirZ * ahead;
    out.height = get(3);
    out.back = get(6);
    out.backX = get(4);
    out.backZ = get(5);
    out.outX = get(8);
    out.outZ = get(9);
    return true;
  }

  /** How much of the storm reaches a place, 0.35 to 1. Looks back along the waves for land in the way. */
  private shelter(dirX: number, dirN: number): (x: number, north: number) => number {
    const wide = 128;
    const tall = 64;
    const cell = (WIDE * STEP) / wide;
    let open: Float32Array = new Float32Array(wide * tall);
    for (let j = 0; j < tall; j++) for (let i = 0; i < wide; i++) {
      let seen = 0;
      for (const turn of [-45, -25, -8, 8, 25, 45]) {
        const c = Math.cos(turn * RAD);
        const s = Math.sin(turn * RAD);
        const wx = -(dirX * c - dirN * s);
        const wn = -(dirX * s + dirN * c);
        let clear = 1;
        for (let far = 20; far < 620; far += 15) clear = Math.min(clear, smoothstep(-12, 6, shoreDistance(SHORE.x + (i + 0.5) * cell + wx * far, SHORE.north + (j + 0.5) * cell + wn * far)));
        seen += clear / 6;
      }
      open[j * wide + i] = LEAST + (1 - LEAST) * smoothstep(0, 0.75, seen);
    }
    open = blur(open, 1, wide, tall);
    return (x, north) => {
      const u = clamp((x - SHORE.x) / cell - 0.5, 0, wide - 1.001);
      const v = clamp((north - SHORE.north) / cell - 0.5, 0, tall - 1.001);
      const i = Math.floor(u);
      const j = Math.floor(v);
      const n = j * wide + i;
      return (open[n] * (1 - u + i) + open[n + 1] * (u - i)) * (1 - v + j) + (open[n + wide] * (1 - u + i) + open[n + wide + 1] * (u - i)) * (v - j);
    };
  }
}

/** How many times shorter a wave is here than in deep water. `deep` is the depth times the wave number of deep water. */
function shorter(deep: number): number {
  let r = 1;
  for (let i = 0; i < 24; i++) r = 0.5 * (r + 1 / Math.tanh(deep * r));
  return r;
}

/** How a wave changes height when it slows down: its energy bunches up. */
function rises(deep: number): number {
  const r = shorter(deep);
  const kh = deep * r;
  const n = 0.5 * (1 + (2 * kh) / Math.sinh(Math.min(2 * kh, 60)));
  return Math.sqrt(1 / ((2 * n) / r));
}

/** Extra way each wave has run when it arrives, in metres of open sea. Sweeps the wave front over the map from four corners. */
function arrive(slow: Float32Array, away: Float32Array, dirX: number, dirN: number): Float32Array {
  const plane = (i: number, j: number) => dirX * i * STEP + dirN * j * STEP;
  const time = new Float64Array(COUNT);
  const fixed = new Uint8Array(COUNT);
  for (let j = 0, n = 0; j < TALL; j++) for (let i = 0; i < WIDE; i++, n++) {
    fixed[n] = away[n] > DEEP || i === 0 || j === 0 || i === WIDE - 1 || j === TALL - 1 ? 1 : 0;
    time[n] = fixed[n] ? plane(i, j) : 1e9;
  }
  for (let round = 0; round < 2; round++) for (const di of [1, -1]) for (const dj of [1, -1]) {
    for (let b = 1; b < TALL - 1; b++) for (let a = 1; a < WIDE - 1; a++) {
      const i = di > 0 ? a : WIDE - 1 - a;
      const j = dj > 0 ? b : TALL - 1 - b;
      const n = j * WIDE + i;
      if (fixed[n]) continue;
      const p = Math.min(time[n - 1], time[n + 1]);
      const q = Math.min(time[n - WIDE], time[n + WIDE]);
      const h = slow[n] * STEP;
      const t = Math.abs(p - q) >= h ? Math.min(p, q) + h : (p + q + Math.sqrt(2 * h * h - (p - q) ** 2)) / 2;
      if (t < time[n]) time[n] = t;
    }
  }
  const ahead = new Float32Array(COUNT);
  for (let j = 0, n = 0; j < TALL; j++) for (let i = 0; i < WIDE; i++, n++) {
    ahead[n] = (time[n] - plane(i, j)) * smoothstep(0, 26, Math.min(i, WIDE - 1 - i));
  }
  return blur(ahead, 2);
}

/** Mean over a square, twice, which is close to a soft round blur. */
function blur(list: Float32Array, reach: number, wide: number = WIDE, tall: number = TALL): Float32Array {
  let from = list;
  for (const [across, count, lines, next] of [[1, wide, tall, wide], [wide, tall, wide, 1]] as const) {
    const out = new Float32Array(list.length);
    for (let l = 0; l < lines; l++) for (let c = 0; c < count; c++) {
      let sum = 0;
      for (let k = -reach; k <= reach; k++) sum += from[l * next + clamp(c + k, 0, count - 1) * across];
      out[l * next + c * across] = sum / (reach * 2 + 1);
    }
    from = out;
  }
  return from;
}
