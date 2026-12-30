import { float, interleavedGradientNoise, screenCoordinate, select, uniform } from 'three/tsl';
import { Group, InstancedMesh, Matrix4, type BufferGeometry, type Material, type Mesh, type Object3D, Vector3 } from 'three/webgpu';
import { settings } from '../settings/store';
import { clamp } from './math';

/** A level holds on until you are this far past its change distance, so it never flickers back and forth. */
const HOLD = 0.08;
/** True for the one frame after a camera cut: levels then change at once, because there is nothing to blend from. */
export const cameraCut = { now: true };
export const LEVEL_COLOURS = [new Vector3(0.4, 1, 0.5), new Vector3(1, 0.7, 0.2), new Vector3(1, 0.3, 0.25)] as const;

/** Which level fits a distance. `changes` are the distances where the next, simpler level starts. */
export function pickLevel(distance: number, changes: readonly number[], now: number): number {
  let level = 0;
  for (let i = 0; i < changes.length; i++) {
    const edge = changes[i] * (now > i ? 1 - HOLD : 1 + HOLD);
    if (distance > edge) level = i + 1;
  }
  return level;
}

interface Faded { userData: { fade?: number } }

/**
 * Cuts a mesh away in a fine dot pattern while one level hands over to the next, so there is no jump.
 * fade above 0: the arriving level. Below 0: the leaving level, which shows exactly the other dots.
 */
export function crossFadeMask() {
  const fade = uniform(1).onObjectUpdate(({ object }: { object: unknown }) => (object as Faded).userData.fade ?? 1);
  const dots = interleavedGradientNoise(screenCoordinate.xy);
  return select(fade.greaterThanEqual(float(0)), dots.lessThanEqual(fade), dots.greaterThan(fade.negate()));
}

/** Tints a mesh by its level when "show detail levels" is on. */
export function levelTint() {
  return uniform(new Vector3(1, 1, 1)).onObjectUpdate(({ object }: { object: unknown }, self: { value: Vector3 }) => {
    const level = (object as { userData: { level?: number } }).userData.level;
    if (level !== undefined && settings.bool('quality.showLodColours')) self.value.copy(LEVEL_COLOURS[level]);
    else self.value.setScalar(1);
  });
}

/** One object with several detail levels. Shows one, or two for the half second of a change. */
export class LodObject {
  readonly group = new Group();
  level = -1;
  private leaving = -1;
  private progress = 1;

  constructor(private readonly levels: readonly Object3D[]) {
    levels.forEach((object, level) => {
      object.visible = false;
      object.traverse((child) => { child.userData.level = level; });
      this.group.add(object);
    });
  }

  get lightest(): Object3D {
    return this.levels[this.levels.length - 1];
  }

  update(distance: number, near: number, far: number, delta: number): void {
    this.changes[0] = near;
    this.changes[1] = far;
    const wanted = Math.min(pickLevel(distance / settings.num('quality.lodBias'), this.changes, this.level), this.levels.length - 1);
    if (this.level < 0) {
      this.level = wanted;
      this.levels[wanted].visible = true;
    } else if (wanted !== this.level && this.leaving < 0) {
      this.leaving = this.level;
      this.level = wanted;
      this.progress = 0;
      this.levels[wanted].visible = true;
    }
    if (this.leaving < 0) return;
    // Never exactly 0: while time is frozen, neither level would be drawn.
    this.progress = cameraCut.now ? 1 : clamp(this.progress + delta / Math.max(0.01, settings.num('quality.lodFade')), 0.001, 1);
    setFade(this.levels[this.level], this.progress);
    setFade(this.levels[this.leaving], -this.progress);
    if (this.progress < 1) return;
    this.levels[this.leaving].visible = false;
    this.leaving = -1;
  }

  private readonly changes = [0, 0];
}

function setFade(object: Object3D, fade: number): void {
  object.userData.fade = fade;
  for (const child of object.children) child.userData.fade = fade;
}

/** Many copies of one thing, each at the detail level that fits its distance. One draw call per level. */
export class LodInstances {
  readonly group = new Group();
  readonly meshes: InstancedMesh[];
  private readonly levelOf: Int8Array;

  constructor(readonly capacity: number, levels: readonly { geometry: BufferGeometry; material: Material }[]) {
    this.levelOf = new Int8Array(capacity);
    this.meshes = levels.map(({ geometry, material }, level) => {
      const mesh = new InstancedMesh(geometry, material, capacity);
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.userData.level = level;
      this.group.add(mesh);
      return mesh;
    });
  }

  begin(): void {
    for (const mesh of this.meshes) mesh.count = 0;
  }

  /** Returns the level used and, in `slot`, its place in that level's list. */
  add(index: number, matrix: Matrix4, distance: number, changes: readonly number[]): number {
    const level = Math.min(pickLevel(distance / settings.num('quality.lodBias'), changes, this.levelOf[index]), this.meshes.length - 1);
    this.levelOf[index] = level;
    const mesh = this.meshes[level];
    this.slot = mesh.count++;
    mesh.setMatrixAt(this.slot, matrix);
    return level;
  }

  slot = 0;

  end(): void {
    for (const mesh of this.meshes) {
      mesh.visible = mesh.count > 0;
      if (mesh.visible) mesh.instanceMatrix.needsUpdate = true;
    }
  }
}

export const isMesh = (object: Object3D): object is Mesh => (object as Mesh).isMesh === true;
