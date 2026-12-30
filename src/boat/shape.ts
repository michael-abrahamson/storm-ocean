import { DataTexture, HalfFloatType, DataUtils, LinearFilter, type Node, RGFormat } from 'three/webgpu';
import { float, texture, vec2 } from 'three/tsl';
import { clamp } from '../core/math';
import table from './deck.json';

const { half, rail } = table;
export const DECK = table.deck;
export const PORTS = table.ports;
/** Ends of the hull, metres from amidships. */
export const STERN = -12.1;
export const STEM = 12;

/** Half width of the hull at a length and height, metres. Above the rail its outline goes straight up. */
export function halfWidth(x: number, y: number): number {
  const u = clamp((x - half.x0) / half.dx, 0, half.nx - 1.001);
  const v = clamp((y - half.y0) / half.dy, 0, half.ny - 1.001);
  const i = Math.floor(u);
  const j = Math.floor(v);
  const fu = u - i;
  const fv = v - j;
  const n = j * half.nx + i;
  return ((half.mm[n] * (1 - fu) + half.mm[n + 1] * fu) * (1 - fv) + (half.mm[n + half.nx] * (1 - fu) + half.mm[n + half.nx + 1] * fu) * fv) / 1000;
}

/** Height of the rail, or of the deck edge where there is no rail. */
export function edgeHeight(x: number): number {
  if (x < DECK.wellFrom) return 4.02;
  const u = clamp((x - half.x0) / half.dx, 0, half.nx - 1.001);
  const i = Math.floor(u);
  return rail[i] + (rail[i + 1] - rail[i]) * (u - i);
}

/** The same table for the raw shaders: metres, row by row from the keel up. */
export const HALF_WIDTHS = Float32Array.from(half.mm, (mm) => mm / 1000);
export const HALF_TABLE = half;

// Red: half width. Green: height of the edge.
const dots = new Uint16Array(half.nx * half.ny * 2);
for (let n = 0; n < HALF_WIDTHS.length; n++) {
  dots[n * 2] = DataUtils.toHalfFloat(HALF_WIDTHS[n]);
  dots[n * 2 + 1] = DataUtils.toHalfFloat(edgeHeight(half.x0 + (n % half.nx) * half.dx));
}
const picture = new DataTexture(dots, half.nx, half.ny, RGFormat, HalfFloatType);
picture.minFilter = picture.magFilter = LinearFilter;
picture.needsUpdate = true;

/** x: how far outside the hull side a place is, metres, in the boat's own space. Negative is inside. y: how far above the edge. Use inside Fn. */
export function besideHull(place: Node<'vec3'>): Node<'vec2'> {
  const at = vec2(place.x.sub(half.x0).div(half.dx).add(0.5).div(half.nx), place.y.sub(half.y0).div(half.dy).add(0.5).div(half.ny));
  const here = texture(picture, at).level(float(0)).xy;
  return vec2(place.z.abs().sub(here.x), place.y.sub(here.y)) as unknown as Node<'vec2'>;
}
