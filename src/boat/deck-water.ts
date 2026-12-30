import { type Quaternion, Vector3 } from 'three/webgpu';
import { clamp, GRAVITY, SEA_DENSITY } from '../core/math';
import { WaterPatch } from '../ocean/boat-sea';
import { DECK, edgeHeight, halfWidth, PORTS } from './shape';

const { nx: NX, nz: NZ, cell: CELL, x0: X0, z0: Z0 } = DECK;
export const DECK_CELLS = NX * NZ;
/** Numbers per cell for the picture: height, depth, foam, slope along, slope across, speed along, speed across. */
export const DECK_NUMBERS = 7;
/** Anything higher than this is a house. */
const HOUSE = 8;
/** Places along the edge where the sea is looked up: one a metre on each side. */
const STATIONS = 25;
const FIRST_STATION = -12;
/** Thinner water than this sticks to the steel. */
const FILM = 0.004;
const FASTEST = 6.5;
/** Flow over an edge: 1.7 is the usual number for a broad sill, in metres and seconds. */
const SILL = 1.7;
/** Flow through a square opening loses about 0.6. */
const OPENING = 0.6;
/** With these openings alone a full deck runs dry in about this many seconds. */
const NATURAL_DRAIN = 6;
/** Water can stand this far above the rail. What is higher is the open sea: it does not lie on her deck or weigh her down. */
const OVER_THE_RAIL = 0.6;
/** Water that rushes at the side climbs it. This share of the full climb. */
const CLIMB = 0.6;
/** A hull that plunges pushes the sea up beside it. Tank tests of ships give a quarter more height than the wave alone. */
const SWELL_UP = 1.25;

interface Edge { cell: number; x: number; z: number; station: number; side: number; sill: number; port: number }

/**
 * Water on deck, in the boat's own space. The real sea comes in where it stands higher than the rail or the openings,
 * runs downhill as the deck tilts, piles up against the hatch and the houses, and leaves through the same openings.
 */
export class DeckWater {
  /** Water in each cell, metres. */
  readonly depth = new Float32Array(DECK_CELLS);
  /** For the picture. See DECK_NUMBERS. */
  readonly shown = new Float32Array(DECK_CELLS * DECK_NUMBERS);
  /** Cubic metres on deck now, and the middle of it. */
  volume = 0;
  readonly middle = new Vector3();
  /** The sea at the edge stations. The port side comes first. */
  readonly rail = new WaterPatch(STATIONS * 2);
  /** Height of the sea at each station, in the boat's own space. */
  readonly level = new Float64Array(STATIONS * 2);
  /** Water that leaves through each opening now, m3/s. Port side first. */
  readonly jets = new Float64Array(PORTS.spans.length * 2);

  private readonly base = Float32Array.from(DECK.cm, (cm) => (cm === null ? NaN : cm / 100));
  /** Where the picture lies when a cell has no water near it: just under the deck or the edge. */
  private readonly rest = Float32Array.from(this.base, (y, c) => {
    const x = X0 + (Math.floor(c / NZ) + 0.5) * CELL;
    if (y < HOUSE) return y - 0.05;
    return Number.isNaN(y) && x > DECK.wellFrom && x < DECK.wellTo ? edgeHeight(x) - 0.9 : edgeHeight(clamp(x, FIRST_STATION, 11.7)) - 0.1;
  });
  /** The most water a cell can hold. */
  private readonly brim = Float32Array.from(this.base, (y, c) => (y < HOUSE ? Math.max(0.3, edgeHeight(clamp(X0 + (Math.floor(c / NZ) + 0.5) * CELL, FIRST_STATION, 11.7)) - y) + OVER_THE_RAIL : 0));
  private readonly along = new Float32Array(DECK_CELLS);
  private readonly across = new Float32Array(DECK_CELLS);
  private readonly foam = new Float32Array(DECK_CELLS);
  private readonly change = new Float32Array(DECK_CELLS);
  private readonly outgoing = new Float32Array(DECK_CELLS);
  private readonly outside = new Float32Array(DECK_CELLS).fill(NaN);
  private readonly edges: Edge[] = [];
  private readonly arm = new Vector3();
  private readonly pull = new Vector3();

  static readonly stations = STATIONS;
  /** Where a station stands on the boat. */
  static station(n: number, out: Vector3): Vector3 {
    const x = FIRST_STATION + (n % STATIONS);
    const y = edgeHeight(x);
    return out.set(x, y, (n < STATIONS ? -1 : 1) * halfWidth(x, y));
  }

  constructor() {
    for (let i = 0; i < NX; i++) for (let k = 0; k < NZ; k++) {
      const cell = i * NZ + k;
      if (!this.open(cell)) continue;
      const x = X0 + (i + 0.5) * CELL;
      const well = x > DECK.wellFrom && x < DECK.wellTo;
      const side = k < NZ / 2 ? 0 : 1;
      const span = PORTS.spans.findIndex(([from, to]) => x > from && x < to);
      for (const [di, dk] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const next = (i + di) * NZ + k + dk;
        const inside = i + di >= 0 && i + di < NX && k + dk >= 0 && k + dk < NZ;
        if (inside && !Number.isNaN(this.base[next])) continue;
        this.edges.push({
          cell, x, z: Z0 + (k + 0.5) * CELL, side,
          station: clamp(x - FIRST_STATION, 0, STATIONS - 1.001),
          sill: well ? edgeHeight(x) : this.base[cell],
          port: well && dk !== 0 && span >= 0 ? side * PORTS.spans.length + span : -1,
        });
      }
    }
  }

  clear(): void {
    this.depth.fill(0);
    this.along.fill(0);
    this.across.fill(0);
    this.foam.fill(0);
    this.volume = 0;
    this.rail.shift.fill(0);
  }

  /** Puts the edge stations on the water. Call before the sea is looked up for `rail`. */
  place(position: Vector3, turn: Quaternion): void {
    const { rail, arm } = this;
    for (let n = 0; n < STATIONS * 2; n++) {
      DeckWater.station(n, arm).applyQuaternion(turn).add(position);
      rail.x[n] = arm.x;
      rail.z[n] = arm.z;
    }
  }

  /** Throws water on the fore deck, cubic metres. */
  splash(amount: number): void {
    const cells: number[] = [];
    for (let i = Math.floor((3 - X0) / CELL); i < NX; i++) for (let k = 0; k < NZ; k++) if (this.open(i * NZ + k)) cells.push(i * NZ + k);
    for (const cell of cells) {
      this.depth[cell] += amount / (cells.length * CELL * CELL);
      this.foam[cell] = Math.max(this.foam[cell], 0.8);
    }
  }

  /**
   * One step. `velocity` and `spin` are of the boat in world axes, `centre` is its centre of weight in the world,
   * `heavy` is how the boat's own movement feels on board: gravity minus its acceleration, in the boat's axes.
   */
  update(position: Vector3, turn: Quaternion, up: Vector3, velocity: Vector3, spin: Vector3, centre: Vector3, heavy: Vector3, drainTime: number, dt: number): void {
    this.seaAtEdge(position, turn, up, velocity, spin, centre);
    this.run(heavy, dt);
    this.cross(-heavy.y, NATURAL_DRAIN / drainTime, dt);
    this.measure(dt);
  }

  private open(cell: number): boolean {
    return this.base[cell] < HOUSE;
  }

  /** How high the sea stands against the side, in the boat's own space. Water that rushes at the plates climbs them. */
  private seaAtEdge(position: Vector3, turn: Quaternion, up: Vector3, velocity: Vector3, spin: Vector3, centre: Vector3): void {
    const { rail, level, arm, pull } = this;
    for (let n = 0; n < STATIONS * 2; n++) {
      DeckWater.station(n, arm);
      const y = arm.y;
      const side = n < STATIONS ? -1 : 1;
      const slope = halfWidth(arm.x + 0.5, y) - halfWidth(arm.x - 0.5, y);
      arm.applyQuaternion(turn).add(position);
      const above = rail.height[n] - arm.y;
      arm.sub(centre);
      pull.copy(spin).cross(arm).add(velocity);
      const vx = pull.x - rail.speed[n * 3];
      const vz = pull.z - rail.speed[n * 3 + 2];
      pull.set(-slope, 0, side).normalize().applyQuaternion(turn);
      const rush = Math.max(0, vx * pull.x + vz * pull.z);
      const still = y + above / Math.max(0.5, up.y);
      level[n] = (still > 0 ? still * SWELL_UP : still) + Math.min(1.4, (CLIMB * rush * rush) / (2 * GRAVITY));
    }
  }

  /** Water runs downhill between the cells. */
  private run(heavy: Vector3, dt: number): void {
    const { depth, along, across, change, outgoing } = this;
    const down = clamp(-heavy.y, 2, 22);
    change.fill(0);
    outgoing.fill(0);
    this.speedUp(along, NZ, clamp(heavy.x, -8, 8), down, dt);
    this.speedUp(across, 1, clamp(heavy.z, -8, 8), down, dt);
    // A cell can never give away more than it holds.
    for (let c = 0; c < DECK_CELLS; c++) outgoing[c] = outgoing[c] > depth[c] ? depth[c] / outgoing[c] : 1;
    this.shift(along, NZ, dt);
    this.shift(across, 1, dt);
    for (let c = 0; c < DECK_CELLS; c++) depth[c] = Math.max(0, depth[c] + change[c]);
  }

  /** `next` is how far apart the two cells lie in the list. The speed belongs to the wall after the first cell. */
  private speedUp(speed: Float32Array, next: number, tilt: number, down: number, dt: number): void {
    const { depth, base, outgoing } = this;
    for (let c = 0; c + next < DECK_CELLS; c++) {
      const d = c + next;
      if (depth[c] + depth[d] < FILM || !this.open(c) || !this.open(d) || (next === 1 && c % NZ === NZ - 1)) { speed[c] = 0; continue; }
      const floor = Math.max(base[c], base[d]);
      const here = Math.max(base[c] + depth[c], floor);
      const there = Math.max(base[d] + depth[d], floor);
      const deep = Math.max(here, there) - floor;
      if (deep < FILM) { speed[c] = 0; continue; }
      let v = speed[c] + dt * (tilt - (down * (there - here)) / CELL);
      v = clamp(v / (1 + (dt * (0.016 * Math.abs(v) + 0.004)) / Math.max(deep, 0.02)), -FASTEST, FASTEST);
      speed[c] = v;
      const from = v > 0 ? c : d;
      outgoing[from] += (Math.abs(v) * dt * Math.max(0, (v > 0 ? here : there) - floor)) / CELL;
    }
  }

  private shift(speed: Float32Array, next: number, dt: number): void {
    const { depth, base, change, outgoing, foam } = this;
    for (let c = 0; c + next < DECK_CELLS; c++) {
      const v = speed[c];
      if (v === 0) continue;
      const d = c + next;
      const from = v > 0 ? c : d;
      const to = v > 0 ? d : c;
      const amount = ((Math.abs(v) * dt * Math.max(0, base[from] + depth[from] - Math.max(base[c], base[d]))) / CELL) * outgoing[from];
      if (amount <= 0) continue;
      change[from] -= amount;
      change[to] += amount;
      // Foam rides along. Water that falls over a step or runs fast turns white.
      const share = amount / (depth[to] + amount + 0.01);
      const fall = base[from] - base[to] > 0.3 ? 0.9 : 0;
      foam[to] += (Math.max(foam[from], fall) - foam[to]) * share;
      if (Math.abs(v) > 2.2) foam[to] = Math.max(foam[to], Math.min(0.9, (Math.abs(v) - 2.2) * 0.35));
    }
  }

  /** The sea comes in and the deck runs out, over the rail and through the openings. */
  private cross(down: number, drain: number, dt: number): void {
    const { depth, base, level, foam, jets, outside } = this;
    const heavy = Math.sqrt(clamp(down, 2, 22) / GRAVITY);
    jets.fill(0);
    outside.fill(NaN);
    for (const { cell, side, station, sill, port } of this.edges) {
      const n = Math.floor(station);
      const f = station - n;
      const at = side * STATIONS + n;
      const sea = Math.min(level[at] * (1 - f) + level[at + 1] * f, sill + OVER_THE_RAIL);
      const here = base[cell] + depth[cell];
      let flow = 0;
      const high = Math.max(sea, here);
      if (high > sill) {
        const low = Math.min(sea, here);
        const calm = Math.sqrt(1 - clamp((low - sill) / (high - sill), 0, 0.999));
        flow = SILL * heavy * (high - sill) ** 1.5 * calm * (sea > here ? 1 : -1);
        outside[cell] = sea;
      }
      if (port >= 0) {
        const bottom = base[cell] + PORTS.low - 0.05;
        const top = base[cell] + PORTS.high;
        if (high > bottom) {
          const head = high - Math.max(Math.min(sea, here), bottom);
          const through = OPENING * heavy * Math.sqrt(2 * GRAVITY * head) * (Math.min(high, top) - bottom) * (sea > here ? 0.7 : -drain);
          flow += through;
          if (through < 0) jets[port] -= through * CELL;
        }
      } else if (sill > base[cell] + 0.3 && depth[cell] > FILM) flow -= 0.012 * drain * Math.sqrt(depth[cell]);
      const most = Math.abs(sea - here) * 0.4;
      const added = clamp((flow * dt) / CELL, -Math.min(depth[cell], flow < 0 && sea <= here ? depth[cell] : most), most);
      if (added > 0) foam[cell] += (1 - foam[cell]) * Math.min(1, (added * 6) / (depth[cell] + 0.02));
      depth[cell] = Math.max(0, depth[cell] + added);
    }
  }

  private measure(dt: number): void {
    const { depth, base, brim, foam, middle } = this;
    const fade = Math.exp(-dt / 2.6);
    let sum = 0, sx = 0, sy = 0, sz = 0;
    for (let i = 0, c = 0; i < NX; i++) for (let k = 0; k < NZ; k++, c++) {
      const d = Math.min(depth[c], brim[c]);
      if (d <= 0) continue;
      depth[c] = Math.max(0, d - dt * 0.0006);
      foam[c] *= fade;
      sum += d;
      sx += d * i;
      sy += d * (base[c] + d / 2);
      sz += d * k;
    }
    this.volume = sum * CELL * CELL;
    if (sum > 0) middle.set(X0 + (sx / sum + 0.5) * CELL, sy / sum, Z0 + (sz / sum + 0.5) * CELL);
    else middle.set(0, 1.6, 0);
  }

  /** Weight on deck, kg. */
  get mass(): number {
    return this.volume * SEA_DENSITY;
  }

  /** Fills `shown`. Dry cells beside wet ones take over the height of their neighbours, so the edge lies on the deck. */
  show(): void {
    const { depth, base, rest, foam, shown, outside, along, across } = this;
    for (let i = 0, c = 0; i < NX; i++) for (let k = 0; k < NZ; k++, c++) {
      const at = c * DECK_NUMBERS;
      let height = base[c] + depth[c];
      let deep = depth[c];
      let white = foam[c];
      if (!(deep > FILM) || !this.open(c)) {
        let sum = 0, count = 0, d = 0, w = 0;
        for (let di = -1; di <= 1; di++) for (let dk = -1; dk <= 1; dk++) {
          if (i + di < 0 || i + di >= NX || k + dk < 0 || k + dk >= NZ) continue;
          const n = c + di * NZ + dk;
          if (!(depth[n] > FILM) || !this.open(n)) continue;
          // Outside the edge the sea itself is the neighbour when it stands higher.
          const over = Number.isNaN(base[c]) && outside[n] > base[n] + depth[n];
          sum += over ? outside[n] : base[n] + depth[n];
          d += depth[n];
          w += over ? 1 : foam[n];
          count++;
        }
        height = count > 0 ? sum / count : rest[c];
        deep = count > 0 && !(depth[c] > 0 && this.open(c)) ? d / count : 0;
        white = count > 0 ? w / count : 0;
      }
      shown[at] = height;
      shown[at + 1] = deep;
      shown[at + 2] = white;
      shown[at + 5] = along[c];
      shown[at + 6] = across[c];
    }
    for (let i = 1; i < NX - 1; i++) for (let k = 1; k < NZ - 1; k++) {
      const at = (i * NZ + k) * DECK_NUMBERS;
      shown[at + 3] = slope(shown, at, NZ * DECK_NUMBERS);
      shown[at + 4] = slope(shown, at, DECK_NUMBERS);
    }
  }
}

/** Slope of the water between wet neighbours only. */
function slope(shown: Float32Array, at: number, step: number): number {
  const before = shown[at - step + 1] > 0 ? shown[at - step] : shown[at];
  const after = shown[at + step + 1] > 0 ? shown[at + step] : shown[at];
  return clamp((after - before) / (2 * CELL), -1.2, 1.2);
}
