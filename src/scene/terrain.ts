import coast from './coast.json';
import map from './map.json';
import { mix, smoothstep } from '../core/math';

/**
 * The land and sea floor as one height function. The foot and the upper edge of the rock come from the finished coast
 * (tools/coast.py), so the picture, the boat's grounding, the waves and the surf all agree on where the rock is.
 */
type Line = readonly (readonly number[])[];
const depths = map.depth;
const FACE_WIDTH = 7;
/** The lens stands this far above the tower's foot. */
export const LENS_HEIGHT = 17.4;
/** Height of the ground the lighthouse stands on. It puts the lamp at its true height. */
export const TOWER_GROUND = map.lighthouse.lampHeight - LENS_HEIGHT;

/** The maps of the coast: 512 x 256 dots, 4.5 m apart, from this corner. */
export const SHORE = { x: -1152, north: -400, step: 4.5, wide: 512, tall: 256 } as const;
/** The finished rock runs between these two places. Beyond them the land is plain. */
export const FINISHED = { west: coast.edge[0][0], east: coast.edge[coast.edge.length - 1][0] };

const foot = distances(coast.foot);
const edge = distances(coast.edge);

/** Height above calm water, metres. Negative is the sea floor. `north` is minus world z. */
export function landHeight(x: number, north: number): number {
  const away = shoreDistance(x, north);
  if (away <= 0) return mix(-depths[0].depth, groundHeight(x, north), smoothstep(0, FACE_WIDTH, -away));
  return Math.max(-depthAt(away), reefHeight(x, north));
}

/** Depth of the sea at this distance from the rock. */
export function depthAt(away: number): number {
  for (let i = 1; i < depths.length; i++) if (away < depths[i].offCliff) {
    const a = depths[i - 1];
    const b = depths[i];
    return mix(a.depth, b.depth, (away - a.offCliff) / (b.offCliff - a.offCliff));
  }
  return depths[depths.length - 1].depth;
}

/** Metres to the foot of the rock. Negative on land. */
export const shoreDistance = (x: number, north: number): number => look(foot, coast.foot, x, north);
/** Metres to the upper edge of the rock. Negative on the open land behind it. */
export const edgeDistance = (x: number, north: number): number => look(edge, coast.edge, x, north);

/** Height of the open land. The same formula stands in tools/coast.py. */
export function groundHeight(x: number, north: number): number {
  const onSpur = smoothstep(-470, -440, x) * (1 - smoothstep(-320, -290, x));
  let h = 70 + 5 * smoothstep(0, 200, north - 420);
  const low = TOWER_GROUND - 1.5;
  h += (low + (h - low) * smoothstep(262, 372, north) - h) * onSpur;
  h += 0.9 * Math.sin(x * 0.031 + north * 0.047 + 1) + 0.6 * Math.sin(x * -0.083 + north * 0.061 + 4) + 0.3 * Math.sin(x * 0.19 + north * 0.14);
  const yard = 1 - smoothstep(13, 24, Math.hypot(x - map.lighthouse.pos[0], north - map.lighthouse.pos[1]));
  return h + (TOWER_GROUND - h) * yard;
}

function reefHeight(x: number, north: number): number {
  let height = -1000;
  for (const reef of map.reefs) {
    const away = Math.hypot(x - reef.pos[0], north - reef.pos[1]) / reef.r;
    height = Math.max(height, reef.top - 40 * Math.max(0, away - 0.25));
  }
  return height;
}

function look(field: Float32Array, line: Line, x: number, north: number): number {
  const u = (x - SHORE.x) / SHORE.step - 0.5;
  const v = (north - SHORE.north) / SHORE.step - 0.5;
  // Outside the maps the coast runs straight on.
  if (u < 0 || u >= SHORE.wide - 1) return (u < 0 ? line[0] : line[line.length - 1])[1] - north;
  const j = Math.min(Math.max(Math.floor(v), 0), SHORE.tall - 2);
  const i = Math.floor(u);
  const n = j * SHORE.wide + i;
  const fu = u - i;
  const fv = Math.min(Math.max(v - j, 0), 1);
  const inside = mix(mix(field[n], field[n + 1], fu), mix(field[n + SHORE.wide], field[n + SHORE.wide + 1], fu), fv);
  return inside + SHORE.step * (Math.max(0, -v) - Math.max(0, v - SHORE.tall + 1));
}

/** Distance to a line for every dot of the map, below zero north of it. Each dot takes over the nearest point of its neighbours. */
function distances(line: Line): Float32Array {
  const { wide, tall, step } = SHORE;
  const count = wide * tall;
  const px = new Float32Array(count).fill(1e6);
  const py = new Float32Array(count).fill(1e6);
  const best = new Float32Array(count).fill(1e9);
  const points: Line = [[-4000, line[0][1]], ...line, [4000, line[line.length - 1][1]]];
  const offer = (i: number, j: number, x: number, y: number): void => {
    if (i < 0 || j < 0 || i >= wide || j >= tall) return;
    const n = j * wide + i;
    const far = Math.hypot(SHORE.x + (i + 0.5) * step - x, SHORE.north + (j + 0.5) * step - y);
    if (far >= best[n]) return;
    best[n] = far;
    px[n] = x;
    py[n] = y;
  };
  const inside = new Uint8Array(count);
  for (let k = 0; k < points.length - 1; k++) {
    const [ax, ay] = points[k];
    const [bx, by] = points[k + 1];
    const pieces = Math.min(2000, Math.ceil(Math.hypot(bx - ax, by - ay) / 1.5));
    for (let s = 0; s <= pieces; s++) {
      const x = mix(ax, bx, s / pieces);
      const y = mix(ay, by, s / pieces);
      const ci = Math.floor((x - SHORE.x) / step);
      const cj = Math.floor((y - SHORE.north) / step);
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) offer(ci + i, cj + j, x, y);
    }
    for (let i = Math.max(0, Math.ceil((Math.min(ax, bx) - SHORE.x) / step - 0.5)); i < wide; i++) {
      const x = SHORE.x + (i + 0.5) * step;
      if (x >= Math.max(ax, bx)) break;
      const from = Math.ceil((mix(ay, by, (x - ax) / (bx - ax)) - SHORE.north) / step - 0.5);
      for (let j = Math.max(0, from); j < tall; j++) inside[j * wide + i] ^= 1;
    }
  }
  for (let round = 0; round < 2; round++) for (const way of [1, -1]) {
    for (let b = 0; b < tall; b++) for (let a = 0; a < wide; a++) {
      const i = way > 0 ? a : wide - 1 - a;
      const j = way > 0 ? b : tall - 1 - b;
      for (const [di, dj] of [[-way, 0], [0, -way], [-way, -way], [way, -way]]) {
        const ni = i + di;
        const nj = j + dj;
        if (ni >= 0 && nj >= 0 && ni < wide && nj < tall) offer(i, j, px[nj * wide + ni], py[nj * wide + ni]);
      }
    }
  }
  for (let n = 0; n < count; n++) if (inside[n]) best[n] = -best[n];
  return best;
}

export interface ShorePoint { x: number; z: number; outX: number; outZ: number; /** Metres along the coast from its western end. */ along: number }

/** Points along the foot of the rock, about `gap` metres apart, each with the way out to sea. */
export function shorePoints(gap: number): ShorePoint[] {
  const line = coast.foot;
  // The points of the file are this far apart along the coast.
  const spacing = (coast.pieces.length * coast.pieceLength) / line.length;
  const every = Math.max(1, Math.round(gap / spacing));
  const points: ShorePoint[] = [];
  for (let i = every; i < line.length - every; i += every) {
    const [x, north] = line[i];
    const reach = 12;
    const ex = shoreDistance(x + reach, north) - shoreDistance(x - reach, north);
    const en = shoreDistance(x, north + reach) - shoreDistance(x, north - reach);
    const length = Math.hypot(ex, en) || 1;
    points.push({ x, z: -north, outX: ex / length, outZ: -en / length, along: i * spacing });
  }
  return points;
}

export { map };
