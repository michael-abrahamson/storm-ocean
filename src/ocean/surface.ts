import { attribute, cameraPosition, cross, float, fract, If, int, log2, max, min, positionGeometry, smoothstep, texture, uniform, varying, vec2, vec3, vec4, Fn } from 'three/tsl';
import { Box3, BufferAttribute, type Camera, type Node, Frustum, InstancedBufferAttribute, InstancedBufferGeometry, Matrix4, Mesh, MeshBasicNodeMaterial, Sphere, Vector2, Vector3 } from 'three/webgpu';
import type { SeaMaps } from './sea-maps';
import { GRID, LAYER_SIZE, LAYERS, SIDEWAYS } from './spectrum';
import { SHORE } from '../scene/terrain';
import { BOAT_LAYERS } from './boat-sea';
import { WAKE_SIZE } from './wake-maps';

/** Squares along one side of a tile. Must be even. */
const CELLS = 16;
const SMALLEST_TILE = 8;
/** A tile is split while you are nearer than this many of its half sizes. Large enough that seams always meet. */
const REACH = 5;
const MORPH_START = 0.8;
const POOL = 1200;
/** Highest water above or below zero, for deciding what is on screen. */
const TALLEST = 24;
/** Below this size a wave map has blended to nothing. */
const SMALLEST_LEVEL = 7;

/**
 * The sea as square tiles from one fixed pool: small near you, twice as large at each step outwards.
 * All tiles are one draw call. Points glide onto the coarser grid before a tile changes size, so there are
 * no cracks and no jumps, and tiles only ever sit on whole grid steps, so the surface never swims.
 */
export class SeaSurface {
  readonly mesh: Mesh<InstancedBufferGeometry, MeshBasicNodeMaterial>;
  tilesUsed = 0;
  readonly tilesMax = POOL;
  readonly trianglesPerTile = CELLS * CELLS * 2;

  private readonly tiles = new InstancedBufferAttribute(new Float32Array(POOL * 4), 4);
  private readonly frustum = new Frustum();
  private readonly viewMatrix = new Matrix4();
  private readonly box = new Box3();
  private readonly ground = new Vector3();
  readonly chop = uniform(1);
  /** Middle of the water that the boat stirs, on the calm sea, and how strongly it shows. */
  readonly wakeMiddle = uniform(new Vector2());
  readonly wakeHeight = uniform(0);
  /** The place on the calm sea that this piece of water belongs to. */
  readonly calm = varying(vec2(0), 'vSeaCalm');
  /** Where this piece of water was one frame ago. Only the drawn sea sets it. */
  readonly before = varying(vec3(0), 'vSeaBefore');
  readonly level = attribute<'vec4'>('tile', 'vec4').w;

  constructor(readonly maps: SeaMaps) {
    const geometry = createTile();
    geometry.setAttribute('tile', this.tiles);
    geometry.instanceCount = 0;
    this.mesh = new Mesh(geometry, this.createMaterial(true));
    this.mesh.frustumCulled = false;
    // After the boat and the land, which hide much of it.
    this.mesh.renderOrder = 1;
  }

  /** `rings` is how many times the tile size doubles: 10 reaches about 20 km. */
  update(camera: Camera, rings: number, chop: number): void {
    this.chop.value = chop;
    this.viewMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.viewMatrix, camera.coordinateSystem, camera.reversedDepth);
    this.ground.setFromMatrixPosition(camera.matrixWorld);
    this.tilesUsed = 0;
    const top = rings - 1;
    const size = SMALLEST_TILE * 2 ** top;
    const cx = Math.floor(this.ground.x / size);
    const cz = Math.floor(this.ground.z / size);
    const around = Math.ceil(REACH / 2) + 1;
    for (let far = 0; far <= around; far++) for (let i = -far; i <= far; i++) for (let j = -far; j <= far; j++) {
      if (Math.max(Math.abs(i), Math.abs(j)) === far) this.visit((cx + i) * size, (cz + j) * size, size, top);
    }
    this.mesh.geometry.instanceCount = this.tilesUsed;
    this.tiles.clearUpdateRanges();
    this.tiles.addUpdateRange(0, this.tilesUsed * 4);
    this.tiles.needsUpdate = true;
  }

  /** A bare material that lies on the moving water. The caller gives it its colour. */
  createMaterial(remember = false): MeshBasicNodeMaterial {
    const material = new MeshBasicNodeMaterial();
    const { maps, chop, calm } = this;
    const tile = attribute<'vec4'>('tile', 'vec4');
    material.positionNode = Fn(() => {
      const cell = tile.z.div(CELLS);
      const flat = tile.xy.add(positionGeometry.xz.mul(cell)).toVar();
      // Glide odd points onto the next coarser grid as they near the edge of this level.
      const reach = tile.z.mul(REACH);
      const odd = fract(positionGeometry.xz.mul(0.5)).mul(2);
      const glide = smoothstep(reach.mul(MORPH_START), reach.mul(0.99), flat.distance(cameraPosition.xz));
      flat.subAssign(odd.mul(cell).mul(glide));
      calm.assign(flat);

      // Waves too small for the grid here come from a smaller copy of the map, where they have faded out.
      const place = vec3(flat.x, 0, flat.y).toVar();
      const old = place.toVar();
      const shore = this.nearShore(flat);
      for (let layer = 0; layer < LAYERS; layer++) {
        const level = log2(cell).add(glide).add(Math.log2(GRID / LAYER_SIZE[layer])).toVar();
        If(level.lessThan(SMALLEST_LEVEL), () => {
          const shown = smoothstep(SMALLEST_LEVEL, SMALLEST_LEVEL - 1, level).toVar();
          const sideways = chop.mul(SIDEWAYS[layer]);
          const move = (map: SeaMaps['place'], out: { addAssign(value: Node<'vec3'>): unknown }) => {
            const wave = (at: Node<'vec2'>) => texture(map, inLayer(at, layer)).depth(int(layer)).level(max(level, 0)).xyz;
            const moved = wave(layer < BOAT_LAYERS ? shore.ahead : flat).toVar();
            if (layer < BOAT_LAYERS) {
              moved.mulAssign(shore.height);
              If(shore.back.greaterThan(0), () => {
                const returned = wave(shore.mirrored).mul(shore.back).toVar();
                returned.xz.subAssign(shore.out.mul(returned.xz.dot(shore.out).mul(2)));
                moved.addAssign(returned);
              });
            }
            out.addAssign(moved.mul(vec3(sideways, 1, sideways)).mul(shown) as unknown as Node<'vec3'>);
          };
          move(maps.place, place);
          if (remember) move(maps.placeBefore, old);
        });
      }
      If(this.nearBoat(flat), () => {
        const level = log2(cell.div(WAKE_SIZE / GRID)).add(glide).max(0);
        const lift = texture(maps.wake, flat.div(WAKE_SIZE)).depth(int(0)).level(level).x.mul(this.wakeHeight).toVar();
        place.y.addAssign(lift);
        old.y.addAssign(lift);
      });
      if (remember) this.before.assign(old);
      return place;
    })();
    return material;
  }

  /** xyz: where this piece of calm sea is now. w: how tightly the water is squeezed, 1 is flat. For programs, not for drawing. Call inside Fn. */
  placeAt(flat: Node<'vec2'>): Node<'vec4'> {
    const { maps, chop } = this;
    const place = vec3(flat.x, 0, flat.y).toVar();
    const squeeze = vec3(0).toVar();
    const shore = this.nearShore(flat);
    for (let layer = 0; layer < LAYERS; layer++) {
      const big = layer < BOAT_LAYERS;
      const at = inLayer(big ? shore.ahead : flat, layer);
      const sideways = chop.mul(SIDEWAYS[layer]);
      const height = big ? shore.height : float(1);
      place.addAssign(texture(maps.place, at).depth(int(layer)).level(int(0)).xyz.mul(vec3(sideways, 1, sideways)).mul(height));
      squeeze.addAssign(texture(maps.squeeze, at).depth(int(layer)).level(int(0)).xyz.mul(sideways).mul(height));
    }
    const fold = squeeze.x.add(1).mul(squeeze.y.add(1)).sub(squeeze.z.mul(squeeze.z));
    // At the cliff the surf makes its own spray.
    return vec4(place, shore.distance.lessThan(60).select(float(9), fold)) as unknown as Node<'vec4'>;
  }

  private nearBoat(flat: Node<'vec2'>) {
    const off = flat.sub(this.wakeMiddle).abs();
    return off.x.max(off.y).lessThan(WAKE_SIZE / 2 - 1).and(this.wakeHeight.greaterThan(0));
  }

  /** What the coast does to the big waves at a place on the calm sea. The boat uses the same in boat-sea.ts. Call inside Fn. */
  private nearShore(flat: Node<'vec2'>) {
    const { shore, run } = this.maps;
    const at = vec2(flat.x.sub(SHORE.x).div(SHORE.wide * SHORE.step), flat.y.negate().sub(SHORE.north).div(SHORE.tall * SHORE.step)).toVar();
    const one = vec4(0, 0, 0, 1).toVar();
    const two = vec4(0, 0, 0, 999).toVar();
    const out = vec2(0).toVar();
    If(at.x.min(at.y).greaterThan(0.002).and(at.x.max(at.y).lessThan(0.998)), () => {
      const read = (layer: number) => texture(shore, at).depth(int(layer)).level(int(0));
      one.assign(read(0));
      two.assign(read(1));
      If(two.z.greaterThan(0), () => { out.assign(read(2).xy); });
    });
    return { ahead: flat.add(run.mul(one.x)).toVar(), change: one.yz, height: one.w, mirrored: flat.add(two.xy).toVar(), back: two.z, distance: two.w, out };
  }

  /**
   * How the water lies here, from the exact slopes. Call inside Fn. `extra` adds slopes of ripples too small for the maps.
   * The way it faces is turned a little when it would face away from you, which happens on steep far waves.
   */
  shape(toEye: Node<'vec3'>, extra?: Node<'vec2'>) {
    const slope = vec3(0).toVar();
    const squeeze = vec3(0).toVar();
    const shore = this.nearShore(this.calm);
    for (let layer = 0; layer < LAYERS; layer++) {
      const big = layer < BOAT_LAYERS;
      const at = big ? shore.ahead : this.calm;
      const s = texture(this.maps.slope, inLayer(at, layer)).depth(int(layer)).xyz.toVar();
      const q = texture(this.maps.squeeze, inLayer(at, layer)).depth(int(layer)).xyz.mul(SIDEWAYS[layer]).toVar();
      const rough = s.z.sub(s.xy.dot(s.xy)).max(0).toVar();
      if (big) {
        // Crests that stand closer together are steeper.
        s.xy.assign(s.xy.add(shore.change.mul(s.xy.dot(this.maps.run))).mul(shore.height));
        q.mulAssign(shore.height);
        If(shore.back.greaterThan(0), () => {
          const r = texture(this.maps.slope, inLayer(shore.mirrored, layer)).depth(int(layer)).level(int(0)).xy.mul(shore.back).toVar();
          s.xy.addAssign(r.sub(shore.out.mul(r.dot(shore.out).mul(2))));
        });
      }
      slope.addAssign(vec3(s.xy, rough));
      squeeze.addAssign(q);
    }
    If(this.nearBoat(this.calm), () => {
      slope.xy.addAssign(texture(this.maps.wake, this.calm.div(WAKE_SIZE)).depth(int(0)).yz.mul(this.wakeHeight));
    });
    if (extra) slope.xy.addAssign(extra);
    squeeze.mulAssign(this.chop);
    const alongX = vec3(squeeze.x.add(1), slope.x, squeeze.z);
    const alongZ = vec3(squeeze.z, slope.y, squeeze.y.add(1));
    const normal = cross(alongZ, alongX).normalize().toVar();
    normal.addAssign(toEye.mul(float(0.03).sub(min(normal.dot(toEye), 0.03))));
    normal.assign(normal.normalize());
    const fold = squeeze.x.add(1).mul(squeeze.y.add(1)).sub(squeeze.z.mul(squeeze.z)).toVar();
    /** `unseen` is the steepness of ripples too small to see at this distance. It widens the shine. */
    return { normal, fold, unseen: slope.z };
  }

  private visit(x: number, z: number, size: number, level: number): void {
    const dx = Math.max(x - this.ground.x, 0, this.ground.x - x - size);
    const dz = Math.max(z - this.ground.z, 0, this.ground.z - z - size);
    const nearest = Math.hypot(dx, dz);
    this.box.min.set(x - TALLEST, -TALLEST, z - TALLEST);
    this.box.max.set(x + size + TALLEST, TALLEST, z + size + TALLEST);
    if (!this.frustum.intersectsBox(this.box)) return;
    if (level > 0 && nearest < (size / 2) * REACH) {
      const half = size / 2;
      // Nearest first, so the card can skip water that a nearer wave hides.
      const nearX = this.ground.x < x + half ? 0 : half;
      const nearZ = this.ground.z < z + half ? 0 : half;
      this.visit(x + nearX, z + nearZ, half, level - 1);
      this.visit(x + half - nearX, z + nearZ, half, level - 1);
      this.visit(x + nearX, z + half - nearZ, half, level - 1);
      this.visit(x + half - nearX, z + half - nearZ, half, level - 1);
      return;
    }
    if (this.tilesUsed < POOL) this.tiles.setXYZW(this.tilesUsed++, x, z, size, level);
  }
}

function createTile(): InstancedBufferGeometry {
  const geometry = new InstancedBufferGeometry();
  const side = CELLS + 1;
  const position = new Float32Array(side * side * 3);
  for (let j = 0, n = 0; j < side; j++) for (let i = 0; i < side; i++, n += 3) {
    position[n] = i;
    position[n + 2] = j;
  }
  const index: number[] = [];
  for (let j = 0; j < CELLS; j++) for (let i = 0; i < CELLS; i++) {
    const a = j * side + i;
    const b = a + side;
    // The diagonal alternates so four small squares fold exactly onto one large one.
    if ((i + j) % 2 === 0) index.push(a, b, b + 1, a, b + 1, a + 1);
    else index.push(a, b, a + 1, a + 1, b, b + 1);
  }
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  geometry.setIndex(index);
  geometry.boundingSphere = new Sphere(new Vector3(), Infinity);
  return geometry;
}

/** Where a place on the calm sea lies in a wave layer. Half a dot is added because a texture counts from dot middles. */
export const inLayer = (flat: Node<'vec2'>, layer: number) => flat.div(LAYER_SIZE[layer]).add(0.5 / GRID);
