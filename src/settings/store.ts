import { TOOLS } from '../core/release';
import { SETTINGS } from './settings';
import type { Setting, SettingValue } from './types';

export type Values = Record<string, SettingValue>;

export interface Version {
  name: string;
  /** ISO date. */
  saved: string;
  values: Values;
}

export interface ImportResult {
  ok: boolean;
  /** Why nothing was read, in plain words. Empty when ok. */
  error: string;
  /** Good entries, whether or not they changed anything. */
  read: number;
  /** Ids this build does not know. */
  unknown: number;
  /** Known ids with a value of the wrong kind. */
  invalid: number;
  /** Numbers moved to the nearest allowed value. */
  clamped: number;
}

/** The part of localStorage the store needs. */
export type Shelf = Pick<Storage, 'getItem' | 'setItem'>;

/** Stand-ins for a saved version when comparing. */
export const NOW = '\u0000now';
export const DEFAULTS = '\u0000defaults';

type ValueListener = (value: SettingValue) => void;
type AnyListener = (id: string, value: SettingValue) => void;
interface Change { id: string; before: SettingValue; after: SettingValue }

const KEY = 'storm-ocean.settings.v1';
const FILE_FORMAT = 'storm-ocean-settings';
const HISTORY_LIMIT = 200;
const SAVE_DELAY_MS = 300;

/** Returns the value to store, or undefined when it cannot be used at all. */
export function clean(setting: Setting, value: unknown): SettingValue | undefined {
  switch (setting.kind) {
    case 'number':
      if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;
      return Math.min(setting.max, Math.max(setting.min, value));
    case 'switch':
      return typeof value === 'boolean' ? value : undefined;
    case 'choice':
      return setting.options.some((o) => o.value === value) ? (value as string) : undefined;
    case 'colour':
      return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : undefined;
  }
}

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

export class SettingsStore {
  readonly list: readonly Setting[];
  private readonly byId = new Map<string, Setting>();
  private readonly values = new Map<string, SettingValue>();
  /** The user's own defaults, only where they differ from the built-in ones. */
  private ownDefaults = new Map<string, SettingValue>();
  private saved: Version[] = [];
  private readonly listeners = new Map<string, Set<ValueListener>>();
  private readonly anyListeners = new Set<AnyListener>();
  private readonly stateListeners = new Set<() => void>();
  private undoStack: Change[][] = [];
  private redoStack: Change[][] = [];
  private openStep: Map<string, Change> | null = null;
  private held: Values | null = null;
  private side = '';
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(list: readonly Setting[], private readonly shelf: Shelf | null) {
    this.list = list;
    for (const s of list) {
      this.byId.set(s.id, s);
      this.values.set(s.id, s.def);
    }
    this.load();
  }

  // Reading

  num(id: string): number { return this.read(id, 'number') as number; }
  bool(id: string): boolean { return this.read(id, 'switch') as boolean; }
  str(id: string): string {
    const v = this.values.get(id);
    if (typeof v !== 'string') throw new Error(`Setting "${id}" is not text`);
    return v;
  }

  get(id: string): SettingValue {
    const v = this.values.get(id);
    if (v === undefined) throw new Error(`Unknown setting "${id}"`);
    return v;
  }

  setting(id: string): Setting {
    const s = this.byId.get(id);
    if (!s) throw new Error(`Unknown setting "${id}"`);
    return s;
  }

  default(id: string): SettingValue { return this.ownDefaults.get(id) ?? this.setting(id).def; }
  isChanged(id: string): boolean { return this.get(id) !== this.default(id); }
  changed(): string[] { return this.list.filter((s) => this.isChanged(s.id)).map((s) => s.id); }

  /** False when the value has a safe range and is outside it. */
  isRealistic(id: string): boolean {
    const s = this.setting(id);
    if (s.kind !== 'number' || !s.safe) return true;
    const v = this.num(id);
    return v >= s.safe[0] && v <= s.safe[1];
  }

  // Changing

  /** Numbers are clamped. Returns false, and keeps the old value, when the value cannot be used. */
  set(id: string, value: SettingValue): boolean {
    const next = clean(this.setting(id), value);
    if (next === undefined) return false;
    this.keepCompared();
    this.asStep(() => this.change(id, next));
    return true;
  }

  /** Everything changed until endStep is one undo step, for example a slider drag. */
  beginStep(): void { this.openStep ??= new Map(); }

  endStep(): void {
    const step = this.openStep;
    if (!step) return;
    this.openStep = null;
    const changes = [...step.values()].filter((c) => c.before !== c.after);
    if (changes.length === 0) return;
    this.undoStack.push(changes);
    if (this.undoStack.length > HISTORY_LIMIT) this.undoStack.shift();
    this.redoStack = [];
    this.stateChanged();
  }

  get canUndo(): boolean { return this.undoStack.length > 0; }
  get canRedo(): boolean { return this.redoStack.length > 0; }

  undo(): void {
    this.settle();
    const step = this.undoStack.pop();
    if (!step) return;
    for (const c of step) this.write(c.id, c.before);
    this.redoStack.push(step);
    this.stateChanged();
  }

  redo(): void {
    this.settle();
    const step = this.redoStack.pop();
    if (!step) return;
    for (const c of step) this.write(c.id, c.after);
    this.undoStack.push(step);
    this.stateChanged();
  }

  reset(id: string): void { this.set(id, this.default(id)); }

  resetAll(): void {
    this.settle();
    this.asStep(() => { for (const s of this.list) this.change(s.id, this.default(s.id)); });
  }

  // Defaults

  /** The present values become the defaults. Not an undo step: nothing on screen changes. */
  makeDefault(): void {
    this.keepCompared();
    this.endStep();
    this.ownDefaults = new Map(this.list.filter((s) => this.get(s.id) !== s.def).map((s) => [s.id, this.get(s.id)]));
    this.stateChanged();
  }

  get hasOwnDefaults(): boolean { return this.ownDefaults.size > 0; }

  /** Back to the built-in defaults. The present values stay as they are. */
  clearDefaults(): void {
    this.ownDefaults.clear();
    this.stateChanged();
  }

  // Versions

  versions(): readonly Version[] { return this.saved; }

  /** Saves the present values. An existing version with this name is replaced. */
  saveVersion(name: string): boolean {
    const title = name.trim().slice(0, 40);
    if (!title) return false;
    this.keepCompared();
    const version: Version = { name: title, saved: new Date().toISOString(), values: this.snapshot() };
    const at = this.saved.findIndex((v) => v.name === title);
    if (at < 0) this.saved.push(version);
    else this.saved[at] = version;
    this.stateChanged();
    return true;
  }

  loadVersion(name: string): boolean {
    if (!this.saved.some((v) => v.name === name)) return false;
    this.settle();
    this.asStep(() => this.applyAll(this.valuesOf(name)));
    return true;
  }

  deleteVersion(name: string): void {
    this.settle();
    this.saved = this.saved.filter((v) => v.name !== name);
    this.stateChanged();
  }

  // Comparing

  /** Which side is on screen, or an empty string when not comparing. */
  get comparing(): string { return this.side; }

  /** Shows a, then b, then a again. The user's own values are held until endCompare. */
  toggleCompare(a: string, b: string): void {
    this.endStep();
    this.held ??= this.snapshot();
    this.side = this.side === a ? b : a;
    const values = this.valuesOf(this.side);
    for (const s of this.list) this.write(s.id, values[s.id] ?? s.def, false);
    this.stateChanged();
  }

  /** Keep what is on screen (one undo step), or go back to the values held before comparing. */
  endCompare(keep: boolean): void {
    const { held } = this;
    if (!held) return;
    this.held = null;
    this.side = '';
    if (keep) this.asStep(() => this.recordSince(held));
    else for (const s of this.list) this.write(s.id, held[s.id] ?? s.def);
    this.stateChanged();
  }

  // Files

  exportText(name = ''): string {
    return JSON.stringify({ format: FILE_FORMAT, version: 1, name, saved: new Date().toISOString(), values: this.snapshot() }, null, 2);
  }

  /** Settings that are not in the file keep their value. The whole import is one undo step. */
  importText(text: string): ImportResult {
    const result: ImportResult = { ok: false, error: '', read: 0, unknown: 0, invalid: 0, clamped: 0 };
    let data: unknown;
    try { data = JSON.parse(text); } catch { return { ...result, error: 'This file is not valid JSON.' }; }
    if (!isRecord(data) || data.format !== FILE_FORMAT || !isRecord(data.values)) {
      return { ...result, error: 'This is not a storm ocean settings file.' };
    }
    const good: Values = {};
    for (const [id, value] of Object.entries(data.values)) {
      const setting = this.byId.get(id);
      if (!setting) { result.unknown++; continue; }
      const next = clean(setting, value);
      if (next === undefined) { result.invalid++; continue; }
      if (setting.kind === 'number' && next !== value) result.clamped++;
      good[id] = next;
      result.read++;
    }
    if (result.read === 0) return { ...result, error: 'No usable settings were found in this file.' };
    this.settle();
    this.asStep(() => this.applyAll(good));
    return { ...result, ok: true };
  }

  // Listening. Each returns a function that stops it.

  on(id: string, fn: ValueListener): () => void {
    this.setting(id);
    let set = this.listeners.get(id);
    if (!set) this.listeners.set(id, (set = new Set()));
    set.add(fn);
    return () => { set.delete(fn); };
  }

  onAny(fn: AnyListener): () => void {
    this.anyListeners.add(fn);
    return () => { this.anyListeners.delete(fn); };
  }

  /** Undo history, versions, defaults or comparing changed. */
  onState(fn: () => void): () => void {
    this.stateListeners.add(fn);
    return () => { this.stateListeners.delete(fn); };
  }

  /** Writes to storage now. Call it when the page is about to close. */
  flush(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
    const current = this.held ?? this.snapshot();
    const changes: Values = {};
    for (const s of this.list) {
      const v = current[s.id];
      if (v !== undefined && v !== this.default(s.id)) changes[s.id] = v;
    }
    const data = { changes, defaults: Object.fromEntries(this.ownDefaults), versions: this.saved };
    try { this.shelf?.setItem(KEY, JSON.stringify(data)); } catch { /* Storage full or blocked: the values still work for this visit. */ }
  }

  // Inside

  private read(id: string, kind: Setting['kind']): SettingValue {
    const v = this.values.get(id);
    if (v === undefined || typeof v !== (kind === 'number' ? 'number' : 'boolean')) throw new Error(`Setting "${id}" is not a ${kind}`);
    return v;
  }

  private snapshot(): Values { return Object.fromEntries(this.values); }

  /** A value for every setting. Ones the version does not have come from the defaults. */
  private valuesOf(name: string): Values {
    if (name === NOW) return this.held ?? this.snapshot();
    const defaults = Object.fromEntries(this.list.map((s) => [s.id, this.default(s.id)]));
    return name === DEFAULTS ? defaults : { ...defaults, ...this.saved.find((v) => v.name === name)?.values };
  }

  /** Puts the difference between older values and the present ones into the open step. */
  private recordSince(older: Values): void {
    for (const s of this.list) {
      const before = older[s.id] ?? s.def;
      const after = this.get(s.id);
      if (before !== after) this.openStep?.set(s.id, { id: s.id, before, after });
    }
  }

  private applyAll(values: Values): void {
    for (const [id, value] of Object.entries(values)) if (this.byId.has(id)) this.change(id, value);
  }

  /** Runs changes as one step, or as part of the step that is already open. */
  private asStep(run: () => void): void {
    const own = this.openStep === null;
    if (own) this.beginStep();
    run();
    if (own) this.endStep();
  }

  private change(id: string, after: SettingValue): void {
    const before = this.get(id);
    if (before === after) return;
    const step = this.openStep;
    if (step) {
      const earlier = step.get(id);
      if (earlier) earlier.after = after;
      else step.set(id, { id, before, after });
    }
    this.write(id, after);
  }

  private write(id: string, value: SettingValue, save = true): void {
    if (this.values.get(id) === value) return;
    this.values.set(id, value);
    if (save) this.saveSoon();
    this.listeners.get(id)?.forEach((fn) => fn(value));
    this.anyListeners.forEach((fn) => fn(id, value));
  }

  /** Editing while comparing means: carry on from what is on screen. */
  private keepCompared(): void { if (this.held) this.endCompare(true); }

  private settle(): void {
    this.endStep();
    this.endCompare(false);
  }

  private stateChanged(): void {
    this.saveSoon();
    this.stateListeners.forEach((fn) => fn());
  }

  private saveSoon(): void { this.timer ??= setTimeout(() => this.flush(), SAVE_DELAY_MS); }

  private load(): void {
    let data: unknown;
    try { data = JSON.parse(this.shelf?.getItem(KEY) ?? 'null'); } catch { return; }
    if (!isRecord(data)) return;
    this.ownDefaults = new Map(Object.entries(this.cleanAll(data.defaults)));
    for (const [id, value] of this.ownDefaults) this.values.set(id, value);
    for (const [id, value] of Object.entries(this.cleanAll(data.changes))) this.values.set(id, value);
    if (Array.isArray(data.versions)) this.saved = data.versions.flatMap((v) => this.cleanVersion(v));
  }

  private cleanAll(raw: unknown): Values {
    const out: Values = {};
    if (!isRecord(raw)) return out;
    for (const [id, value] of Object.entries(raw)) {
      const setting = this.byId.get(id);
      const next = setting && clean(setting, value);
      if (next !== undefined) out[id] = next;
    }
    return out;
  }

  private cleanVersion(raw: unknown): Version[] {
    if (!isRecord(raw) || typeof raw.name !== 'string' || typeof raw.saved !== 'string') return [];
    return [{ name: raw.name, saved: raw.saved, values: this.cleanAll(raw.values) }];
  }
}

/** The finished version has no panel, so it never uses values kept from one. */
function browserShelf(): Shelf | null {
  if (!TOOLS) return null;
  try { return globalThis.localStorage ?? null; } catch { return null; }
}

export const settings = new SettingsStore(SETTINGS, browserShelf());
