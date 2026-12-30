import type { Vector3 } from 'three/webgpu';
import { clamp } from '../core/math';
import type { Weather } from '../core/weather';
import type { WaterPoint, Waves } from '../ocean/waves';

const PLACES = 18;
const NEAREST = 16;
const FARTHEST = 130;
/** A crest breaks when the water in it runs faster than this share of what its height allows. */
const REST = 5;

interface Spot { x: number; z: number; ready: number; rise: number }

/** Looks at the water round you for crests that are steep enough to tear and fall. */
export class Crests {
  private readonly spots: Spot[] = Array.from({ length: PLACES }, () => ({ x: Infinity, z: 0, ready: 0, rise: 0 }));
  private readonly water: WaterPoint = { height: 0, vx: 0, vy: 0, vz: 0 };

  constructor(private readonly waves: Pick<Waves, 'sample'>, private readonly random: () => number, private readonly found: (x: number, y: number, z: number, strength: number) => void) {}

  update(time: number, eye: Vector3, weather: Weather): void {
    const { water } = this;
    for (const spot of this.spots) {
      const far = Math.hypot(spot.x - eye.x, spot.z - eye.z);
      if (!(far < FARTHEST * 1.3)) this.move(spot, eye);
      this.waves.sample(spot.x, spot.z, time, water);
      if (water.vy > 0) { spot.rise = Math.max(spot.rise, water.vy); continue; }
      const { rise } = spot;
      spot.rise = 0;
      if (rise === 0 || time < spot.ready || water.height < 0.32 * weather.waveHeight) continue;
      const along = water.vx * weather.windX + water.vz * weather.windZ;
      // Steep water runs forward fast at its top and rose quickly before it.
      const steep = (along + 0.6 * rise) / (2.1 * Math.sqrt(Math.max(1, weather.waveHeight)));
      if (steep < 1) continue;
      spot.ready = time + REST;
      this.found(spot.x, water.height, spot.z, clamp((steep - 1) * 1.4 + 0.3, 0.3, 1));
      this.move(spot, eye);
    }
  }

  private move(spot: Spot, eye: Vector3): void {
    const way = this.random() * Math.PI * 2;
    const far = NEAREST + (FARTHEST - NEAREST) * this.random() ** 1.5;
    spot.x = eye.x + Math.cos(way) * far;
    spot.z = eye.z + Math.sin(way) * far;
    spot.rise = 0;
  }
}
