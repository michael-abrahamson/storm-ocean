import './loader.css';
import { rainTile } from './rain';

export type Needed = 'first' | 'near' | 'later';

export interface LoadItem {
  id: string;
  /** Plain words that fit after "Downloading", for example "the trawler". */
  label: string;
  url: string;
  kind: 'buffer' | 'json';
  /** 'first' is waited for. 'near' and then 'later' load quietly afterwards. */
  needed: Needed;
  /** The scene cannot start without it, so there is no "Carry on" button. */
  required?: boolean;
}

export interface LoadReport {
  downloadedBytes: number;
  /** Bytes that came from this browser's own store. */
  storedBytes: number;
  /** From run() until everything needed first had arrived. */
  downloadMs: number;
  /** From run() until the "Press any key" question. */
  readyMs: number;
  files: { id: string; bytes: number; ms: number; stored: boolean }[];
  /** Files the user chose to carry on without. */
  missing: string[];
}

export interface LoaderOptions {
  /** Change it when files change, so nobody keeps old ones. */
  version?: string;
  /** Keep files for the next visit. Off during development, so edited files always show. */
  store?: boolean;
}

export interface Loader {
  readonly report: LoadReport;
  add(item: LoadItem): void;
  /** Resolves when all 'first' files are in. The same map keeps filling with the others. */
  run(): Promise<Map<string, unknown>>;
  /** Waits for one file. Gives undefined when the user carried on without it. */
  file(id: string): Promise<unknown>;
  /** Shows a step after the download, for example "Preparing textures". Total 0 means not known. */
  stage(text: string, done: number, total: number): void;
  /** Asks for a key press or click. The press may start sound. */
  ready(): Promise<void>;
  fadeOut(): Promise<void>;
}

interface Progress { got: number; total: number | null; done: boolean }
interface Waiting { promise: Promise<unknown>; resolve(value: unknown): void }
interface Loaded { bytes: Uint8Array<ArrayBuffer>; stored: boolean }

const ORDER_QUIET: readonly Needed[] = ['near', 'later'];
const AT_ONCE = 6;
const STALL_MS = 30_000;
const SIZE_WAIT_MS = 2_000;
const STORE_PREFIX = 'storm-ocean-files-';
const IGNORED_KEYS = /^(Tab|Shift|Control|Alt|AltGraph|Meta|CapsLock|F\d+)$/;

const mb = (bytes: number): string => (bytes / 1e6).toFixed(1);
const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

const MARKUP = `
<div class="load-rain" aria-hidden="true"><i></i><i></i></div>
<div class="load-words">
  <div class="load-status">
    <p class="load-big" data-now>Starting</p>
    <p class="load-small" data-detail>&nbsp;</p>
    <div class="load-line" role="progressbar" aria-label="Loading" hidden><i></i></div>
  </div>
  <button type="button" class="load-ask" hidden><span class="load-big">Press any key</span><span class="load-small">This also starts the sound</span></button>
</div>
${import.meta.env.DEV ? '' : '<a class="load-credits" href="./credits.html">Credits</a>'}
<div class="load-fail" role="alert" hidden>
  <p class="load-big" data-fail-name></p>
  <p class="load-small" data-fail-why></p>
  <div><button type="button" data-retry>Try again</button><button type="button" data-skip>Carry on without it</button></div>
</div>`;

export function createLoader(parent: HTMLElement, options: LoaderOptions = {}): Loader {
  return new OutOfTheDark(parent, options);
}

/** Loading screen C: black, faint rain, and the real first frame coming up at the end. */
class OutOfTheDark implements Loader {
  readonly report: LoadReport = { downloadedBytes: 0, storedBytes: 0, downloadMs: 0, readyMs: 0, files: [], missing: [] };
  private readonly root = document.createElement('div');
  private readonly items = new Map<string, LoadItem>();
  private readonly waiting = new Map<string, Waiting>();
  private readonly progress = new Map<string, Progress>();
  private readonly result = new Map<string, unknown>();
  private readonly storeName: string;
  private readonly useStore: boolean;
  private store: Cache | null = null;
  private startedAt = 0;
  private latest = '';
  private question: Promise<unknown> = Promise.resolve();

  constructor(parent: HTMLElement, options: LoaderOptions) {
    this.storeName = STORE_PREFIX + (options.version ?? '1');
    this.useStore = options.store ?? !import.meta.env.DEV;
    this.root.className = 'load';
    this.root.innerHTML = MARKUP;
    for (const layer of this.root.querySelectorAll<HTMLElement>('.load-rain i')) layer.style.backgroundImage = rainTile();
    parent.append(this.root);
  }

  add(item: LoadItem): void {
    if (this.items.has(item.id)) throw new Error(`"${item.id}" is already on the loading list`);
    this.items.set(item.id, item);
    this.waiting.set(item.id, newWaiting());
    if (item.needed === 'first') this.progress.set(item.id, { got: 0, total: null, done: false });
  }

  async run(): Promise<Map<string, unknown>> {
    this.startedAt = performance.now();
    this.store = this.useStore ? await openStore(this.storeName) : null;
    await this.learnSizes();
    await this.loadLevel('first');
    this.report.downloadMs = performance.now() - this.startedAt;
    void this.loadQuietly();
    return this.result;
  }

  file(id: string): Promise<unknown> {
    const waiting = this.waiting.get(id);
    if (!waiting) throw new Error(`"${id}" is not on the loading list`);
    return waiting.promise;
  }

  stage(text: string, done: number, total: number): void {
    this.say(text, total > 0 ? `${done} of ${total}` : `${done} done. The total is not known.`, total > 0 ? done / total : null);
  }

  ready(): Promise<void> {
    this.report.readyMs = performance.now() - this.startedAt;
    const ask = this.part<HTMLButtonElement>('.load-ask');
    this.part('.load-status').hidden = true;
    ask.hidden = false;
    ask.focus({ preventScroll: true });
    return new Promise((resolve) => {
      const inFail = (e: Event): boolean => e.target instanceof Element && e.target.closest('.load-fail, .load-credits') !== null;
      const press = (e: Event): void => {
        if (inFail(e)) return;
        if (e instanceof KeyboardEvent && (e.repeat || e.ctrlKey || e.altKey || e.metaKey || IGNORED_KEYS.test(e.key))) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        window.removeEventListener('keydown', press, true);
        this.root.removeEventListener('click', press);
        resolve();
      };
      window.addEventListener('keydown', press, true);
      this.root.addEventListener('click', press);
    });
  }

  async fadeOut(): Promise<void> {
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.part('.load-words').hidden = true;
    this.part('.load-rain').hidden = true;
    this.root.querySelector('.load-credits')?.remove();
    const fade = this.root.animate({ backgroundColor: ['#000', '#0000'] }, { duration: calm ? 600 : 2600, easing: 'ease-in-out', fill: 'forwards' });
    await fade.finished;
    // The box stays, empty and see-through, in case a quiet file fails later.
    this.root.classList.add('load-gone');
    fade.cancel();
  }

  // Loading

  private async loadQuietly(): Promise<void> {
    for (const level of ORDER_QUIET) await this.loadLevel(level);
  }

  /** Asks how big the first files are, so the total is known from the start. A server that does not say is no problem. */
  private async learnSizes(): Promise<void> {
    await Promise.all([...this.progress].map(async ([id, progress]) => {
      const url = this.items.get(id)?.url;
      if (!url || (await this.store?.match(url))) return;
      const answer = await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(SIZE_WAIT_MS) }).catch(() => null);
      if (answer?.ok) progress.total = honestTotal(answer);
    }));
  }

  private async loadLevel(level: Needed): Promise<void> {
    const queue = [...this.items.values()].filter((item) => item.needed === level);
    const worker = async (): Promise<void> => {
      for (let item = queue.shift(); item; item = queue.shift()) await this.loadOne(item);
    };
    await Promise.all(Array.from({ length: AT_ONCE }, worker));
  }

  private async loadOne(item: LoadItem): Promise<void> {
    for (;;) {
      try {
        const value = await this.fetchItem(item);
        this.result.set(item.id, value);
        this.waiting.get(item.id)?.resolve(value);
        return;
      } catch (error) {
        const retry = await this.askInTurn(item, plainReason(error));
        if (retry) continue;
        this.report.missing.push(item.id);
        this.progress.delete(item.id);
        this.waiting.get(item.id)?.resolve(undefined);
        return;
      }
    }
  }

  private async fetchItem(item: LoadItem): Promise<unknown> {
    const start = performance.now();
    const progress = this.progress.get(item.id);
    const { bytes, stored } = await this.fetchBytes(item, progress);
    const open = await unpack(bytes);
    const value: unknown = item.kind === 'json' ? JSON.parse(new TextDecoder().decode(open)) : open;
    if (!stored) await this.keep(item.url, bytes);
    if (progress) { progress.got = progress.total = bytes.byteLength; progress.done = true; }
    this.report[stored ? 'storedBytes' : 'downloadedBytes'] += bytes.byteLength;
    this.report.files.push({ id: item.id, bytes: bytes.byteLength, ms: performance.now() - start, stored });
    this.showDownload();
    return value;
  }

  private async fetchBytes(item: LoadItem, progress: Progress | undefined): Promise<Loaded> {
    const kept = await this.store?.match(item.url);
    if (kept) return { bytes: new Uint8Array(await kept.arrayBuffer()), stored: true };
    this.latest = item.label;
    const stop = new AbortController();
    const response = await patiently(fetch(item.url, { signal: stop.signal }), stop);
    checkAnswer(response);
    const total = honestTotal(response);
    if (progress) { progress.got = 0; progress.total = total; }
    const chunks: Uint8Array<ArrayBuffer>[] = [];
    let got = 0;
    const reader = response.body?.getReader();
    while (reader) {
      const { done, value } = await patiently(reader.read(), stop);
      if (done) break;
      chunks.push(value);
      got += value.byteLength;
      if (progress) { progress.got = got; this.showDownload(); }
    }
    if (total !== null && got !== total) throw new Error(`Only ${mb(got)} of ${mb(total)} MB arrived.`);
    return { bytes: join(chunks, got), stored: false };
  }

  private async keep(url: string, bytes: Uint8Array<ArrayBuffer>): Promise<void> {
    try { await this.store?.put(url, new Response(bytes)); } catch { /* No room: it is downloaded again next time. */ }
  }

  // Screen

  private showDownload(): void {
    const list = [...this.progress.values()];
    if (list.every((p) => p.done)) return;
    const got = list.reduce((sum, p) => sum + p.got, 0);
    const known = list.every((p) => p.total !== null);
    const total = list.reduce((sum, p) => sum + (p.total ?? 0), 0);
    const files = `${list.filter((p) => p.done).length} of ${list.length} files`;
    const size = known ? `${mb(got)} of ${mb(total)} MB` : `${mb(got)} MB so far, full size not known`;
    this.say(this.latest ? `Downloading ${this.latest}` : 'Opening stored files', `${size}. ${files}.`, known && total > 0 ? got / total : null);
  }

  private say(now: string, detail: string, share: number | null): void {
    this.part('[data-now]').textContent = now;
    this.part('[data-detail]').textContent = detail;
    const line = this.part('.load-line');
    line.hidden = share === null;
    if (share === null) return;
    line.setAttribute('aria-valuenow', String(Math.round(share * 100)));
    (line.firstElementChild as HTMLElement).style.transform = `scaleX(${Math.min(1, share)})`;
  }

  /** One question at a time, however many files fail. Resolves true for "Try again". */
  private askInTurn(item: LoadItem, why: string): Promise<boolean> {
    const answer = this.question.then(() => this.askAboutFailure(item, why));
    this.question = answer;
    return answer;
  }

  private askAboutFailure(item: LoadItem, why: string): Promise<boolean> {
    const box = this.part('.load-fail');
    const retry = this.part<HTMLButtonElement>('[data-retry]');
    const skip = this.part<HTMLButtonElement>('[data-skip]');
    this.part('[data-fail-name]').textContent = `${capital(item.label)} did not arrive`;
    this.part('[data-fail-why]').textContent = `${why} File: ${item.url}${item.required ? '. We cannot start without this one.' : ''}`;
    skip.hidden = item.required === true;
    box.hidden = false;
    this.root.classList.add('load-asking');
    if (!this.root.classList.contains('load-gone')) retry.focus({ preventScroll: true });
    return new Promise((resolve) => {
      const answer = (again: boolean) => (): void => {
        box.hidden = true;
        this.root.classList.remove('load-asking');
        resolve(again);
      };
      retry.onclick = answer(true);
      skip.onclick = answer(false);
    });
  }

  private part<T extends HTMLElement = HTMLElement>(selector: string): T {
    const found = this.root.querySelector<T>(selector);
    if (!found) throw new Error(`Loading screen has no ${selector}`);
    return found;
  }
}

function newWaiting(): Waiting {
  let resolve: Waiting['resolve'] = () => {};
  const promise = new Promise<unknown>((done) => { resolve = done; });
  return { promise, resolve };
}

/** Opens this version's store and removes older ones. Null when the browser has none. */
async function openStore(name: string): Promise<Cache | null> {
  try {
    for (const old of await caches.keys()) if (old.startsWith(STORE_PREFIX) && old !== name) await caches.delete(old);
    return await caches.open(name);
  } catch {
    return null;
  }
}

/** Gives up when nothing happens for a while, so a dead connection becomes a clear failure. */
async function patiently<T>(work: Promise<T>, stop: AbortController): Promise<T> {
  const timer = setTimeout(() => stop.abort(new Error('The connection went quiet for 30 seconds.')), STALL_MS);
  try { return await work; } finally { clearTimeout(timer); }
}

/** The finished version packs models as gzip files under their own name (see vite.config.ts). Gzip always starts with these two bytes. */
async function unpack(bytes: Uint8Array<ArrayBuffer>): Promise<ArrayBuffer> {
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return bytes.buffer;
  return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

function plainReason(error: unknown): string {
  if (error instanceof SyntaxError) return 'The file is damaged.';
  if (error instanceof TypeError) return 'The connection broke.';
  return error instanceof Error ? error.message : String(error);
}

function checkAnswer(response: Response): void {
  if (!response.ok) throw new Error(`The server answered ${response.status}.`);
  // Vite answers with the page itself when a file is missing.
  if (response.headers.get('content-type')?.startsWith('text/html')) throw new Error('The file is missing on the server.');
}

/** Null when the server does not say, or gives the packed size, which does not match what we count. */
function honestTotal(response: Response): number | null {
  const length = Number(response.headers.get('content-length'));
  return length > 0 && !response.headers.has('content-encoding') ? length : null;
}

function join(chunks: readonly Uint8Array<ArrayBuffer>[], length: number): Uint8Array<ArrayBuffer> {
  const all = new Uint8Array(length);
  let at = 0;
  for (const chunk of chunks) { all.set(chunk, at); at += chunk.byteLength; }
  return all;
}
