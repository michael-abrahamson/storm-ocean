import { Vector3 } from 'three/webgpu';
import type { EventBus, StormEvents } from '../core/events';
import { clamp } from '../core/math';
import type { Weather } from '../core/weather';
import type { WaterPoint, Waves } from '../ocean/waves';
import { settings } from '../settings/store';
import { COAST_LENGTH } from './coast';
import { RUNS, runs } from './land-paint';
import { DROPS, MIST, type Spray, WALL } from './spray';
import { shorePoints, type ShorePoint } from './terrain';

/** Water must rise at least this high, this fast, to throw spray up the rock. */
const LEAST_RISE = 2.4;
const REST = 4;
const CHECKED_PER_FRAME = 40;
/** A hit keeps throwing water up for this long. */
const LASTS = 0.55;
const SEEN = 900;
const HITS = 24;
/** Half width of one splash on the rock, in steps of 4.5 m. */
const SPLASH_WIDE = 4;

interface Place extends ShorePoint { ready: number; /** Fastest rise since the last crest. */ rush: number }
interface Hit { place: Place; height: number; strength: number; age: number }

/** Watches the cliff foot. Where a wave really arrives, it throws a wall of water up the rock and tells the rest of the scene. */
export class Surf {
  private readonly places: Place[] = shorePoints(9).map((point) => ({ ...point, ready: 0, rush: 0 }));
  private readonly hits: Hit[] = Array.from({ length: HITS }, () => ({ place: this.places[0], height: 0, strength: 0, age: LASTS }));
  private readonly water: WaterPoint = { height: 0, vx: 0, vy: 0, vz: 0 };
  private readonly at = new Vector3();
  private readonly size = new Vector3();
  private readonly speed = new Vector3();
  private next = 0;
  private nextHit = 0;

  constructor(private readonly waves: Waves, private readonly spray: Spray, private readonly events: EventBus<StormEvents>) {}

  reset(): void {
    for (const place of this.places) place.ready = place.rush = 0;
    for (const hit of this.hits) hit.age = LASTS;
    (runs.image.data as Float32Array).fill(-1000);
    runs.needsUpdate = true;
  }

  update(time: number, delta: number, eye: Vector3, weather: Weather): void {
    for (let n = 0; n < CHECKED_PER_FRAME; n++) {
      const place = this.places[this.next];
      this.next = (this.next + 1) % this.places.length;
      const { height, vx, vy, vz } = this.waves.sample(place.x + place.outX * 5, place.z + place.outZ * 5, time, this.water);
      if (vy > 1) place.rush = Math.max(place.rush, vy * 0.6 - (vx * place.outX + vz * place.outZ));
      // The crest is here when the water stops rising.
      if (vy > 0.4 || place.rush === 0) continue;
      const { rush } = place;
      place.rush = 0;
      if (time < place.ready || height < 1.2 || rush < LEAST_RISE) continue;
      this.strike(place, height, clamp((rush + height * 0.6) / 10, 0.12, 1), time);
    }
    for (const hit of this.hits) if (hit.age < LASTS) this.throwUp(hit, delta, eye, weather);
  }

  private strike(place: Place, height: number, strength: number, time: number): void {
    place.ready = time + REST + 3 * (1 - strength);
    this.events.emit('surf', { x: place.x + place.outX * 4, y: height, z: place.z + place.outZ * 4, strength });
    const hit = this.hits[this.nextHit];
    this.nextHit = (this.nextHit + 1) % HITS;
    hit.place = place;
    hit.height = height;
    hit.strength = strength;
    hit.age = 0;
    // The rock remembers when it was hit and how high, so white water can pour back down there.
    const top = height + settings.num('cliff.splashHeight') * strength ** 1.4 * 0.75;
    const data = runs.image.data as Float32Array;
    const middle = (place.along / COAST_LENGTH) * RUNS;
    for (let k = -SPLASH_WIDE; k <= SPLASH_WIDE; k++) {
      const i = Math.floor(middle) + k;
      if (i < 0 || i >= RUNS) continue;
      // Rounded at the sides, down to nothing.
      const now = top * Math.sqrt(1 - (k / SPLASH_WIDE) ** 2);
      const left = data[i * 4 + 1] * Math.exp((data[i * 4] - time) / Math.max(0.1, settings.num('cliff.runoff')));
      if (left > now) continue;
      data[i * 4] = time;
      data[i * 4 + 1] = now;
    }
    runs.needsUpdate = true;
  }

  /** A tall sheet first, then heavy drops, and mist that hangs and blows off. */
  private throwUp(hit: Hit, delta: number, eye: Vector3, weather: Weather): void {
    const { place, height, strength } = hit;
    const share = Math.min(delta, LASTS - hit.age) / LASTS;
    hit.age += delta;
    this.at.set(place.x + place.outX * 3.5, height * 0.8, place.z + place.outZ * 3.5);
    const far = this.at.distanceTo(eye);
    if (far > SEEN) return;
    const amount = settings.num('cliff.splashAmount') * settings.num('foam.sprayAmount') * strength * clamp(280 / far, 0.2, 1) * share;
    // Speed that carries water to the chosen height, and a bit more for what the air takes.
    const up = Math.sqrt(2 * 9.81 * settings.num('cliff.splashHeight') * strength ** 1.4) * 1.55 * (1 - 0.5 * (hit.age / LASTS));
    this.speed.set(place.outX * 2.2 + weather.windX * 2, up, place.outZ * 2.2 + weather.windZ * 2);
    this.size.set(4.8, 0.8, 4.8);
    this.spray.burst(this.at, this.size, this.speed, 3.4, 2.4 + 2.2 * strength, 420 * amount, WALL);
    this.spray.burst(this.at, this.size, this.speed, 5, 4, 380 * amount, DROPS);
    this.speed.multiplyScalar(0.75);
    this.spray.burst(this.at, this.size, this.speed, 4, 6, 110 * amount, MIST);
  }
}
