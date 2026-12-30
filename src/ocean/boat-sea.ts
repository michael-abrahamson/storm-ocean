import type { ShorePlace, ShoreWaves } from './shore';
import { cycleSpeed, GRID, LAYER_SIZE, signed } from './spectrum';

/**
 * The two big wave layers worked out on the processor, for the boat, birds and cameras. They are the same
 * waves as on the graphics card, from the same starting numbers, so nothing has to be read back and the boat
 * never lags behind the water. The two small layers are ripples under 8 m long, which a 24 m boat ignores.
 */
export const BOAT_LAYERS = 2;
/** Seconds between the moments that are worked out. In between, a smooth curve joins them. */
const STEP = 0.1;
const MOMENTS = 8;
const CELLS = GRID * GRID;
/** Highest wave number used in these layers. Everything above is empty, so the maths can skip it. */
const REACH = 41;
const JOBS = 5;

/** One moment: height, sideways x and sideways z for every dot of both layers. */
interface Moment { index: number; done: number; values: Float32Array }

export interface WaterPoint {
  height: number;
  /** Water speed at the surface, m/s. */
  vx: number;
  vy: number;
  vz: number;
}

/** Many places on the water at once. Every list has one entry per place. */
export class WaterPatch {
  readonly x: Float64Array;
  readonly z: Float64Array;
  readonly height: Float64Array;
  /** Water speed, three numbers per place. */
  readonly speed: Float64Array;
  /** Mean acceleration of the water over all places, m/s2. */
  readonly pull = new Float64Array(3);
  /** Where the water now at each place came from. The next look-up starts there, so it needs fewer rounds. */
  readonly shift: Float64Array;

  constructor(readonly count: number) {
    this.x = new Float64Array(count);
    this.z = new Float64Array(count);
    this.height = new Float64Array(count);
    this.speed = new Float64Array(count * 3);
    this.shift = new Float64Array(count * 2);
  }
}

export class BoatSea {
  chop = 0.8;
  storm = 0;
  swell = 0;
  /** Waves shorter than this are left out, metres. */
  shortest = 8;
  /** The whole sea carries the boat along at this speed, m/s. Waves and crests do not change by it, so only the hull feels it. */
  currentX = 0;
  currentZ = 0;
  /** What the coast does to the waves. Without it the sea is open everywhere. */
  shore: ShoreWaves | null = null;
  private readonly here: ShorePlace = { aheadX: 0, aheadZ: 0, height: 1, backX: 0, backZ: 0, back: 0, outX: 0, outZ: 0 };
  private readonly returned = new Float64Array(3);
  private spectrum: Float32Array = new Float32Array(0);
  private speed = 1;
  private readonly moments: Moment[] = Array.from({ length: MOMENTS }, () => ({ index: NaN, done: 0, values: new Float32Array(BOAT_LAYERS * CELLS * 3) }));
  private readonly work = [0, 1, 2].map(() => new Float64Array(CELLS * 2));
  private readonly line = new Float64Array(GRID * 2);
  private readonly sum = new Float64Array(3);
  private readonly four = [0, 1, 2, 3].map(() => new Float64Array(3));

  setSpectrum(spectrum: Float32Array, speed: number): void {
    this.spectrum = spectrum;
    this.speed = speed;
    for (const moment of this.moments) moment.index = NaN;
  }

  /** Does a little of the next moment, so no single frame carries all of it. */
  prepare(time: number): void {
    const next = Math.floor(time / STEP) + 3;
    for (let i = next - 1; i <= next; i++) {
      const moment = this.moments[i % MOMENTS];
      if (moment.index === i && moment.done === JOBS) continue;
      this.advance(moment, i);
      return;
    }
  }

  /** Water surface straight above or below a place. Crests move sideways, so it looks up where the water came from. */
  sample(x: number, z: number, time: number, out: WaterPoint): WaterPoint {
    const at = time / STEP;
    const index = Math.floor(at);
    const f = at - index;
    const b = this.need(index);
    const c = this.need(index + 1);
    const { sum, four } = this;
    let px = x;
    let pz = z;
    for (let pass = 0; pass < 8; pass++) {
      sum.fill(0);
      this.read(b, px, pz, 1 - f, sum);
      this.read(c, px, pz, f, sum);
      const nx = x - sum[1] * this.chop;
      const nz = z - sum[2] * this.chop;
      const moved = Math.abs(nx - px) + Math.abs(nz - pz);
      px = nx;
      pz = nz;
      if (moved < 0.02) break;
    }
    for (const values of four) values.fill(0);
    this.read(this.need(index - 1), px, pz, 1, four[0]);
    this.read(b, px, pz, 1, four[1]);
    this.read(c, px, pz, 1, four[2]);
    this.read(this.need(index + 2), px, pz, 1, four[3]);
    out.height = curve(four, 0, f);
    out.vy = slope(four, 0, f);
    out.vx = slope(four, 1, f) * this.chop;
    out.vz = slope(four, 2, f) * this.chop;
    return out;
  }

  /** The same as `sample` for the whole hull, with the acceleration of the water too. */
  samplePatch(patch: WaterPatch, time: number): void {
    const at = time / STEP;
    const index = Math.floor(at);
    const f = at - index;
    const a = this.need(index - 1);
    const b = this.need(index);
    const c = this.need(index + 1);
    const d = this.need(index + 2);
    const { sum, four, chop } = this;
    const { count, x, z, height, speed, shift, pull } = patch;
    pull.fill(0);
    for (let n = 0; n < count; n++) {
      let px = x[n] - shift[n * 2];
      let pz = z[n] - shift[n * 2 + 1];
      for (let pass = 0; pass < 6; pass++) {
        sum.fill(0);
        this.read(b, px, pz, 1 - f, sum);
        this.read(c, px, pz, f, sum);
        const nx = x[n] - sum[1] * chop;
        const nz = z[n] - sum[2] * chop;
        const moved = Math.abs(nx - px) + Math.abs(nz - pz);
        px = nx;
        pz = nz;
        if (moved < 0.01) break;
      }
      shift[n * 2] = x[n] - px;
      shift[n * 2 + 1] = z[n] - pz;
      for (const values of four) values.fill(0);
      this.read(a, px, pz, 1, four[0]);
      this.read(b, px, pz, 1, four[1]);
      this.read(c, px, pz, 1, four[2]);
      this.read(d, px, pz, 1, four[3]);
      height[n] = curve(four, 0, f);
      speed[n * 3] = slope(four, 1, f) * chop + this.currentX;
      speed[n * 3 + 1] = slope(four, 0, f);
      speed[n * 3 + 2] = slope(four, 2, f) * chop + this.currentZ;
      pull[0] += bend(four, 1, f) * chop;
      pull[1] += bend(four, 0, f);
      pull[2] += bend(four, 2, f) * chop;
    }
    for (let k = 0; k < 3; k++) pull[k] /= count;
  }

  /** Adds the water at one moment, with what the coast does to it. The graphics card does the same in surface.ts. */
  private read(moment: Float32Array, x: number, z: number, weight: number, sum: Float64Array): void {
    const { here, returned, shore } = this;
    if (!shore || !shore.look(x, z, here)) {
      this.open(moment, x, z, weight, sum);
      return;
    }
    this.open(moment, x + here.aheadX, z + here.aheadZ, weight * here.height, sum);
    if (here.back <= 0) return;
    returned.fill(0);
    this.open(moment, x + here.backX, z + here.backZ, weight * here.back, returned);
    // The returning wave is a mirror image, so its sideways movement is mirrored too.
    const out = 2 * (returned[1] * here.outX + returned[2] * here.outZ);
    sum[0] += returned[0];
    sum[1] += returned[1] - out * here.outX;
    sum[2] += returned[2] - out * here.outZ;
  }

  /** Adds the open sea at one moment, blended between the four nearest dots just as the graphics card does. */
  private open(moment: Float32Array, x: number, z: number, weight: number, sum: Float64Array): void {
    for (let layer = 0; layer < BOAT_LAYERS; layer++) {
      const scale = GRID / LAYER_SIZE[layer];
      const u = x * scale;
      const v = z * scale;
      const i = Math.floor(u);
      const j = Math.floor(v);
      const fu = u - i;
      const fv = v - j;
      const i0 = i & (GRID - 1);
      const i1 = (i + 1) & (GRID - 1);
      const j0 = (layer * GRID + (j & (GRID - 1))) * GRID;
      const j1 = (layer * GRID + ((j + 1) & (GRID - 1))) * GRID;
      const a = (j0 + i0) * 3;
      const b = (j0 + i1) * 3;
      const c = (j1 + i0) * 3;
      const d = (j1 + i1) * 3;
      const wa = (1 - fu) * (1 - fv) * weight;
      const wb = fu * (1 - fv) * weight;
      const wc = (1 - fu) * fv * weight;
      const wd = fu * fv * weight;
      sum[0] += moment[a] * wa + moment[b] * wb + moment[c] * wc + moment[d] * wd;
      sum[1] += moment[a + 1] * wa + moment[b + 1] * wb + moment[c + 1] * wc + moment[d + 1] * wd;
      sum[2] += moment[a + 2] * wa + moment[b + 2] * wb + moment[c + 2] * wc + moment[d + 2] * wd;
    }
  }

  private need(index: number): Float32Array {
    const moment = this.moments[((index % MOMENTS) + MOMENTS) % MOMENTS];
    if (moment.index !== index || moment.done < JOBS) while (moment.index !== index || moment.done < JOBS) this.advance(moment, index);
    return moment.values;
  }

  /** The work buffers are shared, so a half-made moment is dropped when another one is needed first. */
  private busy: Moment | null = null;

  private advance(moment: Moment, index: number): void {
    if (this.busy !== moment || moment.index !== index) {
      if (this.busy) this.busy.index = NaN;
      this.busy = moment;
      moment.index = index;
      moment.done = 0;
    }
    if (moment.done === 0) this.start(index * STEP);
    else if (moment.done < 4) this.transform(this.work[moment.done - 1]);
    else {
      this.store(moment.values);
      this.busy = null;
    }
    moment.done++;
  }

  /**
   * Every wave at one moment. Two real maps fit into one complex transform, so six maps take three:
   * height with sideways x for each layer, and sideways z of both layers together.
   */
  private start(time: number): void {
    const { spectrum, work, storm, swell } = this;
    for (const list of work) list.fill(0);
    for (let layer = 0; layer < BOAT_LAYERS; layer++) {
      const step = (Math.PI * 2) / LAYER_SIZE[layer];
      const main = work[layer];
      const side = work[2];
      for (let j = 0; j < GRID; j++) {
        const nz = signed(j);
        if (Math.abs(nz) > REACH) continue;
        for (let i = 0; i < GRID; i++) {
          const nx = signed(i);
          if (Math.abs(nx) > REACH || (nx === 0 && nz === 0)) continue;
          const n = (layer * CELLS + j * GRID + i) * 4;
          const m = (layer * CELLS + ((GRID - j) & (GRID - 1)) * GRID + ((GRID - i) & (GRID - 1))) * 4;
          const ar = spectrum[n] * storm + spectrum[n + 2] * swell;
          const ai = spectrum[n + 1] * storm + spectrum[n + 3] * swell;
          const br = spectrum[m] * storm + spectrum[m + 2] * swell;
          const bi = -(spectrum[m + 1] * storm + spectrum[m + 3] * swell);
          if (ar === 0 && ai === 0 && br === 0 && bi === 0) continue;
          const length = Math.hypot(nx, nz);
          if (length * step * this.shortest > Math.PI * 2.0001) continue;
          const turn = cycleSpeed(length * step) * this.speed * time;
          const c = Math.cos(turn);
          const s = Math.sin(turn);
          const hr = ar * c + ai * s + br * c - bi * s;
          const hi = ai * c - ar * s + bi * c + br * s;
          const ux = nx / length;
          const uz = nz / length;
          const at = (j * GRID + i) * 2;
          // Sideways movement is i times the height, along the wave: x part (-hi, hr) * ux. Packed as height + i * x.
          main[at] += hr - hr * ux;
          main[at + 1] += hi - hi * ux;
          const zr = -hi * uz;
          const zi = hr * uz;
          if (layer === 0) { side[at] += zr; side[at + 1] += zi; } else { side[at] -= zi; side[at + 1] += zr; }
        }
      }
    }
  }

  /** Turns wave numbers into a map of the water, in place. Columns that hold nothing are skipped. */
  private transform(data: Float64Array): void {
    const { line } = this;
    for (let i = 0; i < GRID; i++) {
      if (Math.abs(signed(i)) > REACH) continue;
      for (let j = 0; j < GRID; j++) {
        const at = (j * GRID + i) * 2;
        line[j * 2] = data[at];
        line[j * 2 + 1] = data[at + 1];
      }
      inverseFft(line, 0);
      for (let j = 0; j < GRID; j++) {
        const at = (j * GRID + i) * 2;
        data[at] = line[j * 2];
        data[at + 1] = line[j * 2 + 1];
      }
    }
    for (let j = 0; j < GRID; j++) inverseFft(data, j * GRID * 2);
  }

  private store(values: Float32Array): void {
    const [first, second, side] = this.work;
    const shift = CELLS * 3;
    for (let n = 0; n < CELLS; n++) {
      values[n * 3] = first[n * 2];
      values[n * 3 + 1] = first[n * 2 + 1];
      values[n * 3 + 2] = side[n * 2];
      values[shift + n * 3] = second[n * 2];
      values[shift + n * 3 + 1] = second[n * 2 + 1];
      values[shift + n * 3 + 2] = side[n * 2 + 1];
    }
  }
}

/** Smooth curve through four evenly spaced values. `f` runs from the second to the third. */
function curve(p: readonly Float64Array[], n: number, f: number): number {
  const a = p[0][n];
  const b = p[1][n];
  const c = p[2][n];
  const d = p[3][n];
  return b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)));
}

/** How fast that curve changes, per second. */
function slope(p: readonly Float64Array[], n: number, f: number): number {
  const a = p[0][n];
  const b = p[1][n];
  const c = p[2][n];
  const d = p[3][n];
  return (0.5 * (c - a + f * (2 * (2 * a - 5 * b + 4 * c - d) + f * 3 * (3 * (b - c) + d - a)))) / STEP;
}

/** How fast the water speeds up, from the change across the four moments. */
function bend(p: readonly Float64Array[], n: number, f: number): number {
  const a = p[0][n];
  const b = p[1][n];
  const c = p[2][n];
  const d = p[3][n];
  return ((a - 2 * b + c) * (1 - f) + (b - 2 * c + d) * f) / (STEP * STEP);
}

const REVERSED = Uint16Array.from({ length: GRID }, (_, i) => {
  let r = 0;
  for (let bit = 1, n = i; bit < GRID; bit <<= 1, n >>= 1) r = (r << 1) | (n & 1);
  return r;
});
const COS = Float64Array.from({ length: GRID / 2 }, (_, i) => Math.cos((2 * Math.PI * i) / GRID));
const SIN = Float64Array.from({ length: GRID / 2 }, (_, i) => Math.sin((2 * Math.PI * i) / GRID));

/** Inverse FFT of 256 complex numbers, in place, without scaling. */
function inverseFft(data: Float64Array, start: number): void {
  for (let i = 0; i < GRID; i++) {
    const j = REVERSED[i];
    if (j <= i) continue;
    const a = start + i * 2;
    const b = start + j * 2;
    const r = data[a];
    const m = data[a + 1];
    data[a] = data[b];
    data[a + 1] = data[b + 1];
    data[b] = r;
    data[b + 1] = m;
  }
  for (let half = 1, step = GRID / 2; half < GRID; half *= 2, step /= 2) {
    for (let k = 0; k < half; k++) {
      const c = COS[k * step];
      const s = SIN[k * step];
      for (let i = k; i < GRID; i += half * 2) {
        const a = start + i * 2;
        const b = a + half * 2;
        const r = data[b] * c - data[b + 1] * s;
        const m = data[b] * s + data[b + 1] * c;
        data[b] = data[a] - r;
        data[b + 1] = data[a + 1] - m;
        data[a] += r;
        data[a + 1] += m;
      }
    }
  }
}
