import { Matrix4, type WebGPURenderer } from 'three/webgpu';
import { RAD } from '../core/math';
import type { Weather } from '../core/weather';
import { settings } from '../settings/store';
import { BoatSea, type WaterPatch, type WaterPoint } from './boat-sea';
import type { FoamRules } from './foam-maps';
import { SeaMaps } from './sea-maps';
import { ShoreWaves } from './shore';
import { createSpectrum } from './spectrum';
import type { WakeRules } from './wake-maps';

export type { WaterPatch, WaterPoint } from './boat-sea';
export { MEETING } from './spectrum';

/** Share of the storm's full wave height at the opening, from the storm plan. */
const OPENING_SHARE = 9.5 / 12;
const WARM_SECONDS = 14;
const SHAPING = ['sea.wavePeriod', 'sea.waveDirection', 'sea.spread', 'sea.peakFactor', 'sea.swellPeriod', 'sea.swellDirection', 'sea.waveSpeed', 'sea.seed', 'sea.openingWave', 'sea.shoalStrength', 'sea.cliffBounce'] as const;

/** The storm sea. One recipe feeds the graphics card, which draws it, and the processor, which floats the boat on it. */
export class Waves {
  readonly maps: SeaMaps;
  private readonly boat = new BoatSea();
  readonly shore = new ShoreWaves();
  private changed = true;
  /** 0 while the opening plays, because its camera and big wave need the boat in one exact place. */
  currentShare = 1;
  /** `shift` is how far the wind has pushed the foam since the start. */
  readonly foam: FoamRules = { x: 0, z: 0, shiftX: 0, shiftZ: 0, delta: 0, chop: 1, breakPoint: 0, life: 12, size: 500, churn: 0 };
  /** What the boat does to the water. The world fills this in each frame. */
  readonly wake: WakeRules = { x: 0, z: 0, boatX: 0, boatZ: 0, toBoat: new Matrix4(), delta: 0, chop: 1, speed: 0, wash: 0, strength: 0 };

  constructor(renderer: WebGPURenderer) {
    this.maps = new SeaMaps(renderer);
    for (const id of SHAPING) settings.on(id, () => { this.changed = true; });
  }

  /** Sets today's wave heights. Call once per frame, before physics. */
  setHeights(storm: number, swell: number): void {
    this.boat.storm = storm;
    this.boat.swell = swell;
    this.boat.chop = settings.num('sea.choppiness');
    this.boat.shortest = settings.num('boat.shortWaves');
    const towards = settings.num('sea.currentDirection') * RAD;
    const current = settings.num('sea.current') * this.currentShare;
    this.boat.currentX = Math.sin(towards) * current;
    this.boat.currentZ = -Math.cos(towards) * current;
    if (this.changed) this.build();
  }

  /** Works ahead a little for the boat. Call once per frame. */
  prepare(time: number): void {
    this.boat.prepare(time);
  }

  /** Makes the water and foam that are drawn. `x` and `z` are where you look from. */
  draw(time: number, delta: number, x: number, z: number, weather: Weather): void {
    const drift = settings.num('foam.drift') * weather.meanWind * delta;
    const { foam } = this;
    foam.x = x;
    foam.z = z;
    foam.shiftX += weather.windX * drift;
    foam.shiftZ += weather.windZ * drift;
    foam.delta = Math.min(delta, 0.25);
    foam.chop = this.boat.chop;
    foam.breakPoint = settings.num('foam.breakPoint');
    foam.churn = Math.min(1, weather.waveHeight / 6) * settings.num('foam.contact');
    foam.life = settings.num('foam.life');
    foam.size = settings.num('foam.mapReach') / 2;
    this.wake.delta = delta;
    this.wake.chop = this.boat.chop;
    this.maps.update(time, this.boat.storm, this.boat.swell, foam, this.wake);
  }

  /** Runs the last stretch of storm unseen, so the sea already carries old foam when you arrive. */
  warm(time: number, x: number, z: number, weather: Weather): void {
    this.maps.clearFoam();
    this.wake.strength = 0;
    const step = 0.25;
    for (let t = time - WARM_SECONDS; t < time; t += step) this.draw(t, step, x, z, weather);
  }

  sample(x: number, z: number, time: number, out: WaterPoint): WaterPoint {
    return this.boat.sample(x, z, time, out);
  }

  samplePatch(patch: WaterPatch, time: number): void {
    this.boat.samplePatch(patch, time);
  }

  private build(): void {
    this.changed = false;
    const speed = settings.num('sea.waveSpeed');
    const spectrum = createSpectrum({
      period: settings.num('sea.wavePeriod'),
      direction: settings.num('sea.waveDirection'),
      spread: settings.num('sea.spread'),
      peakFactor: settings.num('sea.peakFactor'),
      swellPeriod: settings.num('sea.swellPeriod'),
      swellDirection: settings.num('sea.swellDirection'),
      speed,
      seed: settings.num('sea.seed'),
      openingStorm: settings.num('sea.waveHeight') * OPENING_SHARE,
      openingSwell: settings.num('sea.swellHeight'),
      openingTop: settings.num('sea.openingWave'),
    });
    this.shore.build(settings.num('sea.waveDirection'), settings.num('sea.wavePeriod'), settings.num('sea.shoalStrength'), settings.num('sea.cliffBounce'));
    this.maps.setShore(this.shore);
    this.boat.shore = this.shore;
    this.maps.setSpectrum(spectrum, speed);
    this.boat.setSpectrum(spectrum, speed);
  }
}
