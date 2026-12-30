import { Quaternion, Vector3 } from 'three/webgpu';
import type { BoatBody } from '../boat/body';
import { DeckWater } from '../boat/deck-water';
import type { EventBus, StormEvents } from '../core/events';
import { approach, clamp, smoothstep } from '../core/math';
import { createRng } from '../core/rng';
import type { Weather } from '../core/weather';
import type { WaterPoint, Waves } from '../ocean/waves';
import { map, shoreDistance } from '../scene/terrain';
import { settings } from '../settings/store';
import { Bed } from './bed';
import { Clips } from './clips';
import { Crests } from './crests';
import type { LiveMessage, LiveState } from './live.worklet';
import liveCode from './live.worklet.ts?worker&url';
import { type Ears, loudness, Mixer } from './mixer';
import { BEDS, CREAKS, CREST, DECK_EAR, type Drive, GULL, type Layer, LIVE, NEAR_THUNDER, ROCK, SLAM, SLAP, SURF, THUNDER, type Way } from './recipe';
import { Speaker } from './speaker';
import { Voices } from './voices';

/** The wind of the approved clips, m/s. */
const STORM_WIND = 26;
/** Thunder from closer than this crackles, metres. */
const NEAR = 6000;
const FULL_SLAM = 0.16;
/** The bow is heard when it starts to throw this much water, and rests this long after it. */
const THROWS = 0.22;
const BOW_RESTS = 2.6;
/** From this strength the bow slams with everything it has. */
const BIG = 0.42;
const HULL_IDLE = 0.36;
/** The surge at the cliff foot was levelled from this distance. */
const FOOT_FROM = 350;
const CREST_SPEED = 11;
/** Smaller turns of the head are not passed on: every turn makes the browser work out all directions again. */
const SAME_LOOK = Math.cos((2 * Math.PI) / 180);
const LEAST_CLIFF = 0.22;
const CLIFF_CALMS = 8;

/** Where you are and what the scene does. The world fills it in every frame. */
export interface Hearing {
  time: number; delta: number; silent: boolean;
  /** Which listening place: 0 anywhere outside, 1 on deck, 2 in the closed wheelhouse. */
  place: 0 | 1 | 2;
  eye: Vector3; ahead: Vector3; up: Vector3; right: Vector3;
  boat: Vector3; turn: Quaternion;
  weather: Weather; body: BoatBody;
  /** How hard the bow throws water, 0 to 1. */
  thrown: number;
  /** Gulls in sight. */
  gulls: number;
}

/** The storm that you hear. The same physics that moves the picture starts every sound. */
export class Sound {
  /** Turned on by tests: every hit that was played. */
  log: { when: number; clip: string; from: number; loud: number; distance: number }[] | null = null;
  private readonly random = createRng(4177);
  private readonly clips = new Clips(this.random);
  private context: BaseAudioContext | null = null;
  private mixer!: Mixer;
  private voices!: Voices;
  private beds: Bed[] = [];
  private live: { node: AudioWorkletNode; speakers: Speaker[]; levels: GainNode[]; awake: boolean[] } | null = null;
  private readonly crests: Crests;
  private readonly ears: Ears = { deck: 0, outside: 1, inside: 0 };
  private readonly drive: Drive = { wind: 0, rain: 0, swell: 0.5, open: 1, engine: 0, rate: 1, drainPort: 0, drainStar: 0, deck: 0, slop: 0, wipers: 0, dripping: 0 };
  private readonly state: LiveState = { wind: 0, growth: 2.6, thickness: 16, rpm: 700, load: 0, covered: 1, rain: 0, lamp: 0, cabin: 0 };
  private readonly water: WaterPoint = { height: 0, vx: 0, vy: 0, vz: 0 };
  private readonly away = new Vector3();
  private readonly spot = new Vector3();
  private readonly foot = new Vector3();
  private readonly back = new Quaternion();
  private readonly deckEar = new Vector3(...DECK_EAR);
  private now: Hearing | null = null;
  private trough = 0;
  private toRock = 1000;
  private lastPlace = -1;
  private footAsked = 0;
  private nextCreak = 3;
  private nextGull = 12;
  private groanIn = Infinity;
  private groanLoud = 0;
  private bowOut = 0;
  private lastThrown = 0;
  private lastBow = { time: -9, strength: 0 };
  private wetness = 0;
  private lastCrest = -9;
  private readonly lastSpin = new Vector3();
  private readonly toldAhead = new Vector3();
  private readonly toldUp = new Vector3();
  /** A cliff hit must stand out more than this. Each hit raises it, and it sinks again, so there are quiet gaps. */
  private cliffBar = 0;

  constructor(events: EventBus<StormEvents>, private readonly waves: Pick<Waves, 'sample'>) {
    this.crests = new Crests(waves, this.random, (x, y, z, strength) => this.crest(x, y, z, strength));
    events.on('slam', (e) => this.slam(e));
    events.on('hit', (e) => this.rock(e));
    events.on('surf', (e) => this.surf(e));
    events.on('lightning', (e) => this.hits(e.distance < NEAR ? NEAR_THUNDER : THUNDER, this.spot.set(e.x, e.y, e.z), false, 1));
  }

  /** `file` may answer later: sounds that have not arrived yet are left out until then. */
  prepare(file: (id: string) => unknown): Promise<void> {
    return this.clips.unpack(file);
  }

  /** Must be called from a key press or click: browsers only allow sound after one. */
  async start(context: BaseAudioContext = new AudioContext({ sampleRate: 48_000, latencyHint: 'balanced' })): Promise<void> {
    if (this.context) return;
    this.context = context;
    await context.audioWorklet.addModule(liveCode);
    this.mixer = new Mixer(context, this.random);
    this.voices = new Voices(this.mixer);
    this.beds = BEDS.map((recipe) => new Bed(this.mixer, this.clips, this.random, recipe));
    const node = new AudioWorkletNode(context, 'storm-live', { numberOfInputs: 0, numberOfOutputs: LIVE.length, outputChannelCount: LIVE.map(() => 1) });
    const speakers = LIVE.map((recipe) => new Speaker(context, recipe.way));
    const levels = LIVE.map((recipe, i) => {
      const level = new GainNode(context, { gain: 0 });
      node.connect(level, i);
      speakers[i].output.connect(this.mixer.input(recipe.group, recipe.way));
      return level;
    });
    this.live = { node, speakers, levels, awake: LIVE.map(() => false) };
  }

  /** Sounds you could hear now. */
  get playing(): number {
    return this.live ? this.voices.used + this.beds.filter((bed) => bed.busy).length + LIVE.length : 0;
  }

  /** The most that can play at once. */
  get capacity(): number {
    return settings.num('sound.voices') + BEDS.length + LIVE.length;
  }

  get dropped(): number {
    return this.live ? this.voices.dropped : 0;
  }

  update(now: Hearing): void {
    this.now = now;
    if (!this.context || !this.live) return;
    this.listen(now);
    this.feel(now);
    const { context, mixer } = this;
    mixer.update(this.ears, this.trough, smoothstep(700, 120, this.toRock), now.silent);
    this.placeBeds(now, context.currentTime);
    this.voices.update(now.eye, now.right, now.boat, now.turn);
    if (now.silent || now.delta <= 0) return;
    this.crests.update(now.time, now.eye, now.weather);
    this.foresee(now);
    this.bow(now);
    this.cliffBar = Math.max(LEAST_CLIFF, this.cliffBar * Math.exp(-now.delta / CLIFF_CALMS));
    this.creak(now);
    this.gull(now);
  }

  /** Your head: which way it looks, and in which of the three places it is. */
  private listen({ ahead, up, place, delta }: Hearing): void {
    const { listener } = this.context!;
    if (this.toldAhead.dot(ahead) < SAME_LOOK || this.toldUp.dot(up) < SAME_LOOK) {
      this.toldAhead.copy(ahead);
      this.toldUp.copy(up);
      listener.forwardX.value = ahead.x; listener.forwardY.value = ahead.y; listener.forwardZ.value = ahead.z;
      listener.upX.value = up.x; listener.upY.value = up.y; listener.upZ.value = up.z;
    }
    const { ears } = this;
    // A change of place slides over about half a second, like a door that closes.
    const share = this.lastPlace < 0 ? 1 : approach(6, delta);
    this.lastPlace = place;
    ears.outside += ((place === 0 ? 1 : 0) - ears.outside) * share;
    ears.deck += ((place === 1 ? 1 : 0) - ears.deck) * share;
    ears.inside += ((place === 2 ? 1 : 0) - ears.inside) * share;
  }

  /** Turns the state of the storm and the boat into loudness. */
  private feel({ time, delta, eye, weather, body, thrown }: Hearing): void {
    const { drive, state, water } = this;
    const growth = settings.num('sound.windGrowth') / 6.02;
    this.waves.sample(eye.x, eye.z, time, water);
    const tall = Math.max(2, weather.waveHeight);
    // Low water under you means there are walls of water round you. High up you look over them.
    const deep = smoothstep(0, 0.4, -water.height / tall) * (1 - smoothstep(0.9, 1.8, (eye.y - water.height) / tall));
    this.trough += (deep - this.trough) * approach(2.5, delta);
    const quiet = loudness(-settings.num('sound.troughQuiet') * this.trough);
    drive.open = quiet;
    drive.swell += (clamp(0.5 + water.height / tall, 0, 1) * clamp(tall / 9, 0.2, 1.2) - drive.swell) * approach(1.5, delta);
    drive.wind = Math.min(2.4, (weather.wind / STORM_WIND) ** growth) * (0.45 + 0.55 * quiet);
    drive.rain = Math.sqrt(weather.rain);
    const { engine } = body;
    const turns = Math.min(1.55, HULL_IDLE + (1 - HULL_IDLE) * Math.abs(engine.turns));
    const rpm = settings.num('sound.engineTop') * turns;
    const load = Math.min(1, Math.abs(engine.drive)) * (0.35 + 0.65 * engine.covered);
    // The recordings were levelled at 1300 turns a minute.
    drive.rate = rpm / 1300;
    drive.engine = 0.5 + 0.5 * load;
    const { jets } = body.deck;
    let port = 0;
    let star = 0;
    for (let i = 0; i < jets.length; i++) if (i < jets.length / 2) port += jets[i]; else star += jets[i];
    const soft = approach(5, delta);
    drive.drainPort += (Math.min(1.2, Math.sqrt(port / 1.2)) - drive.drainPort) * soft;
    drive.drainStar += (Math.min(1.2, Math.sqrt(star / 1.2)) - drive.drainStar) * soft;
    drive.deck += (Math.min(1.2, Math.sqrt(body.deck.volume / 4)) - drive.deck) * soft;
    drive.slop = 0.6 + 0.8 * Math.min(1, Math.abs(body.velocity.y) / 3) + thrown;
    drive.wipers = weather.rain > 0.08 && settings.num('boatLook.wiperSpeed') > 0 ? 1 : 0;
    this.wetness = Math.max(this.wetness * Math.exp(-delta / 14), Math.min(1, body.deck.volume / 3 + thrown));
    drive.dripping = this.wetness * (1 - 0.7 * drive.rain);

    state.wind = weather.wind * (1 - 0.35 * this.trough * Math.min(1, settings.num('sound.troughQuiet') / 8));
    state.growth = growth;
    state.thickness = settings.num('sound.stayThickness');
    state.rpm = rpm;
    state.load = load;
    state.covered = engine.covered;
    state.rain = weather.rain;
    state.cabin = this.ears.inside;
    this.live!.node.port.postMessage({ state } satisfies LiveMessage);
  }

  private placeBeds(now: Hearing, clock: number): void {
    const { eye, right, boat, turn, weather, time } = now;
    const { away, beds, drive } = this;
    if (time > this.footAsked + 0.5 || time < this.footAsked) this.findFoot(eye, time);
    for (const bed of beds) {
      const { recipe } = bed;
      let near = 1;
      if (recipe.round !== undefined) {
        bed.speakers.forEach((speaker, side) => {
          const degrees = bed.speakers.length > 1 ? (side ? recipe.round! : -recipe.round!) : recipe.round!;
          speaker.point(Bed.around(away, weather.windX, weather.windZ, degrees), right);
        });
      } else {
        if (recipe.at) near = this.fromBoat(recipe.at, recipe.way, boat, turn, eye);
        else {
          away.copy(this.foot).sub(eye);
          near = Voices.near(true, FOOT_FROM, away.length());
        }
        for (const speaker of bed.speakers) speaker.point(away, right);
      }
      bed.update(recipe.loud(drive), near, recipe.speed ? drive.rate : 1);
    }
    LIVE.forEach((recipe, i) => {
      const { speakers, levels, awake } = this.live!;
      let near = 1;
      if (recipe.at) near = this.fromBoat(recipe.at, recipe.way, boat, turn, eye);
      else if (recipe.lantern) {
        const { pos, lampHeight } = map.lighthouse;
        away.set(pos[0], lampHeight, -pos[1]).sub(eye);
        near = Math.min(1, 5 / Math.max(1, away.length())) ** 1.2;
        if (near < 0.01) near = 0;
        this.state.lamp = near;
      } else Bed.around(away, weather.windX, weather.windZ, recipe.round ?? 0);
      const quiet = near === 0 || (recipe.group === 'rain' && drive.rain < 0.07) || (recipe.way === 'cabin' && this.ears.inside < 0.01);
      // What is silent is taken off the line, so it costs nothing.
      if (awake[i] === quiet) {
        if (quiet) levels[i].disconnect(); else levels[i].connect(speakers[i].input);
        awake[i] = !quiet;
      }
      if (quiet) return;
      speakers[i].point(away, right);
      levels[i].gain.setTargetAtTime(near * loudness(recipe.level), clock, 0.08);
    });
  }

  /** Leaves the way to a place on the boat in `away` and answers how loud it is from here. */
  private fromBoat(at: readonly [number, number, number], way: Way, boat: Vector3, turn: Quaternion, eye: Vector3): number {
    const from = Math.max(0.7, this.away.set(...at).distanceTo(this.deckEar));
    this.away.applyQuaternion(turn).add(boat).sub(eye);
    return Voices.near(way === 'far', from, this.away.length());
  }

  /** The nearest rock, by walking down the slope of the distance map. */
  private findFoot(eye: Vector3, time: number): void {
    this.footAsked = time;
    const { foot } = this;
    foot.set(eye.x, 1, eye.z);
    for (let i = 0; i < 6; i++) {
      const far = shoreDistance(foot.x, -foot.z);
      if (i === 0) this.toRock = far;
      if (Math.abs(far) < 4) break;
      const step = 6;
      const dx = shoreDistance(foot.x + step, -foot.z) - shoreDistance(foot.x - step, -foot.z);
      const dz = shoreDistance(foot.x, -foot.z - step) - shoreDistance(foot.x, -foot.z + step);
      const slope = Math.hypot(dx, dz) || 1;
      foot.x -= (dx / slope) * far;
      foot.z -= (dz / slope) * far;
    }
  }

  private slam({ x, y, z, force }: StormEvents['slam']): void {
    const { now } = this;
    if (!now) return;
    const strength = clamp(force / FULL_SLAM, 0.3, 1);
    // The water it throws may have told of this landing already.
    const since = now.time - this.lastBow.time;
    if (since < 0.5 || (since < 1.2 && strength < this.lastBow.strength * 1.3)) return;
    this.lastBow = { time: now.time, strength };
    const at = this.spot.set(x, y, z).sub(now.boat).applyQuaternion(this.back.copy(now.turn).invert());
    this.hits(at.x > 1 && strength > BIG ? SLAM : SLAP, at, true, strength);
    if (strength > 0.35) this.groan(strength, 0.4);
  }

  /** Not every landing is a hard slam. When the bow digs in and throws water, you hear that too, as strong as you see it. */
  private bow({ time, delta, thrown, body }: Hearing): void {
    const rise = (thrown - this.lastThrown) / Math.max(delta, 1e-3);
    this.lastThrown = thrown;
    if (thrown < THROWS || rise <= 0 || time - this.lastBow.time < BOW_RESTS) return;
    const strength = clamp(thrown * 0.8 + rise * 0.05, 0.25, 0.9);
    this.lastBow = { time, strength };
    const at = this.spot.copy(body.hull.out.slamAt).applyQuaternion(body.turnedBack);
    at.set(clamp(at.x, -8, 9), 1.5, clamp(at.z, -3, 3));
    this.hits(at.x > 1 && strength > BIG ? SLAM : SLAP, at, true, strength);
    if (strength > 0.5) this.groan(strength * 0.7, 0.4);
  }

  private rock({ x, y, z, speed }: StormEvents['hit']): void {
    const { now } = this;
    if (!now) return;
    this.hits(ROCK, this.spot.set(x, y, z).sub(now.boat).applyQuaternion(this.back.copy(now.turn).invert()), true, clamp(speed / 4, 0.3, 1));
    this.groan(1, 0.1);
  }

  private surf({ x, y, z, strength }: StormEvents['surf']): void {
    const { now } = this;
    if (!now) return;
    // Waves hit the cliff all along its foot. Only the ones that stand out get their own sound, the rest is the surge.
    const near = FOOT_FROM / Math.max(60, now.eye.distanceTo(this.spot.set(x, y, z)));
    const size = strength * near;
    if (size < this.cliffBar) return;
    this.cliffBar = size * (1.4 + 1.1 * this.random());
    this.hits(SURF, this.spot, false, strength);
  }

  private crest(x: number, y: number, z: number, strength: number): void {
    const { now } = this;
    // Leave room: a crest that falls while the last one still roars is only noise.
    if (!now || now.time - this.lastCrest < 3.2) return;
    this.lastCrest = now.time;
    const { windX, windZ } = now.weather;
    this.hits(CREST, this.spot.set(x, y, z), false, strength, [windX * CREST_SPEED, 0, windZ * CREST_SPEED]);
  }

  /** Plays the layers of one hit. Far ones arrive late. */
  private hits(layers: readonly Layer[], at: Vector3, onBoat: boolean, strength: number, run?: readonly [number, number, number]): void {
    const { now, context } = this;
    if (!now || !context || !this.live || now.silent) return;
    const { away, clips } = this;
    const gap = settings.num('sound.repeatGap');
    const place = at.clone();
    let loudest = -Infinity;
    let first = Infinity;
    for (const layer of layers) {
      if (strength < (layer.least ?? 0)) continue;
      const own = layer.at ? away.set(...layer.at).clone() : place.clone();
      own.y += layer.up ?? 0;
      away.copy(own);
      if (onBoat) away.applyQuaternion(now.turn).add(now.boat);
      const distance = Math.max(0.7, away.sub(now.eye).length());
      const when = context.currentTime + (layer.after ?? 0) + distance / settings.num('sound.speed');
      const piece = clips.fresh(layer.clip, when, gap);
      const buffer = piece && clips.buffers.get(piece.pack);
      if (!piece || !buffer) continue;
      const rate = (layer.rate ?? 1) * (0.93 + 0.14 * this.random()) * (1.06 - 0.1 * strength);
      const share = piece.seconds > 1 ? 0.72 + 0.28 * this.random() : 1;
      const gain = strength ** (onBoat ? 0.6 : 0.9) * loudness(3 * this.random() - 1.5);
      const loud = this.voices.play({ layer, piece, buffer, at: clips.start(piece), when, rate, gain, share, place: own, onBoat, run: layer.run ?? run, distance });
      if (loud === null) continue;
      clips.remember(piece, when);
      this.log?.push({ when, clip: layer.clip, from: piece.from, loud, distance });
      if (loud > loudest) loudest = loud;
      first = Math.min(first, when);
    }
    // Far hits are known before they are heard, so the hush can come first.
    if (strength > 0.55 && loudest > -20) this.mixer.hush(first);
  }

  /** The bow hangs in the air and comes down: hush just before it lands. */
  private foresee({ body, delta }: Hearing): void {
    const n = 9 + 12;
    const { level } = body.deck;
    const height = Math.max(level[n], level[n + DeckWater.stations]);
    const speed = (height - this.bowOut) / Math.max(delta, 1e-3);
    this.bowOut = height;
    if (height > -1.6 || speed < 3) return;
    const until = (-0.4 - height) / speed;
    if (until < 0.5) this.mixer.hush(this.context!.currentTime + Math.max(0.12, until));
  }

  private groan(strength: number, after = 0): void {
    if (this.groanIn < Infinity && strength < this.groanLoud) return;
    this.groanIn = after;
    this.groanLoud = strength;
  }

  /** Ropes, chains and plates complain when she changes how she moves. */
  private creak({ delta, body }: Hearing): void {
    const jerk = this.lastSpin.sub(body.spin).length() / Math.max(delta, 1e-3);
    this.lastSpin.copy(body.spin);
    this.groanIn -= delta;
    if (this.groanIn <= 0) {
      this.live!.node.port.postMessage({ groan: 0.3 + 0.7 * this.groanLoud, seconds: 0.5 + 1.3 * this.random() * this.groanLoud } satisfies LiveMessage);
      this.groanIn = Infinity;
    }
    this.nextCreak -= delta * (0.25 + Math.min(3, body.spin.length() * 5 + jerk * 0.8));
    if (this.nextCreak > 0) return;
    this.nextCreak = 2.5 + 5 * this.random();
    this.hits([CREAKS[Math.floor(this.random() * CREAKS.length)]], this.spot.set(0, 2, 0), true, 0.7 + 0.3 * this.random());
    if (this.random() < 0.3) this.groan(0.2);
  }

  private gull({ delta, gulls, weather }: Hearing): void {
    this.nextGull -= delta * (gulls > 0 ? 1 : 0);
    if (this.nextGull > 0) return;
    this.nextGull = 35 + 50 * this.random();
    // It hangs behind the lamps, a little to one side.
    const side = this.random() < 0.5 ? -1 : 1;
    this.hits([GULL], this.spot.set(-9 - 5 * this.random(), 8, side * (4 + 5 * this.random())), true, 1 - 0.4 * weather.rain);
  }
}
