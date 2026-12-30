import './tools.css';
import './panel.css';
import { GROUPS, type SettingGroup } from '../settings/settings';
import type { SettingsStore } from '../settings/store';
import type { Setting } from '../settings/types';
import { createRow, type PanelRow } from './panel-row';
import { createVersions } from './panel-versions';
import { button, el, isTyping, keepInputInside, onLetter, shownMemory } from './shared';

export interface Panel {
  readonly visible: boolean;
}

type Filter = 'all' | 'changed' | 'working';

interface GroupView {
  info: SettingGroup;
  settings: readonly Setting[];
  box: HTMLElement;
  toggle: HTMLButtonElement;
  note: HTMLElement;
  body: HTMLElement;
  rows: PanelRow[];
  open: boolean;
}

/** Makes the tuning panel. It is built from the settings list, so a new setting appears by itself. */
export function createPanel(parent: HTMLElement, settings: SettingsStore): Panel {
  return new TuningPanel(parent, settings);
}

class TuningPanel implements Panel {
  private readonly box = el('aside', 'so-box so-panel');
  private readonly opener = button('Tuning (T)', () => this.show(true), 'so-opener so-opener-right');
  private readonly search = el('input', 'so-text');
  private readonly status = el('p', 'so-status');
  private readonly nothing = el('p', 'so-nothing');
  private readonly undo: HTMLButtonElement;
  private readonly redo: HTMLButtonElement;
  private readonly changedLabel = el('span');
  private readonly groups: GroupView[];
  private readonly rows = new Map<string, PanelRow>();
  private readonly memory = shownMemory('tuning');
  private filter: Filter = 'all';
  private shown = true;
  private refreshing = false;

  constructor(parent: HTMLElement, private readonly settings: SettingsStore) {
    this.undo = button('Undo', () => settings.undo());
    this.redo = button('Redo', () => settings.redo());
    this.box.setAttribute('aria-label', 'Tuning');
    this.groups = GROUPS.map((info) => this.makeGroup(info));
    this.build();
    this.listen();
    parent.append(this.box, this.opener);
    this.show(this.memory.read());
  }

  get visible(): boolean { return this.shown; }

  // Building

  private build(): void {
    const head = el('header', 'so-head');
    head.append(el('h2', '', 'Tuning'), this.undo, this.redo, button('Hide (T)', () => this.show(false)));

    this.search.type = 'search';
    this.search.placeholder = 'Search all values';
    this.search.setAttribute('aria-label', 'Search all values');
    this.search.addEventListener('input', () => this.refresh());

    const versions = createVersions(this.settings, (message) => this.say(message));
    this.status.setAttribute('role', 'status');

    const fixed = el('div', 'so-fixed');
    fixed.append(head, this.search, this.filterButtons(), this.status);
    const scroll = el('div', 'so-scroll');
    scroll.append(versions, ...this.groups.map((g) => g.box), this.nothing, el('p', 'so-hint', 'While you use this panel the boat does not steer. Press Esc or click the picture to steer again.'));
    this.box.append(fixed, scroll);
  }

  private filterButtons(): HTMLElement {
    const set = el('div', 'so-filter');
    set.setAttribute('role', 'radiogroup');
    set.setAttribute('aria-label', 'Which values to show');
    const options: [Filter, HTMLElement | string][] = [['all', 'All'], ['changed', this.changedLabel], ['working', 'Working now']];
    for (const [value, text] of options) {
      const label = el('label');
      const input = el('input');
      input.type = 'radio';
      input.name = 'so-filter';
      input.checked = value === this.filter;
      input.addEventListener('change', () => { this.filter = value; this.refresh(); });
      label.append(input, text);
      set.append(label);
    }
    return set;
  }

  private makeGroup(info: SettingGroup): GroupView {
    const box = el('section', 'so-group');
    const heading = el('h3');
    const note = el('span', 'so-note');
    const body = el('div');
    body.id = `so-group-${info.id}`;
    const settings = this.settings.list.filter((s) => s.id.startsWith(`${info.id}.`));
    const toggle = button(info.name, () => { group.open = !group.open; this.refresh(); }, 'so-group-button');
    const group: GroupView = { info, settings, box, toggle, note, body, rows: [], open: false };
    toggle.setAttribute('aria-controls', body.id);
    toggle.append(note);
    heading.append(toggle);
    box.append(heading, body);
    return group;
  }

  /** Rows are made the first time a group is needed. */
  private fill(group: GroupView): void {
    if (group.rows.length > 0) return;
    group.rows = group.settings.map((s) => createRow(this.settings, s, (message) => this.say(message)));
    for (const row of group.rows) this.rows.set(row.setting.id, row);
    group.body.append(...group.rows.map((r) => r.box));
  }

  // Events

  private listen(): void {
    keepInputInside(this.box);
    onLetter('t', () => this.show(!this.shown));
    window.addEventListener('keydown', (e) => this.undoKeys(e), true);
    this.box.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && document.activeElement instanceof HTMLElement) document.activeElement.blur();
    });
    this.settings.onAny((id) => { this.rows.get(id)?.sync(); this.refreshSoon(); });
    this.settings.onState(() => { for (const row of this.rows.values()) row.sync(); this.refreshSoon(); });
    window.addEventListener('pagehide', () => this.settings.flush());
  }

  private undoKeys(e: KeyboardEvent): void {
    if (!(e.ctrlKey || e.metaKey) || e.altKey || isTyping(e.target)) return;
    const key = e.key.toLowerCase();
    if (key !== 'z' && key !== 'y') return;
    e.preventDefault();
    if (key === 'y' || e.shiftKey) this.settings.redo();
    else this.settings.undo();
  }

  private show(shown: boolean): void {
    this.shown = shown;
    this.box.hidden = !shown;
    this.opener.hidden = shown;
    this.memory.write(shown);
    if (shown) this.refresh();
  }

  private say(message: string): void { this.status.textContent = message; }

  // Showing

  /** Many values can change at once, so the panel catches up once per frame. */
  private refreshSoon(): void {
    if (this.refreshing || !this.shown) return;
    this.refreshing = true;
    requestAnimationFrame(() => { this.refreshing = false; this.refresh(); });
  }

  private refresh(): void {
    const changed = new Set(this.settings.changed());
    this.changedLabel.textContent = `Changed (${changed.size})`;
    this.undo.disabled = !this.settings.canUndo;
    this.redo.disabled = !this.settings.canRedo;
    const words = this.search.value.toLowerCase().split(/\s+/).filter(Boolean);
    const focused = document.activeElement;
    let found = 0;
    for (const group of this.groups) found += this.refreshGroup(group, words, changed);
    this.nothing.hidden = found > 0;
    this.nothing.textContent = words.length === 0 && this.filter === 'changed' ? 'You have not changed anything yet.' : 'No value matches. Try another word, or choose All.';
    // Resetting the last changed value hides its row. Keep the keyboard in the panel.
    if (focused instanceof HTMLElement && this.box.contains(focused) && !focused.checkVisibility()) this.search.focus();
  }

  /** Returns how many values of the group pass the search and the filter. */
  private refreshGroup(group: GroupView, words: readonly string[], changed: ReadonlySet<string>): number {
    const narrowed = words.length > 0 || this.filter !== 'all';
    const name = group.info.name.toLowerCase();
    const matches = new Set(group.settings.filter((s) => this.wanted(s, name, words, changed)));
    const open = narrowed ? matches.size > 0 : group.open;
    if (open) this.fill(group);
    for (const row of group.rows) row.box.hidden = !matches.has(row.setting);
    group.box.hidden = matches.size === 0;
    group.body.hidden = !open;
    group.toggle.setAttribute('aria-expanded', String(open));
    group.toggle.disabled = narrowed;
    const mine = group.settings.filter((s) => changed.has(s.id)).length;
    group.note.textContent = mine > 0 ? `${mine} of ${group.settings.length} changed` : String(matches.size);
    return matches.size;
  }

  private wanted(s: Setting, groupName: string, words: readonly string[], changed: ReadonlySet<string>): boolean {
    if (this.filter === 'changed' && !changed.has(s.id)) return false;
    if (this.filter === 'working' && !s.inUse) return false;
    if (words.length === 0) return true;
    const text = `${groupName} ${s.name} ${s.help} ${s.id}`.toLowerCase();
    return words.every((w) => text.includes(w));
  }
}
