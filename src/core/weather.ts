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
/** The thunderstorm of the opening: how far its clouds reach behind you at first, and when the clearing is over, metres. */
const STORM_BEHIND = 7000;
const STORM_GONE = -1500;
const STORM_WIDE = 60_000;
/** Seconds after the clearing in which the first squall may come into sight, and seconds until the sea is at its calmest. */
const SQUALL_SHOWS = 18;
const SEA_SETTLES = 25;
/**
 * Strikes of the opening: second, compass bearing, distance in metres, and the shape of the channel. The camera looks west, so three flash behind you.
 * The times leave room for the thunder: it comes three seconds later for each kilometre. The last three come while the storm leaves, farther and farther away.
 */
const OPENING_STRIKES = [[0.5, 75, 800, 0], [3, 257, 2400, 0], [5.6, 100, 1100, 1], [8.2, 277, 2300, 2], [10.8, 262, 4200, 3], [13.4, 279, 1900, 4], [16, 264, 2900, 1], [18.7, 258, 5200, 2],
  [21.8, 271, 1500, 3], [25, 254, 3300, 4], [28.4, 280, 2100, 0], [31.6, 95, 1300, 1], [34.8, 263, 2600, 2], [38.2, 275, 1700, 4], [43, 256, 4300, 1], [50, 262, 6800, 3], [60, 246, 9500, 0]] as const;
/** After the thunderstorm wind and waves ease this much, until the first squall. */
const EASED_WIND = 0.35;
const EASED_WAVES = 0.3;
/** Light goes down to 2 percent over the distance you can see. */
export const SIGHT = 3.912;
/** Squalls of the approved storm: minute they arrive, strength, and length next to the slider. */
const SQUALLS = [[2.6, 1, 1], [4.3, 1, 1.1], [6.42, 1.15, 1.8]] as const;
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
  /** The thunderstorm of the opening at the boat, 1 to 0. */
  thunderstorm = 0;
  /** How thick the rain of the thunderstorm hangs in the air, next to that of a squall. */
  private murk = 0;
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
  readonly squall = { front: 0, length: 1, power: 0, size: 1, side: 0, thick: 1 };
  /** 0 to 1, how much of the squall is on the boat. */
  squallHere = 0;

  /** The next strike of lightning, or the one that is flashing now. */
  readonly strike = { x: 0, y: 1300, z: 0, distance: 9000, shape: -1 };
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
    // The sea calms down last: it starts halfway through the clearing.
    const clearing = settings.num('storm.clearingLength');
    const open = settings.num('storm.openingLength') + clearing;
    const eased = auto ? smoothstep(open - clearing / 2, open + SEA_SETTLES, this.minute * 60) * (1 - smoothstep(SQUALLS[0][0] - 0.6, SQUALLS[0][0], this.minute)) : 0;
    this.meanWind = auto ? CALM_WIND * (1 - EASED_WIND * eased) * windScale + settings.num('storm.squallWind') * here * this.squall.size : settings.num('storm.windSpeed');
    this.travelled += this.meanWind * settings.num('storm.gustTravel') * delta;
    this.gustRange = this.meanWind * (auto ? 0.13 + 0.2 * here : 0.25) * (settings.num('storm.gustiness') / 0.35);
    this.wind = this.windAt(this.x, this.z);

    const rain = settings.num('rain.amount');
    const falling = (rate: number) => clamp((rate / HEAVIEST_RAIN) * rain * 2, 0, 1);
    this.rain = auto ? falling(CALM_RAIN + settings.num('rain.squallRate') * here * this.squall.size) : clamp(rain, 0, 1);
    // The slider can ask for more rain than there are drops. The clearing starts from what you see, so the rain gets thinner from its first second.
    if (this.thunderstorm > 0) this.rain = mix(falling(CALM_RAIN), falling(settings.num('rain.squallRate')), this.thunderstorm);
    this.cloud = auto ? 0.38 + 0.09 * smoothNoise(21, this.minute * 1.1) : settings.num('clouds.cover');
    // In the calm after the opening the sky stays open.
    this.moon = auto ? Math.min(1 - here, mix(sample(this.minute, MOON), 1, eased)) : 0;
    this.waveHeight = settings.num('sea.waveHeight') * (auto ? (sample(this.minute, WAVES) / PLAN_WAVES) * (1 - EASED_WAVES * eased) : 1);
    this.clearVisibility = settings.num('rain.visibility') * (auto ? 1 : mix(1.3, 0.5, this.rain));
    this.visibility = 1 / (1 / this.clearVisibility + (this.murk || here) / settings.num('rain.squallVisibility'));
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
    squall.thick = 1;
    this.thunderstorm = 0;
    this.murk = 0;
    const until = auto ? settings.num('storm.openingLength') : 0;
    const seconds = this.minute * 60;
    const clearing = settings.num('storm.clearingLength');
    const cleared = until + clearing;
    if (until > 0 && seconds < cleared) {
      // It lies all round you. Then the rain gets thinner, you see farther and farther, and the clouds break up while their back edge comes over.
      const gone = clamp((seconds - until) / clearing, 0, 1);
      squall.size = 1;
      squall.length = STORM_WIDE;
      squall.front = this.x * this.runX + this.z * this.runZ + STORM_WIDE - mix(STORM_BEHIND, STORM_GONE, smoothstep(0, 1, gone));
      squall.power = 1 - smoothstep(0.12, 1, gone);
      squall.side = -1e6;
      this.thunderstorm = 1 - smoothstep(0, 0.85, gone);
      // Equal steps in time make the sight grow by equal shares. Otherwise all of the air would seem to clear in the last seconds.
      const clear = settings.num('rain.visibility');
      const sight = clear * (Math.min(clear, settings.num('rain.openingVisibility')) / clear) ** (1 - smoothstep(0.05, 0.95, gone));
      this.murk = Math.max(1e-6, (1 / sight - 1 / clear) * settings.num('rain.squallVisibility'));
      squall.thick = this.murk / Math.max(0.001, squall.power);
      return this.thunderstorm;
    }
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
      squall.power = smoothstep(SEEN_FROM, SEEN_FULLY, away) * (until > 0 ? smoothstep(cleared, cleared + SQUALL_SHOWS, this.minute * 60) : 1);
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
    if (settings.num('storm.openingLength') > 0 && before * 60 < OPENING_STRIKES[OPENING_STRIKES.length - 1][0]) {
      if (!flashing) this.strikeInTheOpening(before * 60);
    } else for (let i = 0; i < count && !flashing; i++) {
      const random = createRng(settings.num('storm.seed') * 31 + i);
      const minute = ((i + 0.31 + (random() - 0.5) * 0.06) / count) * 10;
      if (minute <= before) continue;
      this.strike.shape = -1;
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
    this.glow();
  }

  /** Puts the next strike of the opening in its place ahead of time, because the clouds need a second to light up there. */
  private strikeInTheOpening(before: number): void {
    const next = OPENING_STRIKES.find(([second]) => second > before);
    if (!next) return;
    const [second, bearing, distance, shape] = next;
    const { strike } = this;
    strike.distance = distance;
    strike.shape = shape;
    strike.x = this.x + Math.sin(bearing * RAD) * distance;
    strike.z = this.z - Math.cos(bearing * RAD) * distance;
    strike.y = settings.num('clouds.base') + 250;
    if (second > this.minute * 60) return;
    this.flashAge = 0;
    this.strikes++;
  }

  private glow(): void {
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
