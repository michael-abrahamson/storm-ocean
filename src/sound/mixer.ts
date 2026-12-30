import { clamp, mix } from '../core/math';
import { SETTINGS } from '../settings/settings';
import { settings } from '../settings/store';
import { echoRoom } from './air';
import { BASE, type Group, MOODS, type Mood, OUTSIDE, SLIDER, type Way, WHEELHOUSE } from './recipe';

export const loudness = (db: number): number => 10 ** (db / 20);
export const decibels = (gain: number): number => 20 * Math.log10(Math.max(gain, 1e-6));
const GROUPS = Object.keys(BASE) as Group[];
const OPEN = 20_000;
const NORMAL = new Map(SETTINGS.flatMap((s) => (s.kind === 'number' ? [[s.id, s.def] as const] : [])));
/** The finished mix comes out as loud as the approved clip, -23.75 LUFS on average, with the slider at its default. */
const OUTPUT = -7;
/** Behind a closed door everything is this much softer, dB. */
const INDOORS = 5;
const MOST_ECHO = 0.5;

/** How much you stand in each listening place. Together they make 1. */
export interface Ears { deck: number; outside: number; inside: number }

/** Groups, ways in, listening places, echo, mood and limiter. */
export class Mixer {
  /** Sounds for the echo of the cliff. */
  readonly echo: GainNode;
  private readonly ways: Record<Way, AudioNode>;
  private readonly inputs = new Map<string, GainNode>();
  private readonly levels: Record<Group, number>;
  private readonly wall: BiquadFilterNode;
  private readonly wallTop: BiquadFilterNode;
  private readonly air: GainNode;
  private readonly hills: BiquadFilterNode;
  private readonly hillLevel: GainNode;
  private readonly steelTone: BiquadFilterNode;
  private readonly steel: GainNode;
  private readonly roofTone: BiquadFilterNode;
  private readonly roof: GainNode;
  private readonly ear: GainNode;
  private readonly cabin: GainNode;
  private readonly room: GainNode;
  private readonly sum: GainNode;
  private indoors = false;
  private readonly echoLevel: GainNode;
  private readonly tone: BiquadFilterNode[];
  private readonly dip: GainNode;
  private readonly glue: DynamicsCompressorNode;
  private readonly out: GainNode;
  private dipFrom = -Infinity;

  constructor(readonly context: BaseAudioContext, random: () => number) {
    const gain = (value = 1): GainNode => new GainNode(context, { gain: value });
    const filter = (type: BiquadFilterType, frequency: number, extra: Partial<BiquadFilterOptions> = {}): BiquadFilterNode => new BiquadFilterNode(context, { type, frequency, ...extra });
    // For low passes, Web Audio counts Q in dB. This is the soft shoulder of the approved recipes.
    const soft = { Q: 20 * Math.log10(0.5) };
    const sum = gain();
    this.wall = filter('lowpass', OPEN, soft);
    this.wallTop = filter('highshelf', 1500, { gain: 0 });
    this.air = gain();
    this.wall.connect(this.wallTop).connect(this.air).connect(sum);
    this.hills = filter('lowpass', OPEN, soft);
    this.hillLevel = gain();
    this.hills.connect(this.hillLevel).connect(this.wall);
    this.steelTone = filter('lowpass', OPEN, soft);
    this.steel = gain();
    this.steelTone.connect(this.steel).connect(sum);
    this.roofTone = filter('lowpass', OPEN, soft);
    this.roof = gain();
    this.roofTone.connect(this.roof).connect(sum);
    this.ear = gain();
    this.ear.connect(sum);
    this.cabin = gain(0);
    this.cabin.connect(sum);
    this.ways = { air: this.wall, far: this.hills, steel: this.steelTone, roof: this.roofTone, ear: this.ear, cabin: this.cabin };

    this.echo = new GainNode(context, { channelCount: 1, channelCountMode: 'explicit' });
    const cliff = new ConvolverNode(context, { disableNormalization: true, buffer: echoRoom(context, random, 2.2, 0.55, 2600, [[0.05, 0.9], [0.11, 0.7], [0.19, 0.8], [0.33, 0.5], [0.52, 0.45], [0.81, 0.3]]) });
    this.echoLevel = gain(0);
    this.echo.connect(cliff).connect(this.echoLevel).connect(this.wall);
    const small = new ConvolverNode(context, { disableNormalization: true, buffer: echoRoom(context, random, 0.5, 0.07, 2400, []) });
    this.room = gain(0);
    const whole = gain();
    sum.connect(whole);
    this.room.connect(small).connect(whole);
    this.sum = sum;

    this.tone = MOODS.filmic.tone.map(([type, frequency]) => filter(type, frequency, { Q: 0.8 }));
    this.dip = gain();
    this.glue = new DynamicsCompressorNode(context, { knee: 12, attack: 0.03, release: 0.35 });
    this.out = gain(0);
    const last = new AudioWorkletNode(context, 'storm-limiter', { outputChannelCount: [2] });
    let node: AudioNode = whole;
    for (const next of [filter('highpass', 18), ...this.tone, this.dip, this.glue, this.out, last]) node = node.connect(next);
    node.connect(context.destination);
    this.levels = { ...BASE };
  }

  /** The door of a group for one way in. Made the first time it is asked for. */
  input(group: Group, way: Way): GainNode {
    const key = `${group} ${way}`;
    let node = this.inputs.get(key);
    if (!node) {
      node = new GainNode(this.context, { gain: loudness(this.levels[group]) });
      node.connect(this.ways[way]);
      this.inputs.set(key, node);
    }
    return node;
  }

  /** dB that a group gets now. */
  level(group: Group): number {
    return this.levels[group];
  }

  /** `trough` is how deep you sit between the waves and `rock` how close the cliff is, both 0 to 1. */
  update(ears: Ears, trough: number, rock: number, silent: boolean): void {
    const now = this.context.currentTime;
    const glide = (param: AudioParam, value: number, seconds = 0.12): void => { param.setTargetAtTime(value, now, seconds); };
    const { outside, inside } = ears;
    const name = settings.str('sound.mood') as Mood;
    const mood = MOODS[name];
    for (const group of GROUPS) {
      const slider = SLIDER[group];
      const moved = slider ? settings.num(slider) - NORMAL.get(slider)! : 0;
      const place = outside * (OUTSIDE[group] ?? 0) + inside * (WHEELHOUSE[group] ?? 0);
      this.levels[group] = BASE[group] + moved + place + (mood.levels[group] ?? 0);
    }
    for (const [key, node] of this.inputs) glide(node.gain, loudness(this.levels[key.split(' ')[0] as Group]));

    const shut = settings.num('sound.wheelhouseQuiet') / 18;
    const between = (open: number, closed: number): number => open * (closed / open) ** inside;
    glide(this.wall.frequency, between(OPEN, clamp(260 / shut, 120, OPEN)));
    glide(this.wallTop.gain, 8 * inside);
    glide(this.air.gain, loudness(-9 * shut * inside));
    glide(this.steelTone.frequency, OPEN * (500 / OPEN) ** outside * (1300 / OPEN) ** inside);
    glide(this.steel.gain, loudness(mood.steel - 7 * outside + inside));
    glide(this.roofTone.frequency, between(OPEN, 4500));
    glide(this.roof.gain, loudness(-8 * outside - inside));
    glide(this.ear.gain, 1 - inside);
    glide(this.cabin.gain, inside);
    glide(this.room.gain, 0.55 * inside);
    // The small room costs nothing while you are outside.
    if (inside > 0.01 !== this.indoors) {
      this.indoors = !this.indoors;
      if (this.indoors) this.sum.connect(this.room); else this.sum.disconnect(this.room);
    }
    // A wall of water keeps the high notes back most.
    const quiet = settings.num('sound.troughQuiet') * trough;
    glide(this.hillLevel.gain, loudness(-quiet), 0.4);
    glide(this.hills.frequency, OPEN * 2 ** (-quiet / 2.4), 0.4);
    glide(this.echoLevel.gain, settings.num('sound.echo') * mood.echo * mix(0.35, 1, rock) * (MOST_ECHO / 0.5), 0.5);

    mood.tone.forEach(([type, hertz, gain], i) => {
      this.tone[i].type = type;
      glide(this.tone[i].frequency, hertz);
      glide(this.tone[i].gain, gain);
    });
    glide(this.glue.threshold, mood.glue[0]);
    glide(this.glue.ratio, mood.glue[1]);
    glide(this.out.gain, silent ? 0 : (settings.num('sound.master') / 0.8) ** 2 * loudness(OUTPUT - INDOORS * shut * inside));
  }

  /** The short hush just before a big hit at `when`, as in films. One at a time. */
  hush(when: number): void {
    const deep = MOODS[settings.str('sound.mood') as Mood].dip;
    const now = this.context.currentTime;
    if (deep >= 1 || when < this.dipFrom + 6 || when < now + 0.08) return;
    this.dipFrom = when;
    const { gain } = this.dip;
    const start = Math.max(now, when - 0.55);
    gain.setValueAtTime(1, start);
    gain.linearRampToValueAtTime(deep, Math.max(start + 0.05, when - 0.06));
    gain.linearRampToValueAtTime(1.1, when + 0.01);
    gain.linearRampToValueAtTime(1, when + 1.5);
  }
}
