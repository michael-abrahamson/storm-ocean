/** Filled by the scene every frame. Numbers only, reused, never replaced. */
export interface PerfData {
  /** Work done by our own code this frame, ms. */
  cpuMs: number;
  /** Fixed-step physics this frame, ms. */
  physicsMs: number;
  /** Whole-frame GPU time, ms. Minus one when the browser cannot measure it. */
  gpuMs: number;
  /** GPU time by part, ms. Minus one means not built yet or not measured. */
  gpuOcean: number;
  gpuClouds: number;
  gpuBeams: number;
  gpuParticles: number;
  gpuShadows: number;
  gpuEffects: number;
  drawCalls: number;
  triangles: number;
  /** Live particles / pool size. */
  particles: number;
  particlesMax: number;
  /** Pooled objects in use / total. */
  pooled: number;
  pooledMax: number;
  /** Detail level in use now, 0 is the finest. */
  lodBoat: number;
  lodTower: number;
  /** Cliff sections at each level. */
  lodCliff0: number;
  lodCliff1: number;
  lodCliff2: number;
  geometries: number;
  textures: number;
  /** Estimated bytes on the graphics card. */
  gpuBytes: number;
  width: number;
  height: number;
  sounds: number;
}

export interface Perf {
  readonly data: PerfData;
  /** Name of the graphics card, shown once. */
  setCard(name: string): void;
  /** Call once per drawn frame, with performance.now(). */
  frame(nowMs: number): void;
  readonly visible: boolean;
}
