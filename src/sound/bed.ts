import { Vector3 } from 'three/webgpu';
import type { Clips, Piece } from './clips';
import { loudness, type Mixer } from './mixer';
import type { BedRecipe } from './recipe';
import { Speaker } from './speaker';

const SILENT = 0.004;
/** New stretches are put in line this long before they are needed, seconds. */
const EARLY = 0.6;

/**
 * A sound that never stops. It plays random stretches of the recording and slides from one into the next,
 * so there is no loop to hear.
 */
export class Bed {
  /** One for each side of a stereo recording. */
  readonly speakers: Speaker[];
  private readonly level: GainNode;
  private readonly playing: { source: AudioBufferSourceNode; endsAt: number }[] = [];
  private nextAt = 0;
  private last: Piece | null = null;
  loud = 0;
  private asleep = true;
  private readonly next: AudioNode;

  constructor(private readonly mixer: Mixer, private readonly clips: Clips, private readonly random: () => number, readonly recipe: BedRecipe) {
    const { context } = mixer;
    const stereo = clips.pieces(recipe.clip)[0].pack === 'beds';
    this.level = new GainNode(context, { gain: 0 });
    this.speakers = Array.from({ length: stereo ? 2 : 1 }, () => new Speaker(context, recipe.way));
    if (stereo) {
      const splitter = new ChannelSplitterNode(context, { numberOfOutputs: 2 });
      this.next = splitter;
      this.speakers.forEach((speaker, side) => splitter.connect(speaker.input, side));
    } else this.next = this.speakers[0].input;
    const door = mixer.input(recipe.group, recipe.way);
    for (const speaker of this.speakers) {
      speaker.output.connect(door);
      if (recipe.echo) speaker.output.connect(new GainNode(context, { gain: recipe.echo })).connect(mixer.echo);
    }
  }

  /** `loud` is 0 to about 1.5, `near` what distance leaves over. */
  update(loud: number, near: number, rate: number): void {
    const { context } = this.mixer;
    const now = context.currentTime;
    this.loud = loud * near;
    const sleeps = this.loud < SILENT;
    if (sleeps !== this.asleep) {
      this.asleep = sleeps;
      // What is silent is taken off the line, so it costs nothing.
      if (sleeps) this.level.disconnect(); else this.level.connect(this.next);
    }
    this.level.gain.setTargetAtTime(this.loud * loudness(this.recipe.level), now, 0.15);
    for (let i = this.playing.length - 1; i >= 0; i--) {
      const { source, endsAt } = this.playing[i];
      if (endsAt < now) this.playing.splice(i, 1);
      else if (this.recipe.speed) source.playbackRate.setTargetAtTime(rate, now, 0.12);
    }
    if (this.loud < SILENT && this.nextAt < now) return;
    if (this.nextAt < now + EARLY) this.stretch(Math.max(now, this.nextAt), rate);
  }

  get busy(): boolean {
    return this.playing.length > 0 && this.loud >= SILENT;
  }

  private stretch(when: number, rate: number): void {
    const { context } = this.mixer;
    const all = this.clips.pieces(this.recipe.clip);
    const choice = all.length > 1 ? all.filter((piece) => piece !== this.last) : all;
    const piece = choice[Math.floor(this.random() * choice.length)];
    const buffer = this.clips.buffers.get(piece.pack);
    if (!buffer) return;
    this.last = piece;
    const room = piece.seconds - 0.05;
    const length = Math.min(room, 9 + 8 * this.random());
    const from = this.clips.start(piece) + (room - length) * this.random();
    // Room for an engine that speeds up in the middle of the stretch.
    const seconds = this.recipe.speed ? length / Math.max(0.3, rate * 1.4) : length;
    // A racing engine uses up its stretch quickly. Fading in and out must still both fit.
    const slide = Math.min(1.6, piece.seconds / 5, seconds * 0.45);
    const source = new AudioBufferSourceNode(context, { buffer, playbackRate: this.recipe.speed ? rate : 1 });
    const fade = new GainNode(context, { gain: 0 });
    fade.gain.setValueCurveAtTime(RISE.map((v) => v * piece.gain), when, slide);
    fade.gain.setValueCurveAtTime(FALL.map((v) => v * piece.gain), when + seconds - slide, slide);
    source.connect(fade).connect(this.level);
    source.start(when, from);
    source.stop(when + seconds + 0.05);
    this.playing.push({ source, endsAt: when + seconds });
    this.nextAt = when + seconds - slide;
  }

  /** Beds round you: their direction in degrees from the wind. */
  static around(out: Vector3, windX: number, windZ: number, degrees: number): Vector3 {
    const turn = (degrees * Math.PI) / 180;
    // The wind blows to (x, z), so it comes from the other side.
    return out.set(-windX * Math.cos(turn) + windZ * Math.sin(turn), 0, -windZ * Math.cos(turn) - windX * Math.sin(turn));
  }
}

const RISE = Array.from({ length: 33 }, (_, i) => Math.sin((Math.PI / 2) * (i / 32)));
const FALL = RISE.toReversed();
