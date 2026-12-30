import { Quaternion, Vector3 } from 'three/webgpu';
import { settings } from '../settings/store';
import { clearBelow } from './air';
import type { Piece } from './clips';
import { decibels, loudness, type Mixer } from './mixer';
import type { Group, Layer, Place, Way } from './recipe';
import { Speaker } from './speaker';

/** Quieter than this nobody hears it under the storm, dB. */
const UNHEARD = -58;
/** Sounds that lead a hit are kept a little longer when it gets crowded, dB. */
const LEAD = 6;

interface Voice {
  tone: BiquadFilterNode; level: GainNode; near: GainNode; echo: GainNode; speaker: Speaker; way: Way; door: AudioNode | null;
  source: AudioBufferSourceNode | null; busy: boolean; startsAt: number; endsAt: number; loud: number;
  onBoat: boolean; place: Vector3; run: Vector3; from: number; far: boolean;
}
export interface Ask { layer: Layer; piece: Piece; buffer: AudioBuffer; at: number; when: number; rate: number; gain: number; share: number; place: Vector3; onBoat: boolean; run?: Place; distance: number }

/** Short sounds. There is a fixed number, and when all are in use the quietest one makes room. */
export class Voices {
  private readonly all: Voice[] = [];
  private readonly away = new Vector3();
  dropped = 0;

  constructor(private readonly mixer: Mixer) {}

  get used(): number {
    let count = 0;
    for (const voice of this.all) if (voice.busy) count++;
    return count;
  }

  /** What is left of a level at a distance. */
  static near(far: boolean, from: number, distance: number): number {
    const share = from / Math.max(0.7, distance);
    return far ? Math.min(share, 4) : Math.min(share, 4) ** 0.8;
  }

  /** Answers how loud it will be in dB, or null when it is not played. */
  play(ask: Ask): number | null {
    const { layer, piece } = ask;
    const { context } = this.mixer;
    const near = Voices.near(layer.way === 'far', layer.from, ask.distance);
    const loud = layer.level + decibels(ask.gain * near) + this.mixer.level(layer.group);
    if (loud < UNHEARD) return null;
    const voice = this.room(layer.way, loud + (layer.lead ? LEAD : 0));
    if (!voice) { this.dropped++; return null; }
    const now = context.currentTime;
    const late = Math.max(0, now - (ask.when - piece.hit / ask.rate));
    const begin = Math.max(now, ask.when - piece.hit / ask.rate);
    const seconds = (piece.seconds * ask.share) / ask.rate - late;
    if (seconds <= 0.05) return null;
    const source = new AudioBufferSourceNode(context, { buffer: ask.buffer, playbackRate: ask.rate });
    const { gain } = voice.level;
    const height = piece.gain * ask.gain * loudness(layer.level);
    gain.cancelScheduledValues(0);
    gain.setValueAtTime(height, now);
    if (ask.share < 1) {
      gain.setValueAtTime(height, begin + seconds * 0.6);
      gain.linearRampToValueAtTime(0, begin + seconds);
    }
    voice.tone.frequency.value = clearBelow(ask.distance, settings.num('sound.airDulling'));
    voice.echo.gain.value = layer.echo ?? 0;
    this.lead(voice, layer.group, layer.way);
    source.connect(voice.tone);
    source.start(begin, ask.at + late * ask.rate);
    source.stop(begin + seconds + 0.01);
    voice.source = source;
    voice.busy = true;
    voice.startsAt = begin;
    voice.endsAt = begin + seconds;
    voice.loud = loud + (layer.lead ? LEAD : 0);
    voice.place.copy(ask.place);
    voice.onBoat = ask.onBoat;
    voice.run.set(...(ask.run ?? NOWHERE));
    voice.from = layer.from;
    voice.far = layer.way === 'far';
    voice.near.gain.cancelScheduledValues(0);
    voice.near.gain.value = near;
    return loud;
  }

  update(eye: Vector3, right: Vector3, boat: Vector3, turn: Quaternion): void {
    const now = this.mixer.context.currentTime;
    for (const voice of this.all) {
      if (!voice.busy) continue;
      if (now > voice.endsAt) { this.rest(voice); continue; }
      const age = Math.max(0, now - voice.startsAt);
      this.away.copy(voice.place).addScaledVector(voice.run, age);
      if (voice.onBoat) this.away.applyQuaternion(turn).add(boat);
      this.away.sub(eye);
      voice.speaker.point(this.away, right);
      voice.near.gain.setTargetAtTime(Voices.near(voice.far, voice.from, this.away.length()), now, 0.06);
    }
  }

  private lead(voice: Voice, group: Group, way: Way): void {
    const door = this.mixer.input(group, way);
    if (voice.door === door) return;
    voice.speaker.output.disconnect();
    voice.speaker.output.connect(door);
    voice.speaker.output.connect(voice.echo);
    voice.door = door;
  }

  private rest(voice: Voice): void {
    voice.source?.disconnect();
    voice.source = null;
    voice.busy = false;
  }

  /** A free voice, or the one of the quietest sound when that is quieter than the new one. */
  private room(way: Way, loud: number): Voice | null {
    const steel = way === 'steel';
    const most = settings.num('sound.voices');
    const now = this.mixer.context.currentTime;
    let used = 0;
    let free: Voice | null = null;
    let quietest: Voice | null = null;
    let level = Infinity;
    for (const voice of this.all) {
      if (!voice.busy) { if ((voice.way === 'steel') === steel) free = voice; continue; }
      used++;
      // Sounds die away, so an old one is quieter than it was.
      const left = voice.loud - (24 * Math.max(0, now - voice.startsAt)) / Math.max(0.1, voice.endsAt - voice.startsAt);
      if (left < level) { level = left; quietest = voice; }
    }
    if (used >= most) {
      if (!quietest || level >= loud) return null;
      quietest.source?.stop();
      this.rest(quietest);
      this.dropped++;
      if ((quietest.way === 'steel') === steel) return quietest;
    }
    return free ?? this.make(way);
  }

  private make(way: Way): Voice {
    const { context } = this.mixer;
    const voice: Voice = {
      tone: new BiquadFilterNode(context, { type: 'lowpass', Q: 20 * Math.log10(0.5) }), level: new GainNode(context), near: new GainNode(context), echo: new GainNode(context, { gain: 0 }),
      speaker: new Speaker(context, way), way, door: null, source: null, busy: false, startsAt: 0, endsAt: 0, loud: 0, onBoat: false, place: new Vector3(), run: new Vector3(), from: 1, far: false,
    };
    voice.tone.connect(voice.level).connect(voice.near).connect(voice.speaker.input);
    voice.echo.connect(this.mixer.echo);
    this.all.push(voice);
    return voice;
  }
}
const NOWHERE: Place = [0, 0, 0];
