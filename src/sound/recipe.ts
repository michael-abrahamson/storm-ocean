import type { BedName, HitName } from './clips';

/**
 * The approved mix, taken from design/sound/src. Levels are in dB. Places on the boat are in the model's own axes:
 * x forward, y up, z to starboard. The recipes counted x to the right and z to the stern, so `aboard` turns them.
 */
export type Group = 'sea' | 'break' | 'hull' | 'cliff' | 'wind' | 'wires' | 'rain' | 'boat' | 'creaks' | 'light' | 'birds' | 'thunder' | 'room';
/** How a sound reaches you: through open air, from far over the waves, through the steel, from the roof above, only at your ears, or inside the cabin. */
export type Way = 'air' | 'far' | 'steel' | 'roof' | 'ear' | 'cabin';
export type Mood = 'true' | 'filmic' | 'close';
export type Place = readonly [x: number, y: number, z: number];
type Levels = Partial<Record<Group, number>>;

export const aboard = (right: number, up: number, aft: number): Place => [-aft, up, right];
/** The recipes were levelled for a person who stands here. */
export const DECK_EAR = aboard(0, 4.5, 0);

export const BASE: Record<Group, number> = { sea: -10, break: -2, hull: 2, cliff: -5, wind: -9, wires: -9, rain: -5, boat: -9, creaks: -9, light: -14, birds: -14, thunder: -9, room: 0 };
/** The slider of each group. The approved mix is at its default. */
export const SLIDER: Record<Group, string | null> = { sea: 'sound.sea', break: 'sound.breakers', hull: 'sound.hull', cliff: 'sound.cliff', wind: 'sound.wind', wires: 'sound.rigging', rain: 'sound.rain', boat: 'sound.engine', creaks: 'sound.creaks', light: 'sound.lightHum', birds: 'sound.birds', thunder: 'sound.thunder', room: null };
/** The approved clip was made for one gust and one slam. In a storm that goes on, both need a little more to stand out from behind the boat. */
export const OUTSIDE: Levels = { boat: -4, creaks: -2, hull: 1, sea: -3, break: 2, wind: 8, wires: 6 };
export const WHEELHOUSE: Levels = { boat: -4, creaks: -2, hull: 4, break: 0, cliff: 0, sea: -3, wind: 2, wires: 1 };

export interface MoodMix { levels: Levels; echo: number; steel: number; dip: number; tone: readonly (readonly [type: BiquadFilterType, hertz: number, gain: number])[]; glue: readonly [threshold: number, ratio: number] }
export const MOODS: Record<Mood, MoodMix> = {
  true: { levels: {}, echo: 1, steel: 0, dip: 1, tone: [['lowshelf', 90, 0], ['peaking', 420, 0], ['highshelf', 6500, 0]], glue: [0, 1] },
  filmic: { levels: { hull: 3, cliff: 6, thunder: 6, break: 2, sea: -2, wind: -2, wires: -2, rain: -3, boat: -1, creaks: -1 }, echo: 1.8, steel: 0, dip: 0.55, tone: [['lowshelf', 90, 4], ['peaking', 420, -2], ['highshelf', 6500, 1.5]], glue: [-26, 2.2] },
  close: { levels: { hull: 4, boat: 3, creaks: 6, wind: 1, wires: 6, break: 3, cliff: -4, sea: -6, thunder: -6, rain: -1, birds: -8 }, echo: 0.5, steel: 3, dip: 0.5, tone: [['lowshelf', 60, 2.5], ['peaking', 2600, 3], ['highshelf', 6500, 0]], glue: [-20, 1.6] },
};

/** What the beds listen to. All numbers are near 0 to 1, where 1 is the storm of the approved clip. */
export interface Drive {
  wind: number; rain: number; swell: number; open: number; engine: number; rate: number;
  drainPort: number; drainStar: number; deck: number; slop: number; wipers: number; dripping: number;
}
export interface BedRecipe {
  clip: BedName; group: Group; way: Way; level: number;
  /** Degrees from where the wind comes from: a wide sound all round you. */
  round?: number;
  /** A place on the boat. */
  at?: Place;
  /** The foot of the cliff nearest to you. */
  foot?: true;
  echo?: number;
  loud(now: Drive): number;
  speed?: true;
}
export const BEDS: readonly BedRecipe[] = [
  { clip: 'sea', group: 'sea', way: 'air', level: -23, round: 75, loud: (n) => 0.75 + 0.25 * n.open },
  { clip: 'roar', group: 'sea', way: 'air', level: -26, round: 140, loud: (n) => (0.45 + 0.75 * n.swell) * (0.4 + 0.6 * n.open) },
  { clip: 'rumble', group: 'sea', way: 'air', level: -30, round: 180, loud: (n) => 0.4 + 0.8 * n.swell },
  { clip: 'slop', group: 'hull', way: 'air', level: -37, at: aboard(-4.5, 0.4, -2), loud: (n) => n.slop },
  { clip: 'gusts', group: 'wind', way: 'air', level: -21, round: 75, loud: (n) => n.wind * (0.4 + 0.6 * n.open) },
  { clip: 'whistle', group: 'wires', way: 'air', level: -24, at: aboard(-1.5, 9, -4), loud: (n) => n.wind },
  { clip: 'rattle', group: 'wires', way: 'air', level: -27, at: aboard(2, 8, 2), loud: (n) => n.wind },
  { clip: 'howl', group: 'wind', way: 'air', level: -26, at: aboard(1.5, 5.5, 5), loud: (n) => n.wind ** 1.2 },
  { clip: 'cloth', group: 'wind', way: 'air', level: -30, at: aboard(1.8, 3.6, 5.5), loud: (n) => n.wind },
  { clip: 'rainSea', group: 'rain', way: 'air', level: -28, round: 75, loud: (n) => n.rain },
  { clip: 'rainMetal', group: 'rain', way: 'roof', level: -22, at: aboard(0, 3, -1), loud: (n) => n.rain },
  { clip: 'rainGlass', group: 'rain', way: 'roof', level: -30, at: aboard(0, 5.5, 2.5), loud: (n) => n.rain },
  { clip: 'diesel', group: 'boat', way: 'air', level: -22, at: aboard(0.8, 7, 4.5), loud: (n) => n.engine, speed: true },
  { clip: 'engineRoom', group: 'boat', way: 'steel', level: -25, at: aboard(0.3, 1, 5), loud: (n) => n.engine, speed: true },
  { clip: 'drain', group: 'hull', way: 'air', level: -24, at: aboard(-3.6, 1.6, -1), loud: (n) => n.drainPort },
  { clip: 'drain', group: 'hull', way: 'air', level: -24, at: aboard(3.6, 1.6, 2), loud: (n) => n.drainStar },
  { clip: 'runAft', group: 'hull', way: 'air', level: -25, at: aboard(0, 2, 4), loud: (n) => n.deck },
  { clip: 'drips', group: 'hull', way: 'air', level: -34, at: aboard(1, 4, 1), loud: (n) => n.dripping },
  { clip: 'surge', group: 'cliff', way: 'far', level: -36, foot: true, echo: 0.2, loud: () => 1 },
  { clip: 'wipers', group: 'boat', way: 'roof', level: -34, at: aboard(0.5, 5.6, 2.4), loud: (n) => n.wipers },
];

/** Order of the live outputs in live.worklet.ts. */
export interface LiveRecipe { group: Group; way: Way; level: number; round?: number; at?: Place; lantern?: true }
export const LIVE: readonly LiveRecipe[] = [
  { group: 'wires', way: 'air', level: -28, at: aboard(-1, 9, 0) },
  { group: 'wires', way: 'air', level: -28, at: aboard(1.8, 9, -3) },
  { group: 'boat', way: 'steel', level: -28, at: aboard(0, -1.8, 9.7) },
  { group: 'boat', way: 'air', level: -27, at: aboard(0, 0, 11) },
  { group: 'boat', way: 'air', level: -30, at: aboard(0.8, 8, 4.5) },
  { group: 'rain', way: 'roof', level: -27, at: aboard(-2.6, 3, 0) },
  { group: 'rain', way: 'roof', level: -27, at: aboard(2.6, 3, 0) },
  { group: 'rain', way: 'ear', level: -31, round: 0 },
  { group: 'rain', way: 'air', level: -35, round: 0 },
  { group: 'light', way: 'air', level: -32, lantern: true },
  { group: 'creaks', way: 'steel', level: -28, at: aboard(0, 1.5, -3) },
  { group: 'room', way: 'cabin', level: -45, round: 120 },
];

/** One layer of a hit. */
export interface Layer {
  clip: HitName; level: number; group: Group; way: Way;
  /** Seconds after the hit itself. */
  after?: number;
  rate?: number;
  /** The distance at which the level is right, metres. */
  from: number;
  /** Metres above the place of the hit. */
  up?: number;
  echo?: number;
  /** A place on the boat, in place of the place of the hit. */
  at?: Place;
  /** How far it runs along the boat in a second. */
  run?: Place;
  /** Only when the hit is at least this strong. */
  least?: number;
  /** Never dropped for being the quietest before others of the same loudness. */
  lead?: true;
}
const deck = (o: Omit<Layer, 'from' | 'group'> & { group?: Group }): Layer => ({ group: 'hull', from: 9, ...o });
export const SLAM: readonly Layer[] = [
  deck({ clip: 'slamSteel', level: -11, way: 'steel', at: aboard(0, 1.5, -7), lead: true }),
  deck({ clip: 'steelBoom', level: -13, way: 'steel', rate: 0.9, at: aboard(0, 1.5, -7), least: 0.6 }),
  deck({ clip: 'bowThump', level: -15, way: 'air', lead: true }),
  deck({ clip: 'thrown', level: -17, way: 'air', rate: 0.72, after: 0.02 }),
  deck({ clip: 'sheet', level: -16, way: 'air', after: 0.6, at: aboard(1.5, 2, -4), run: aboard(-0.6, 0, 2.6), least: 0.5 }),
  deck({ clip: 'thrown', level: -19, way: 'air', rate: 0.9, after: 0.6, at: aboard(1.5, 2, -3), least: 0.5 }),
  deck({ clip: 'chain', level: -24, way: 'air', group: 'creaks', after: 0.06, at: aboard(-2.2, 3, -2.5) }),
  deck({ clip: 'gear', level: -24, way: 'air', group: 'creaks', after: 0.1, at: aboard(2.4, 3, 3.5) }),
  deck({ clip: 'groan', level: -23, way: 'air', group: 'creaks', after: 0.4, at: aboard(1.5, 1.5, -1) }),
];
export const SLAP: readonly Layer[] = [
  deck({ clip: 'slap', level: -15, way: 'air', lead: true }),
  deck({ clip: 'slapSteel', level: -16, way: 'steel', lead: true }),
  deck({ clip: 'gear', level: -27, way: 'air', group: 'creaks', after: 0.05, at: aboard(2.4, 3, 3.5), least: 0.4 }),
];
export const ROCK: readonly Layer[] = [
  deck({ clip: 'crack', level: -11, way: 'air', lead: true }),
  deck({ clip: 'slamSteel', level: -8, way: 'steel', lead: true }),
  deck({ clip: 'groan', level: -16, way: 'steel', after: 0.15 }),
];
const FAR = 350;
export const SURF: readonly Layer[] = [
  { clip: 'cliffThump', level: -15, group: 'cliff', way: 'far', from: FAR, echo: 1, lead: true },
  { clip: 'boom', level: -13, group: 'cliff', way: 'far', from: FAR, echo: 0.6, least: 0.45, lead: true },
  { clip: 'crack', level: -15, group: 'cliff', way: 'far', from: FAR, echo: 1, least: 0.4 },
  { clip: 'burst', level: -14, group: 'cliff', way: 'far', from: FAR, up: 14, after: 0.03, echo: 0.4 },
  { clip: 'sprayFall', level: -27, group: 'cliff', way: 'far', from: FAR, up: 14, after: 1.2, echo: 0.3, least: 0.4 },
  { clip: 'pourBack', level: -22, group: 'cliff', way: 'far', from: FAR, after: 1.3, echo: 0.4, least: 0.4 },
];
export const CREST: readonly Layer[] = [
  { clip: 'fall', level: -13, group: 'break', way: 'air', from: 25, lead: true },
  { clip: 'fizz', level: -26, group: 'break', way: 'air', from: 25, after: 0.4 },
  { clip: 'foam', level: -24, group: 'sea', way: 'air', from: 14, after: 1.6 },
];
export const THUNDER: readonly Layer[] = [
  { clip: 'thunder', level: -18, group: 'thunder', way: 'far', from: 9000, echo: 0.3, after: 0.35, lead: true },
  { clip: 'thunderFar', level: -25, group: 'thunder', way: 'far', from: 9000, echo: 0.3, after: 1.8, rate: 0.92, lead: true },
  { clip: 'farRoll', level: -24, group: 'thunder', way: 'far', from: 9000, echo: 0.3, lead: true },
];
/** The strikes of the opening are closer: a crackle, then the long roll. */
export const NEAR_THUNDER: readonly Layer[] = [
  { clip: 'nearThunder', level: -5, group: 'thunder', way: 'far', from: 2600, echo: 0.5, lead: true },
  { clip: 'thunder', level: -20, group: 'thunder', way: 'far', from: 5000, echo: 0.4, after: 1.4 },
  { clip: 'farRoll', level: -24, group: 'thunder', way: 'far', from: 5000, echo: 0.4, after: 0.8 },
];
/** Small sounds that come now and then, more often when she moves hard. */
export const CREAKS: readonly Layer[] = [
  deck({ clip: 'groan', level: -30, way: 'air', group: 'creaks', at: aboard(-1, 1.5, -2) }),
  deck({ clip: 'rope', level: -31, way: 'air', group: 'creaks', at: aboard(-1.8, 4, 2.5) }),
  deck({ clip: 'chain', level: -31, way: 'air', group: 'creaks', at: aboard(-2.2, 3, -2.5) }),
  deck({ clip: 'gear', level: -32, way: 'air', group: 'creaks', at: aboard(2.4, 3, 3.5) }),
];
export const GULL: Layer = { clip: 'gull', level: -18, group: 'birds', way: 'air', from: 11 };
