import plan from './storm-plan.json';
import { settings } from '../settings/store';
import { gust, GUST_SPEED, HILL } from './gusts';
import { clamp, mix, RAD, smoothstep } from './math';
import { createRng, smoothNoise } from './rng';

const rows = plan.rows as number[][];
const MOON = 5;
const WAVES = 6;
/** The plan was drawn for these strengths. The sliders scale it from there. */
const PLAN_WIND = 30;
const PLAN_WAVES = 12;
/** Wind between the squalls when the slider says 30. */
const CALM_WIND = 19;
/** Millimetres an hour that count as the full number of drops. */
const HEAVIEST_RAIN = 42;
const CALM_RAIN = 0.3;
const OPENING_RAIN = 0.8;
const OPENING_VISIBILITY = 280;
/** Light goes down to 2 percent over the distance you can see. */
export const SIGHT = 3.912;
/** Squalls of the approved storm: minute they arrive, strength, and length next to the slider. */
const SQUALLS = [[1.62, 1, 1], [4.04, 1, 1.1], [6.42, 1.15, 1.8]] as const;
/** A squall runs over the sea at this speed, m/s. */
export const SQUALL_SPEED = 22;
/** Farther away than this a squall is not drawn yet. */
const SEEN_FROM = 3400;
const SEEN_FULLY = 1900;
/** A squall is a cell with a side. It reaches this far past you on the moon's side, and spreads over the moon when it arrives. */
const SIDE_FAR = 700;
const SIDE_HERE = 6500;
const FLASH_SECONDS = 1.1;

/** The one weather state. Sea, boat, birds, rain, light and sound all read it. */
export class Weather {
  /** Minutes into the ten-minute storm. */
  minute = 0;
  /** Wind at the boat at this moment, gusts included, m/s. */
  wind = 0;
  meanWind = 0;
  /** Where the wind blows to, world x and z, length 1. */
  windX = 0;
  windZ = 0;
  /** 0 to 1. */
  rain = 0;
  cloud = 0;
  /** How open the sky is round the moon, 0 to 1. The clouds decide where the light really falls. */
  moon = 0;
  /** Significant wave height of the wind sea, metres. */
  waveHeight = 0;
  /** How far you can see at the boat, metres. */
  visibility = 0;
  /** The same without the squall. */
  clearVisibility = 0;
  /** The heavy shower that hides the lighthouse at the start of the opening, 1 to 0. */
  openingShower = 0;
  /** Where the boat is. The world fills this in, so gusts and squalls reach the boat after they cross the sea. */
  x = 0;
  z = 0;

  /** Steady way of the wind, for gusts and squalls. */
  runX = 1;
  runZ = 0;
  /** How far gusts have travelled, metres. */
  travelled = 0;
  /** Gusts add this much at most, m/s. */
  gustRange = 0;
  /** The squall that is nearest now: place of its front along the wind, its length in metres, how much of it shows, and where it ends on the side of the moon. */
  readonly squall = { front: 0, length: 1, power: 0, size: 1, side: 0 };
  /** 0 to 1, how much of the squall is on the boat. */
  squallHere = 0;

  /** The next strike of lightning, or the one that is flashing now. */
  readonly strike = { x: 0, y: 1300, z: 0, distance: 9000 };
  flash = 0;
  /** Counts strikes, so others can see a new one. */
  strikes = 0;
  private flashAge = Infinity;

  reset(): void {
    this.minute = settings.num('storm.minute');
    this.flashAge = Infinity;
    this.travelled = settings.num('storm.seed') * 911;
  }

  update(time: number, delta: number): void {
    const auto = settings.bool('storm.auto');
    const before = this.minute;
    if (auto) this.minute = Math.min(10, this.minute + (delta / 60) * settings.num('storm.speed'));
    const straight = settings.num('storm.windDirection') * RAD;
    this.runX = -Math.sin(straight);
    this.runZ = Math.cos(straight);
    const from = straight + 6 * RAD * smoothNoise(13, time / 14);
    this.windX = -Math.sin(from);
    this.windZ = Math.cos(from);

    const here = this.findSquall(auto);
    this.squallHere = here;
    const windScale = settings.num('storm.windSpeed') / PLAN_WIND;
    this.meanWind = auto ? CALM_WIND * windScale + settings.num('storm.squallWind') * here * this.squall.size : settings.num('storm.windSpeed');
    this.travelled += this.meanWind * settings.num('storm.gustTravel') * delta;
    this.gustRange = this.meanWind * (auto ? 0.13 + 0.2 * here : 0.25) * (settings.num('storm.gustiness') / 0.35);
    this.wind = this.windAt(this.x, this.z);

    const rain = settings.num('rain.amount');
    this.rain = auto ? clamp(((CALM_RAIN + settings.num('rain.squallRate') * here * this.squall.size) / HEAVIEST_RAIN) * rain * 2, 0, 1) : clamp(rain, 0, 1);
    this.rain = Math.max(this.rain, OPENING_RAIN * this.openingShower);
    this.cloud = auto ? 0.38 + 0.09 * smoothNoise(21, this.minute * 1.1) : settings.num('clouds.cover');
    this.moon = auto ? Math.min(1 - here, sample(this.minute, MOON)) : 0;
    this.waveHeight = settings.num('sea.waveHeight') * (auto ? sample(this.minute, WAVES) / PLAN_WAVES : 1);
    this.clearVisibility = settings.num('rain.visibility') * (auto ? 1 : mix(1.3, 0.5, this.rain));
    const open = 1 / (1 / this.clearVisibility + here / settings.num('rain.squallVisibility'));
    this.visibility = mix(open, OPENING_VISIBILITY, this.openingShower);
    this.updateLightning(auto && delta > 0 && this.minute - before < 0.05 ? before : this.minute, delta);
  }

  /** Wind at any place on the sea, gusts included. */
  windAt(x: number, z: number): number {
    return Math.max(0, this.meanWind + this.gustRange * this.gustAt(x, z));
  }

  /** The gust at a place, about -1 to 1. It runs along with the wind. */
  gustAt(x: number, z: number): number {
    const along = x * this.runX + z * this.runZ - this.travelled;
    const across = z * this.runX - x * this.runZ;
    return gust((along / (settings.num('storm.gustLength') * GUST_SPEED)) * HILL, (across / settings.num('storm.gustWidth')) * HILL);
  }

  /** Finds the nearest squall, puts its front in the right place, and answers how much of it is on the boat. */
  private findSquall(auto: boolean): number {
    const { squall } = this;
    const count = auto ? Math.round(settings.num('storm.squalls')) : 0;
    let nearest = Infinity;
    let here = 0;
    squall.power = 0;
    for (let i = 0; i < count; i++) {
      const planned = count === SQUALLS.length ? SQUALLS[i] : ([(10 * (i + 0.5)) / count, 1, 1] as const);
      const since = (this.minute - planned[0]) * 60;
      const seconds = settings.num('storm.squallLength') * planned[2];
      const away = Math.max(-since, since - seconds, 0) * SQUALL_SPEED;
      if (away >= nearest) continue;
      nearest = away;
      squall.size = planned[1];
      squall.length = seconds * SQUALL_SPEED;
      squall.front = this.x * this.runX + this.z * this.runZ + since * SQUALL_SPEED;
      squall.power = smoothstep(SEEN_FROM, SEEN_FULLY, away);
      const over = 1 - smoothstep(seconds * 0.6, seconds * 1.25, since);
      squall.side = this.z * this.runX - this.x * this.runZ - mix(SIDE_FAR, SIDE_HERE, smoothstep(-34, 6, since) * over);
      here = smoothstep(0, settings.num('storm.squallRise'), since) * over;
    }
    return here;
  }

  private updateLightning(before: number, delta: number): void {
    this.flashAge += delta;
    const count = Math.round(settings.num('storm.lightningCount'));
    const flashing = this.flashAge < FLASH_SECONDS;
    for (let i = 0; i < count && !flashing; i++) {
      const random = createRng(settings.num('storm.seed') * 31 + i);
      const minute = ((i + 0.31 + (random() - 0.5) * 0.06) / count) * 10;
      if (minute <= before) continue;
      this.strike.distance = settings.num('storm.lightningDistance') * 1000;
      // Out over the open sea to the south west, where the weather comes from.
      const bearing = (238 + (random() - 0.5) * 50) * RAD;
      this.strike.x = this.x + Math.sin(bearing) * this.strike.distance;
      this.strike.z = this.z - Math.cos(bearing) * this.strike.distance;
      this.strike.y = settings.num('clouds.base') + 500;
      if (minute <= this.minute) {
        this.flashAge = 0;
        this.strikes++;
      }
      break;
    }
    const t = this.flashAge;
    // One strike is a few strokes through the same channel, a tenth of a second or so apart.
    const stroke = (at: number, size: number, fade: number) => (t < at ? 0 : size * Math.exp(-(t - at) / fade));
    this.flash = t < FLASH_SECONDS ? (stroke(0, 0.6, 0.05) + stroke(0.14, 1, 0.07) + stroke(0.38, 0.5, 0.11)) * settings.num('storm.lightningPower') : 0;
  }
}

function sample(minute: number, column: number): number {
  const place = clamp(minute * 12, 0, rows.length - 1);
  const i = Math.min(Math.floor(place), rows.length - 2);
  return mix(rows[i][column], rows[i + 1][column], place - i);
}
