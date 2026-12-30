/**
 * Sounds that are made live, on the sound thread, so they can never slow the picture: wires that sing in the wind,
 * propeller, exhaust, rain drops, hull groans and the lamp motor. Same recipes as the approved clips.
 * Each output has its own place in the scene. OUTPUTS in live.ts gives their order.
 */
declare const sampleRate: number;
declare function registerProcessor(name: string, processor: unknown): void;
declare class AudioWorkletProcessor { readonly port: MessagePort }

const SR = sampleRate;
const BLOCK = 128;
const TAU = Math.PI * 2;

let state = 88_172_645;
/** Noise, -1 to 1. */
function noise(): number {
  state ^= state << 13;
  state ^= state >>> 17;
  state ^= state << 5;
  return state / 2_147_483_648;
}
const chance = (): number => 0.5 + 0.5 * noise();
const between = (a: number, b: number): number => a + (b - a) * chance();
const spread = (a: number, b: number): number => a * (b / a) ** chance();
const wild = (): number => (noise() + noise() + noise()) * 0.8;
const often = (perSecond: number): number => (-Math.log(1 - chance() * 0.9999) / Math.max(perSecond, 1e-3)) * SR;
const limit = (x: number, a: number, b: number): number => (x < a ? a : x > b ? b : x);

/** Slow smooth chance, about -1 to 1. Moves on once per block. */
class Wander {
  private from = wild();
  private to = wild();
  private at = chance();
  private readonly step: number;
  constructor(perSecond: number) { this.step = (perSecond * BLOCK) / SR; }
  next(): number {
    this.at += this.step;
    if (this.at >= 1) { this.at -= 1; this.from = this.to; this.to = wild(); }
    const t = this.at;
    return this.from + (this.to - this.from) * t * t * (3 - 2 * t);
  }
}

/** Filter that lets through one band, low sounds or high sounds. */
class Filter {
  private a = 0;
  private b = 0;
  private g1 = 0;
  private g2 = 0;
  private g3 = 0;
  private k = 1;
  set(hertz: number, q: number): void {
    const g = Math.tan(Math.PI * Math.min(hertz / SR, 0.45));
    this.k = 1 / q;
    this.g1 = 1 / (1 + g * (g + this.k));
    this.g2 = g * this.g1;
    this.g3 = g * this.g2;
  }
  private run(x: number): number {
    const v3 = x - this.b;
    const v1 = this.g1 * this.a + this.g2 * v3;
    const v2 = this.b + this.g2 * this.a + this.g3 * v3;
    this.a = 2 * v1 - this.a;
    this.b = 2 * v2 - this.b;
    this.low = v2;
    return v1;
  }
  private low = 0;
  band(x: number): number { return this.run(x) * this.k; }
  lows(x: number): number { this.run(x); return this.low; }
  highs(x: number): number { const v1 = this.run(x); return x - this.k * v1 - this.low; }
}

/** Short ringing tones that die away: drops on steel, plates and pipes. A fixed number, used again and again. */
class Rings {
  private readonly y1: Float64Array;
  private readonly y2: Float64Array;
  private readonly c1: Float64Array;
  private readonly c2: Float64Array;
  private readonly left: Int32Array;
  private next = 0;
  constructor(private readonly size: number) {
    this.y1 = new Float64Array(size);
    this.y2 = new Float64Array(size);
    this.c1 = new Float64Array(size);
    this.c2 = new Float64Array(size);
    this.left = new Int32Array(size);
  }
  strike(hertz: number, fade: number, loud: number): void {
    const i = this.next;
    this.next = (i + 1) % this.size;
    const w = (TAU * hertz) / SR;
    const r = Math.exp(-1 / (fade * SR));
    this.c1[i] = 2 * r * Math.cos(w);
    this.c2[i] = -r * r;
    this.y1[i] = 0;
    this.y2[i] = -loud * Math.sin(w);
    this.left[i] = Math.ceil(7 * fade * SR);
  }
  add(out: Float32Array, from: number, to: number): void {
    for (let i = 0; i < this.size; i++) {
      if (this.left[i] <= 0) continue;
      let a = this.y1[i];
      let b = this.y2[i];
      const p = this.c1[i];
      const q = this.c2[i];
      const end = Math.min(to, from + this.left[i]);
      for (let n = from; n < end; n++) { const y = p * a + q * b; b = a; a = y; out[n] += y; }
      this.y1[i] = a;
      this.y2[i] = b;
      this.left[i] -= to - from;
    }
  }
}

/** Steel that keeps ringing while it is pushed. */
class Body {
  private readonly parts: { c1: number; c2: number; gain: number; a: number; b: number }[];
  constructor(modes: readonly (readonly [hertz: number, fade: number, gain: number])[]) {
    this.parts = modes.map(([hertz, fade, gain]) => {
      const r = Math.exp(-6.9 / (fade * SR));
      const w = (TAU * hertz) / SR;
      return { c1: 2 * r * Math.cos(w), c2: -r * r, gain: gain * (1 - r) * 2, a: 0, b: 0 };
    });
  }
  run(x: number): number {
    let sum = 0;
    for (const p of this.parts) {
      const y = p.c1 * p.a + p.c2 * p.b + x * p.gain;
      p.b = p.a;
      p.a = y;
      sum += y;
    }
    return sum;
  }
}

const plate = (low: number, high: number, count: number, short: number, long: number): [number, number, number][] =>
  Array.from({ length: count }, (_, i) => {
    const hertz = low * (high / low) ** ((i + chance() * 0.8) / count);
    return [hertz, between(short, long) * (low / hertz) ** 0.3, Math.exp(0.5 * wild()) * (low / hertz) ** 0.4];
  });

/** What the scene tells this thread, many times a second. */
export interface LiveState { wind: number; growth: number; thickness: number; rpm: number; load: number; covered: number; rain: number; lamp: number; cabin: number }
export type LiveMessage = { state: LiveState } | { groan: number; seconds: number };

/** Loudness of each output when its loud part is 0 dB, measured with bench.levels() in tools/sound-bench.js. */
const LEVELS = [0.82, 0.92, 11.1, 2.38, 0.082, 1.65, 1.86, 1.87, 3.7, 1.07, 0.131, 17.1];

class Wire {
  private readonly own = new Wander(6);
  private readonly loud = new Wander(3);
  private readonly parts = Array.from({ length: 2 }, () => ({ wander: new Wander(14), tone: new Filter(), over: new Filter(), gain: 0 }));
  private readonly base = between(38, 61);
  private readonly lean = between(0.86, 0.98);
  constructor(private readonly mm: number, private readonly level: number) {}
  add(out: Float32Array, now: LiveState): void {
    const own = this.own.next();
    const loud = this.loud.next();
    const strength = (now.wind / 26) ** now.growth * this.level;
    for (const part of this.parts) {
      const sway = part.wander.next();
      const hertz = (0.2 * now.wind * this.lean * (1 + 0.05 * own + 0.035 * sway)) / ((this.mm * now.thickness) / 16_000);
      const q = 9 + 7 * Math.max(0, sway);
      part.tone.set(limit(hertz, 20, 9000), q);
      part.over.set(limit(2 * hertz, 20, 12_000), 8);
      const place = hertz / this.base;
      const off = place - Math.round(place);
      const lock = 0.45 + 0.75 * Math.exp(-off * off * 40);
      // A narrow band of noise gets quieter as it gets narrower, so make up for that.
      const goal = strength * lock * Math.exp(0.85 * loud + 0.35 * sway) * Math.sqrt((SR * q) / (Math.PI * Math.max(hertz, 20)));
      const step = (goal - part.gain) / BLOCK;
      for (let n = 0; n < BLOCK; n++) {
        part.gain += step;
        const x = noise();
        out[n] += (part.tone.band(x) + 0.15 * part.over.band(x)) * part.gain * 1.22;
      }
    }
  }
}

/** Drops on one side of the boat. */
class Drops {
  private readonly rings = new Rings(160);
  private readonly wash = new Filter();
  private readonly soft = new Filter();
  private readonly gust = new Wander(5);
  private wait = 0;
  private readonly modes: readonly (readonly [number, number, number])[];
  constructor(private readonly rate: number, private readonly kind: 'steel' | 'hood', private readonly washLevel: number) {
    this.modes = plate(380, 6500, 14, 0.012, 0.07);
    this.wash.set(900, 0.7);
    this.soft.set(4200, 0.7);
  }
  add(out: Float32Array, rain: number): void {
    if (rain < 0.004) return;
    const gusty = Math.exp(0.35 * this.gust.next());
    const perSecond = this.rate * rain * gusty;
    let from = 0;
    while (this.wait < BLOCK) {
      const n = Math.max(from, Math.floor(this.wait));
      this.rings.add(out, from, n);
      from = n;
      this.drop();
      this.wait += often(perSecond);
    }
    this.wait -= BLOCK;
    this.rings.add(out, from, BLOCK);
    const wash = this.washLevel * Math.sqrt(rain * gusty);
    if (wash > 0) for (let n = 0; n < BLOCK; n++) out[n] += this.soft.lows(this.wash.highs(noise())) * wash;
  }
  private drop(): void {
    const wide = 0.7 - 0.55 * Math.log(1 - chance() * 0.999);
    if (this.kind === 'hood') {
      const loud = Math.min(8, wide ** 3) * between(0.3, 1);
      this.rings.strike(spread(160, 900), between(0.0012, 0.004), loud * 0.5);
      this.rings.strike(spread(1500, 5000), 0.0004, loud * 0.22);
      return;
    }
    const loud = Math.min(12, wide ** 3) * between(0.4, 1) * 0.2;
    this.rings.strike(spread(1200, 9000) / Math.sqrt(wide), between(0.00025, 0.0012), loud);
    if (wide > 1.4) for (let j = 0; j < 3; j++) {
      const [hertz, fade, gain] = this.modes[Math.floor(chance() * this.modes.length)];
      this.rings.strike(hertz * between(0.98, 1.02), fade / 6.9, loud * gain * 0.45);
    }
  }
}

class Live extends AudioWorkletProcessor {
  private readonly now: LiveState = { wind: 15, growth: 2.6, thickness: 16, rpm: 700, load: 0.5, covered: 1, rain: 0, lamp: 0, cabin: 0 };
  private readonly goal: LiveState = { ...this.now };
  private readonly port6 = [new Wire(16, 0.45), new Wire(20, 0.45), new Wire(14, 0.35)];
  private readonly star6 = [new Wire(12, 0.5), new Wire(10, 0.35), new Wire(7, 0.2)];
  private readonly drops = [new Drops(1100, 'steel', 0.03), new Drops(1100, 'steel', 0.03), new Drops(260, 'hood', 0)];
  private readonly seaLow = new Filter();
  private readonly seaHigh = new Filter();
  private readonly seaGust = new Wander(6);
  private blade = 0;
  private readonly wobble = new Wander(3);
  private readonly bladeTone = new Filter();
  private readonly bladeCut = new Filter();
  private readonly thrash = new Filter();
  private readonly thrashWild = new Wander(18);
  private stroke = 0;
  private beat = 0;
  private push = 0;
  private suck = 0;
  private readonly pipe = new Body([[43, 0.14, 0.5], [76, 0.1, 0.6], [118, 0.09, 1.3], [167, 0.07, 1.5], [236, 0.055, 1.4], [318, 0.045, 1.1], [455, 0.035, 0.9], [610, 0.028, 0.7], [890, 0.022, 0.45], [1240, 0.018, 0.3]]);
  private readonly pipeHiss = new Filter();
  private readonly carry = new Wander(1.5);
  private readonly hum = [[50, 0.35], [100, 1], [150, 0.2], [200, 0.4], [300, 0.2], [400, 0.1], [600, 0.04]].map(([hertz, gain]) => ({ hertz, gain, at: chance(), wander: new Wander(1) }));
  private readonly lens = new Filter();
  private readonly plates = new Body(plate(85, 1300, 24, 0.06, 0.28));
  private groanLeft = 0;
  private groanFor = 1;
  private groanLoud = 0;
  private groanFrom = 60;
  private groanTo = 80;
  private slip = 0;
  private stick = 0;
  private readonly cabin = new Filter();
  private readonly cabinSoft = new Filter();
  private time = 0;

  constructor() {
    super();
    this.seaHigh.set(700, 0.7);
    this.seaLow.set(5200, 0.7);
    this.bladeCut.set(22, 0.7);
    this.thrash.set(1100, 0.45);
    this.pipeHiss.set(900, 0.5);
    this.lens.set(230, 0.8);
    this.cabin.set(190, 1.2);
    this.cabinSoft.set(500, 0.7);
    this.port.onmessage = ({ data }: MessageEvent<LiveMessage>) => {
      if ('state' in data) Object.assign(this.goal, data.state);
      else {
        this.groanFor = this.groanLeft = data.seconds * SR;
        this.groanLoud = data.groan;
        this.groanFrom = between(46, 96);
        this.groanTo = this.groanFrom * between(0.65, 1.6);
      }
    };
  }

  process(_: unknown, outputs: Float32Array[][]): boolean {
    const { now, goal } = this;
    for (const key of Object.keys(goal) as (keyof LiveState)[]) now[key] += (goal[key] - now[key]) * 0.03;
    this.time += BLOCK / SR;
    const out = outputs.map((o) => o[0]);
    for (const wire of this.port6) wire.add(out[0], now);
    for (const wire of this.star6) wire.add(out[1], now);
    this.propeller(out[2], out[3], now);
    this.exhaust(out[4], now);
    this.drops[0].add(out[5], now.rain);
    this.drops[1].add(out[6], now.rain);
    this.drops[2].add(out[7], now.rain);
    if (now.rain > 0.004) {
      const loud = Math.sqrt(now.rain) * Math.exp(0.35 * this.seaGust.next());
      for (let n = 0; n < BLOCK; n++) out[8][n] = this.seaLow.lows(this.seaHigh.highs(noise())) * loud;
    }
    if (now.lamp > 0.01) this.lamp(out[9]);
    this.groan(out[10]);
    if (now.cabin > 0.01) for (let n = 0; n < BLOCK; n++) out[11][n] = this.cabinSoft.lows(this.cabin.band(noise())) * (1 + 0.1 * Math.sin(this.time * 1.9));
    for (let i = 0; i < out.length; i++) for (let n = 0; n < BLOCK; n++) out[i][n] *= LEVELS[i];
    return true;
  }

  private propeller(steel: Float32Array, water: Float32Array, now: LiveState): void {
    const race = 1 - limit((now.covered - 0.4) / 0.55, 0, 1);
    const wobble = this.wobble.next();
    const sharp = 3 + 9 * race;
    const thrown = Math.exp(0.8 * this.thrashWild.next()) * race * Math.min(1, now.rpm / 900);
    const work = Math.min(1.3, 0.25 + now.load);
    this.bladeTone.set(130 + 750 * race, 0.6);
    for (let n = 0; n < BLOCK; n++) {
      // Four blades behind a gearbox of six to one.
      this.blade = (this.blade + ((now.rpm / 60 / 6) * 4) / SR) % 1;
      const beat = 0.5 + 0.5 * Math.cos(TAU * (this.blade + 0.02 * wobble));
      const x = noise() * (0.25 + (1 + 3 * race) * beat ** sharp * (1 + 0.4 * wobble)) * work;
      steel[n] = this.bladeCut.highs(this.bladeTone.lows(x));
      if (thrown > 0.001) water[n] = this.thrash.band(noise()) * thrown;
    }
  }

  private exhaust(out: Float32Array, now: LiveState): void {
    const carry = Math.exp(0.28 * this.carry.next());
    for (let n = 0; n < BLOCK; n++) {
      this.stroke += ((now.rpm / 60) * 3) / SR;
      if (this.stroke >= 1) {
        this.stroke -= 1 + 0.02 * wild();
        this.beat = (this.beat + 1) % 6;
        const loud = [1, 0.78, 1.12, 0.9, 1.2, 0.74][this.beat] * (1 + 0.13 * wild()) * (0.5 + 0.5 * now.load);
        this.push += loud;
        this.suck += loud;
      }
      this.push *= Math.exp(-1 / (0.0024 * SR));
      this.suck *= Math.exp(-1 / (0.008 * SR));
      const pulse = this.push - 0.35 * this.suck;
      out[n] = (this.pipe.run(pulse) + this.pipeHiss.band(noise()) * Math.max(0, pulse) * 0.5) * carry;
    }
  }

  private lamp(out: Float32Array): void {
    for (const tone of this.hum) {
      const sway = 1 + 0.2 * tone.wander.next();
      const step = tone.hertz / SR;
      for (let n = 0; n < BLOCK; n++) {
        tone.at = (tone.at + step) % 1;
        out[n] += tone.gain * sway * Math.sin(TAU * tone.at);
      }
    }
    const turn = 1 + 0.45 * Math.sin((TAU * this.time) / 5);
    for (let n = 0; n < BLOCK; n++) out[n] += this.lens.band(noise()) * turn;
  }

  /** Steel that sticks and slips many times a second while the hull bends. */
  private groan(out: Float32Array): void {
    for (let n = 0; n < BLOCK; n++) {
      let x = 0;
      if (this.groanLeft > 0) {
        const t = 1 - this.groanLeft-- / this.groanFor;
        if (--this.slip <= 0) {
          const hertz = this.groanFrom + (this.groanTo - this.groanFrom) * t;
          this.slip = (SR / hertz) * Math.exp(0.16 * wild()) + (chance() < 0.12 ? between(0.01, 0.05) * SR : 0);
          this.stick = this.groanLoud * Math.sin(Math.PI * t) ** 0.7 * Math.exp(0.45 * wild());
        }
        this.stick *= 0.96;
        x = this.stick * (1 + 0.3 * noise());
      }
      out[n] = this.plates.run(x);
    }
  }
}

/** Looks a few milliseconds ahead and turns down just before a peak, so nothing ever clips. */
class Limiter extends AudioWorkletProcessor {
  private static readonly AHEAD = 256;
  private readonly held = [new Float32Array(Limiter.AHEAD), new Float32Array(Limiter.AHEAD)];
  private readonly asked = new Float32Array(Limiter.AHEAD).fill(1);
  private at = 0;
  private gain = 1;
  private lowest = 1;
  private lowestAge = 0;
  /** A little under the -2.3 dB ceiling of the approved clips, because the wave between two samples can be higher. */
  private readonly ceiling = 10 ** (-3 / 20);

  process(inputs: Float32Array[][], outputs: Float32Array[][]): boolean {
    const left = inputs[0][0];
    const [a, b] = outputs[0];
    const right = inputs[0][1] ?? left;
    const { AHEAD } = Limiter;
    for (let n = 0; n < a.length; n++) {
      const l = left ? left[n] : 0;
      const r = right ? right[n] : 0;
      const top = Math.max(Math.abs(l), Math.abs(r));
      const need = top > this.ceiling ? this.ceiling / top : 1;
      this.asked[this.at] = need;
      if (need <= this.lowest) { this.lowest = need; this.lowestAge = 0; }
      else if (++this.lowestAge >= AHEAD) {
        this.lowest = 1;
        for (let k = 1; k <= AHEAD; k++) { const v = this.asked[(this.at + k) % AHEAD]; if (v <= this.lowest) { this.lowest = v; this.lowestAge = AHEAD - k; } }
      }
      this.gain += (this.lowest - this.gain) * (this.lowest < this.gain ? 0.03 : 0.00025);
      const next = (this.at + 1) % AHEAD;
      const x = this.held[0][next] * this.gain;
      const y = this.held[1][next] * this.gain;
      a[n] = limit(x, -0.84, 0.84);
      if (b) b[n] = limit(y, -0.84, 0.84);
      this.held[0][this.at] = l;
      this.held[1][this.at] = r;
      this.at = next;
    }
    return true;
  }
}

registerProcessor('storm-live', Live);
registerProcessor('storm-limiter', Limiter);
