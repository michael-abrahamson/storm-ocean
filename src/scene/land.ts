import { BufferAttribute, BufferGeometry, Group, Mesh, type Material, type Object3D, type PerspectiveCamera, Vector3 } from 'three/webgpu';
import { LodObject } from '../core/lod';
import { smoothstep } from '../core/math';
import { settings } from '../settings/store';
import { buildCoast, type CoastData } from './coast';
import { edgeDistance, FINISHED, groundHeight, landHeight, shoreDistance } from './terrain';

const CHUNK = 100;
const STEPS = [2.5, 6.25, 12.5] as const;
const WEST = -2400;
const EAST = 2000;
const SOUTH = 100;
const NORTH = 800;
const SKIRT = 12;
/** The plain cliff runs on this far behind both ends of the finished rock. */
const OVERLAP = 14;

const slope = new Vector3();

interface Chunk { lod: LodObject; x: number; z: number }

/** The whole coast: the finished rock in pieces of 96 m, and plain land behind and beyond it in 100 m squares. */
export class Land {
  readonly group = new Group();
  /** How many pieces show each level now. */
  readonly counts = [0, 0, 0];
  /** The simplest version of every piece, for the mirror in the water. */
  readonly lightest: Object3D[] = [];
  private readonly chunks: Chunk[] = [];

  constructor(coast: CoastData, rock: Material, plain: Material) {
    for (let x = WEST; x < EAST; x += CHUNK) for (let north = SOUTH; north < NORTH; north += CHUNK) {
      if (!hasLand(x, north)) continue;
      const levels = STEPS.map((step) => new Mesh(createChunk(x, north, step), plain));
      this.lightest.push(levels[levels.length - 1]);
      this.addChunk(new LodObject(levels), x + CHUNK / 2, -north - CHUNK / 2);
    }
    for (const { levels, middle } of buildCoast(coast, rock)) {
      this.lightest.push(levels[levels.length - 1]);
      this.addChunk(new LodObject(levels), middle.x, middle.z);
    }
  }

  update(camera: PerspectiveCamera, delta: number): void {
    const near = settings.num('cliff.lodNear');
    const far = settings.num('cliff.lodFar');
    this.counts.fill(0);
    for (const { lod, x, z } of this.chunks) {
      const dx = Math.max(0, Math.abs(camera.position.x - x) - CHUNK / 2);
      const dz = Math.max(0, Math.abs(camera.position.z - z) - CHUNK / 2);
      lod.update(Math.hypot(dx, dz), near, far, delta);
      this.counts[lod.level]++;
    }
  }

  private addChunk(lod: LodObject, x: number, z: number): void {
    this.chunks.push({ lod, x, z });
    this.group.add(lod.group);
  }
}

function hasLand(x: number, north: number): boolean {
  for (let i = 0; i <= 10; i++) for (let j = 0; j <= 10; j++) if (shoreDistance(x + i * 10, north + j * 10) < 4) return true;
  return false;
}

const isFinished = (x: number): boolean => x > FINISHED.west + OVERLAP && x < FINISHED.east - OVERLAP;
/** How far a place lies out past the edge of the finished rock. Below zero is safely behind it. */
const pastEdge = (x: number, north: number): number =>
  isFinished(x) ? Math.max(edgeDistance(x, north), shoreDistance(x, north)) : -1000;

/** Height of the plain land. Under the turf of the finished rock it lies a little lower, and only shows where that turf has a gap. */
function plainHeight(x: number, north: number, step: number): number {
  if (!isFinished(x)) return landHeight(x, north);
  return groundHeight(x, north) - 1.4 * smoothstep(-6 - step, -4 - step, pastEdge(x, north));
}

/** A square of ground. The edge hangs down like a skirt, so pieces of different detail never show a gap. */
function createChunk(x0: number, north0: number, step: number): BufferGeometry {
  const cells = Math.round(CHUNK / step);
  const side = cells + 3;
  const position = new Float32Array(side * side * 3);
  const normal = new Float32Array(side * side * 3);
  const index: number[] = [];
  const rock: boolean[] = [];
  for (let j = 0, n = 0; j < side; j++) for (let i = 0; i < side; i++, n += 3) {
    const u = Math.min(Math.max(i - 1, 0), cells);
    const v = Math.min(Math.max(j - 1, 0), cells);
    const skirt = i === 0 || j === 0 || i === side - 1 || j === side - 1;
    const x = x0 + u * step;
    const north = north0 + v * step;
    position[n] = x;
    rock.push(pastEdge(x, north) > -0.6 - step * 0.3);
    position[n + 1] = plainHeight(x, north, step) - (skirt ? SKIRT : 0);
    position[n + 2] = -north;
    // From the land itself, so neighbours agree along their shared edge.
    slope.set(plainHeight(x - 1.5, north, 0) - plainHeight(x + 1.5, north, 0), 3, plainHeight(x, north + 1.5, 0) - plainHeight(x, north - 1.5, 0)).normalize().toArray(normal, n);
  }
  for (let j = 0; j < side - 1; j++) for (let i = 0; i < side - 1; i++) {
    const a = j * side + i;
    const b = a + side;
    if (rock[a] || rock[a + 1] || rock[b] || rock[b + 1]) continue;
    index.push(a, a + 1, b + 1, a, b + 1, b);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  geometry.setAttribute('normal', new BufferAttribute(normal, 3));
  geometry.setIndex(index);
  return geometry;
}
