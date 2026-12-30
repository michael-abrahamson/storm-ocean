import { settings } from '../settings/store';
import './tools.css';
import type { Perf, PerfData } from './perf-types';
import { button, el, keepInputInside, onLetter, shownMemory } from './shared';

/*
 * Why not the three.js r188 Inspector: it is a developer tool with seven tabs that times every node through the renderer.
 * It has no slowest 1 percent, limits, physics or detail levels. It is still useful by hand to hunt for one slow pass.
 */

type Level = 'good' | 'slow' | 'bad';
type Words = Record<Level, string>;
interface Row {
  value: Text;
  mark: HTMLElement | null;
  text: () => string;
  level: (() => Level | '') | null;
  shownText: string;
  shownLevel: string;
}

const LIMIT = { goodFps: 59, badFps: 45, goodMs: 17.2, badMs: 1000 / 45 } as const;
const SPEED_WORDS: Words = { good: '● good', slow: '▲ slow', bad: '■ too slow' };
const MEMORY_WORDS: Words = { good: '● good', slow: '▲ nearly full', bad: '■ too much' };
const BAR_COLOURS: Words = { good: '#8fa39d', slow: '#f0b429', bad: '#ff7a5c' };

const WINDOW_MS = 10_000;
const TEXT_EVERY_MS = 250;
const ROWS_PER_FRAME = 2;
/** Ten seconds at 800 frames a second. */
const RING = 8192;
/** Frame times are sorted into steps of a quarter millisecond, up to 250 ms. */
const BINS = 1000;
const BIN_MS = 0.25;
const GRAPH = { width: 284, height: 40, topMs: 40, barWidth: 2 } as const;

const levelOfMs = (ms: number): Level => (ms <= LIMIT.goodMs ? 'good' : ms <= LIMIT.badMs ? 'slow' : 'bad');
const levelOfFps = (fps: number): Level => (fps >= LIMIT.goodFps ? 'good' : fps >= LIMIT.badFps ? 'slow' : 'bad');
const memoryLimit = () => settings.num('quality.textureLimit') * 1024 ** 2;
const levelOfMemory = (bytes: number): Level => (bytes <= memoryLimit() * 0.85 ? 'good' : bytes <= memoryLimit() ? 'slow' : 'bad');

const NOT_MEASURED = 'not measured';
const thousands = new Intl.NumberFormat('en-GB');
const time = (ms: number): string => (ms < 0 ? NOT_MEASURED : `${ms.toFixed(ms < 10 ? 2 : 1)} ms`);
const count = (n: number): string => (n < 0 ? NOT_MEASURED : n < 1e6 ? thousands.format(n) : `${(n / 1e6).toFixed(2)} million`);
const detail = (level: number): string => ['fine', 'middle', 'far'][level] ?? String(level);

function size(bytes: number): string {
  if (bytes < 0) return NOT_MEASURED;
  return bytes < 1024 ** 3 ? `${Math.round(bytes / 1024 ** 2)} MB` : `${(bytes / 1024 ** 3).toFixed(2)} GB`;
}

function emptyData(): PerfData {
  return {
    cpuMs: -1, physicsMs: -1, gpuMs: -1, gpuOcean: -1, gpuClouds: -1, gpuBeams: -1, gpuParticles: -1, gpuShadows: -1, gpuEffects: -1,
    drawCalls: -1, triangles: -1, particles: 0, particlesMax: 0, pooled: 0, pooledMax: 0, lodBoat: 0, lodTower: 0,
    lodCliff0: 0, lodCliff1: 0, lodCliff2: 0, geometries: -1, textures: -1, gpuBytes: -1, width: 0, height: 0, sounds: 0,
  };
}

/** Frame times of the last ten seconds. Works without making objects. */
class FrameTimes {
  averageMs = 0;
  /** Average of the slowest 1 percent of frames. */
  slowestMs = 0;
  private readonly ring = new Float32Array(RING);
  private readonly bins = new Uint16Array(BINS);
  private at = 0;
  private filled = 0;

  push(ms: number): void {
    this.ring[this.at] = ms;
    this.at = (this.at + 1) % RING;
    if (this.filled < RING) this.filled++;
  }

  summarise(): void {
    this.bins.fill(0);
    let total = 0;
    let frames = 0;
    while (frames < this.filled && total < WINDOW_MS) {
      const ms = this.ring[(this.at - 1 - frames + RING) % RING]!;
      this.bins[Math.min(BINS - 1, Math.floor(ms / BIN_MS))]!++;
      total += ms;
      frames++;
    }
    if (frames === 0) return;
    this.averageMs = total / frames;
    this.slowestMs = this.averageOfTop(Math.ceil(frames / 100));
  }

  private averageOfTop(wanted: number): number {
    let left = wanted;
    let sum = 0;
    for (let bin = BINS - 1; bin >= 0 && left > 0; bin--) {
      const used = Math.min(left, this.bins[bin]!);
      sum += used * (bin + 0.5) * BIN_MS;
      left -= used;
    }
    return sum / wanted;
  }
}

/** Each frame draws one bar at the moving position and wipes the space ahead of it. */
class FrameGraph {
  readonly canvas = el('canvas', 'so-graph');
  private readonly pen: CanvasRenderingContext2D;
  private x = 0;

  constructor() {
    const scale = Math.max(1, devicePixelRatio);
    this.canvas.width = Math.round(GRAPH.width * scale);
    this.canvas.height = Math.round(GRAPH.height * scale);
    this.canvas.setAttribute('role', 'img');
    this.canvas.setAttribute('aria-label', 'Moving graph of frame times. The line marks 16.6 milliseconds.');
    const pen = this.canvas.getContext('2d');
    if (!pen) throw new Error('This browser cannot draw the frame graph');
    this.pen = pen;
    pen.scale(scale, scale);
  }

  push(ms: number): void {
    const { pen, x } = this;
    const height = Math.max(1, Math.min(1, ms / GRAPH.topMs) * GRAPH.height);
    pen.clearRect(x, 0, GRAPH.barWidth * 6, GRAPH.height);
    pen.fillStyle = BAR_COLOURS[levelOfMs(ms)];
    pen.fillRect(x, GRAPH.height - height, GRAPH.barWidth, height);
    this.x = (x + GRAPH.barWidth) % GRAPH.width;
  }
}

export function createPerf(parent: HTMLElement): Perf {
  return new PerformanceView(parent);
}

class PerformanceView implements Perf {
  readonly data = emptyData();
  private readonly box = el('section', 'so-box so-perf');
  private readonly opener = button('Performance (P)', () => this.show(true), 'so-opener so-opener-left');
  private readonly times = new FrameTimes();
  private readonly graph = new FrameGraph();
  private readonly rows: Row[] = [];
  private readonly card = el('p', 'so-card', 'Graphics card: not known yet');
  private readonly memory = shownMemory('performance');
  private shown = true;
  private lastFrame = 0;
  private nextText = 0;
  /** Counted from one. Zero means waiting for the next round. */
  private nextRow = 0;

  constructor(parent: HTMLElement) {
    this.box.setAttribute('aria-label', 'Performance');
    this.build();
    keepInputInside(this.box);
    parent.append(this.box, this.opener);
    onLetter('p', () => this.show(!this.shown));
    this.show(this.memory.read());
  }

  get visible(): boolean { return this.shown; }

  setCard(name: string): void { this.card.textContent = `Graphics card: ${name}`; }

  frame(nowMs: number): void {
    const ms = nowMs - this.lastFrame;
    const first = this.lastFrame === 0;
    this.lastFrame = nowMs;
    if (first || ms <= 0) return;
    this.times.push(ms);
    if (!this.shown) return;
    this.graph.push(ms);
    this.writeSomeRows(nowMs);
  }

  private show(shown: boolean): void {
    this.shown = shown;
    this.box.hidden = !shown;
    this.opener.hidden = shown;
    this.memory.write(shown);
  }

  /** Spreads the text over a few frames, so no single frame pays for all of it. */
  private writeSomeRows(nowMs: number): void {
    if (this.nextRow === 0) {
      if (nowMs < this.nextText) return;
      this.nextText = nowMs + TEXT_EVERY_MS;
      this.times.summarise();
      this.nextRow = 1;
      return;
    }
    const start = this.nextRow - 1;
    const end = Math.min(this.rows.length, start + ROWS_PER_FRAME);
    for (let i = start; i < end; i++) writeRow(this.rows[i]!);
    this.nextRow = end === this.rows.length ? 0 : end + 1;
  }

  // Building

  private build(): void {
    const head = el('header', 'so-head');
    head.append(el('h2', '', 'Performance'), button('Hide (P)', () => this.show(false)));
    this.box.append(head);
    this.buildSpeed();
    this.buildProcessor();
    this.buildGraphics();
    this.buildScene();
    this.box.append(this.card);
  }

  private buildSpeed(): void {
    const t = this.times;
    const list = this.list('so-top');
    this.row(list, 'Frames a second', () => (1000 / t.averageMs).toFixed(0), SPEED_WORDS, () => levelOfFps(1000 / t.averageMs));
    this.row(list, 'Frame time', () => time(t.averageMs), SPEED_WORDS, () => levelOfMs(t.averageMs));
    this.row(list, 'Slowest 1% of frames', () => time(t.slowestMs), SPEED_WORDS, () => levelOfMs(t.slowestMs));
    const graph = el('div', 'so-graph-box');
    graph.append(this.graph.canvas, el('span', 'so-graph-line'), el('span', 'so-graph-label', '16.6 ms'));
    this.box.append(graph);
  }

  private buildProcessor(): void {
    const d = this.data;
    const list = this.list('', 'Processor');
    this.row(list, 'Our code', () => time(d.cpuMs));
    this.row(list, 'Physics', () => time(d.physicsMs));
    this.row(list, 'Page memory', () => size(pageMemory()));
  }

  private buildGraphics(): void {
    const d = this.data;
    const list = this.list('', 'Graphics card');
    this.row(list, 'Whole frame', () => time(d.gpuMs), SPEED_WORDS, () => (d.gpuMs < 0 ? '' : levelOfMs(d.gpuMs)));
    this.row(list, 'Memory, estimate', () => size(d.gpuBytes), MEMORY_WORDS, () => (d.gpuBytes < 0 ? '' : levelOfMemory(d.gpuBytes)));
    this.row(list, 'Ocean', () => time(d.gpuOcean));
    this.row(list, 'Clouds', () => time(d.gpuClouds));
    this.row(list, 'Beams', () => time(d.gpuBeams));
    this.row(list, 'Particles', () => time(d.gpuParticles));
    this.row(list, 'Shadows', () => time(d.gpuShadows));
    this.row(list, 'Final effects', () => time(d.gpuEffects));
  }

  private buildScene(): void {
    const d = this.data;
    const list = this.list('', 'In the picture');
    this.row(list, 'Drawing size', () => `${d.width} × ${d.height}`);
    this.row(list, 'Draw calls', () => count(d.drawCalls));
    this.row(list, 'Triangles', () => count(d.triangles));
    this.row(list, 'Shapes', () => count(d.geometries));
    this.row(list, 'Textures', () => count(d.textures));
    this.row(list, 'Particles', () => `${count(d.particles)} of ${count(d.particlesMax)}`);
    this.row(list, 'Reused objects', () => `${count(d.pooled)} of ${count(d.pooledMax)}`);
    this.row(list, 'Boat and tower detail', () => `${detail(d.lodBoat)}, ${detail(d.lodTower)}`);
    this.row(list, 'Cliff: fine, middle, far', () => `${d.lodCliff0}, ${d.lodCliff1}, ${d.lodCliff2}`);
    this.row(list, 'Sounds playing', () => count(d.sounds));
  }

  private list(className: string, heading = ''): HTMLDListElement {
    if (heading) this.box.append(el('h3', '', heading));
    const list = el('dl', className);
    this.box.append(list);
    return list;
  }

  private row(list: HTMLDListElement, label: string, text: () => string, words?: Words, level?: () => Level | ''): void {
    const line = el('div');
    const cell = el('dd');
    const value = document.createTextNode('…');
    const mark = words ? el('span', 'so-mark') : null;
    if (mark && words) {
      mark.append(el('span', 'so-good', words.good), el('span', 'so-slow', words.slow), el('span', 'so-bad', words.bad));
      cell.append(mark);
    }
    cell.append(value);
    line.append(el('dt', '', label), cell);
    list.append(line);
    this.rows.push({ value, mark, text, level: level ?? null, shownText: '', shownLevel: '' });
  }
}

/** Only Chrome and Edge tell us this. */
function pageMemory(): number {
  const { memory } = performance as Performance & { memory?: { usedJSHeapSize: number } };
  return memory ? memory.usedJSHeapSize : -1;
}

function writeRow(row: Row): void {
  const text = row.text();
  if (text !== row.shownText) row.value.nodeValue = row.shownText = text;
  if (!row.mark || !row.level) return;
  const level = row.level();
  if (level !== row.shownLevel) row.mark.dataset.level = row.shownLevel = level;
}
