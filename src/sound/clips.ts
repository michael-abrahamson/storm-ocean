import type { LoadItem } from '../loading/loader';
import index from './clips.json';

/** One piece in a pack. `hit` is where its attack is, `gain` makes its loud part 0 dB. */
export interface Piece { pack: string; from: number; seconds: number; hit: number; gain: number }
export type ClipName = keyof typeof index;
export type BedName = 'sea' | 'roar' | 'gusts' | 'rainSea' | 'rumble' | 'slop' | 'whistle' | 'rattle' | 'howl' | 'cloth' | 'rainMetal' | 'rainGlass' | 'diesel' | 'engineRoom' | 'drain' | 'runAft' | 'surge' | 'wipers' | 'drips';
export type HitName = Exclude<ClipName, BedName>;

const PACKS = ['beds', 'boat', 'hits'] as const;
/** The sea, wind and rain are waited for. The rest arrives while the shaders are built and the user reads "Press any key". */
export const SOUND_FILES: readonly Omit<LoadItem, 'kind'>[] = PACKS.map((name) => ({ id: `sound-${name}`, label: 'the sounds', url: `${import.meta.env.BASE_URL}sound/${name}.mp3`, needed: name === 'beds' ? 'first' : 'near' }));
/** Every pack starts with a click at this second. MP3 readers add some silence, and the click shows how much. */
const MARK = 0.1;
const MARK_MIDDLE = 12 / 48_000;

/** All recordings, and a memory of when each was last heard. */
export class Clips {
  readonly buffers = new Map<string, AudioBuffer>();
  private readonly shift = new Map<string, number>();
  private readonly heard = new Map<Piece, number>();
  private readonly list = index as Record<ClipName, Piece[]>;

  constructor(private readonly random: () => number) {}

  /** Can run before the first key press, because it only unpacks. */
  async unpack(file: (id: string) => unknown): Promise<void> {
    const reader = new OfflineAudioContext(1, 1, 48_000);
    await Promise.all(PACKS.map(async (name) => {
      const bytes = await file(`sound-${name}`);
      if (!(bytes instanceof ArrayBuffer)) return;
      const buffer = await reader.decodeAudioData(bytes);
      const data = buffer.getChannelData(0);
      let top = 0;
      for (let i = 0; i < 0.2 * buffer.sampleRate; i++) if (Math.abs(data[i]) > Math.abs(data[top])) top = i;
      this.buffers.set(name, buffer);
      this.shift.set(name, top / buffer.sampleRate - MARK - MARK_MIDDLE);
    }));
  }

  pieces(name: ClipName): readonly Piece[] {
    return this.list[name];
  }

  /** Where a piece starts in its unpacked file, seconds. */
  start(piece: Piece): number {
    return piece.from + (this.shift.get(piece.pack) ?? 0);
  }

  /** A take that nobody heard in the last `gap` seconds before `when`. Undefined when all are too fresh. */
  fresh(name: ClipName, when: number, gap: number): Piece | undefined {
    const free = this.list[name].filter((piece) => this.buffers.has(piece.pack) && Math.abs(when - (this.heard.get(piece) ?? -Infinity)) >= gap);
    return free[Math.floor(this.random() * free.length)];
  }

  remember(piece: Piece, when: number): void {
    this.heard.set(piece, when);
  }
}
