import { DEFAULTS, NOW, type ImportResult, type SettingsStore } from '../settings/store';
import { button, el, onLetter } from './shared';

type Say = (message: string) => void;

const BUILT_IN: readonly (readonly [string, string])[] = [[NOW, 'My present values'], [DEFAULTS, 'The defaults']];
const nameOf = (id: string): string => BUILT_IN.find(([value]) => value === id)?.[1] ?? id;

/** Saved versions, comparing, defaults and files. */
export function createVersions(settings: SettingsStore, say: Say): HTMLElement {
  const box = el('section', 'so-group');
  const heading = el('h3');
  const body = el('div', 'so-versions');
  body.id = 'so-versions';
  body.hidden = true;
  const toggle = button('Versions, compare and files', () => {
    body.hidden = !body.hidden;
    toggle.setAttribute('aria-expanded', String(!body.hidden));
  }, 'so-group-button');
  toggle.setAttribute('aria-expanded', 'false');
  toggle.setAttribute('aria-controls', body.id);
  heading.append(toggle);
  const compare = compareParts(settings);
  body.append(...saveParts(settings, say), ...compare.setup, ...defaultParts(settings, say), fileParts(settings, say));
  box.append(heading, compare.banner, body);
  return box;
}

function line(...nodes: HTMLElement[]): HTMLElement {
  const node = el('div', 'so-line');
  node.append(...nodes);
  return node;
}

function saveParts(settings: SettingsStore, say: Say): HTMLElement[] {
  const name = el('input', 'so-text');
  name.type = 'text';
  name.maxLength = 40;
  name.placeholder = 'Name for this version';
  name.setAttribute('aria-label', 'Name for this version');
  const list = el('ul', 'so-list');

  const save = (): void => {
    const title = name.value.trim();
    const replaced = settings.versions().some((v) => v.name === title);
    if (!settings.saveVersion(title)) { say('Type a name first.'); name.focus(); return; }
    say(replaced ? `"${title}" is replaced with the present values.` : `"${title}" is saved.`);
    name.value = '';
  };
  name.addEventListener('keydown', (e) => { if (e.key === 'Enter') save(); });

  onListChange(settings, () => {
    list.replaceChildren(...settings.versions().map((v) => {
      const item = el('li', 'so-line');
      const title = el('span', 'so-name', v.name);
      title.title = `Saved ${new Date(v.saved).toLocaleString('en-GB')}`;
      const use = button('Use', () => { settings.loadVersion(v.name); say(`Now using "${v.name}".`); });
      use.setAttribute('aria-label', `Use ${v.name}`);
      item.append(title, use, deleteButton(settings, v.name, say));
      return item;
    }));
    list.hidden = settings.versions().length === 0;
  });
  return [line(name, button('Save', save)), list];
}

/** Deleting cannot be undone, so it asks for a second press. */
function deleteButton(settings: SettingsStore, name: string, say: Say): HTMLButtonElement {
  let sure = false;
  const label = (text: string): void => { node.textContent = text; node.setAttribute('aria-label', `${text} ${name}`); };
  const node = button('', () => {
    if (!sure) { sure = true; label('Really delete?'); return; }
    settings.deleteVersion(name);
    say(`"${name}" is deleted.`);
  });
  node.addEventListener('blur', () => { sure = false; label('Delete'); });
  label('Delete');
  return node;
}

function compareParts(settings: SettingsStore): { setup: HTMLElement[]; banner: HTMLElement } {
  const first = versionPicker('Compare this version');
  const second = versionPicker('with this version');
  const swap = (): void => settings.toggleCompare(first.value, second.value);
  onLetter('c', swap);

  onListChange(settings, () => {
    for (const [list, start] of [[first, NOW], [second, DEFAULTS]] as const) {
      const kept = list.value || start;
      list.replaceChildren(...BUILT_IN.map(([value, text]) => new Option(text, value)), ...settings.versions().map((v) => new Option(v.name, v.name)));
      list.value = kept;
      if (!list.value) list.value = start;
    }
  });

  const banner = el('div', 'so-comparing');
  const showing = el('p');
  banner.append(showing, line(button('Swap (C)', swap), button('Keep this one', () => settings.endCompare(true)), button('Stop', () => settings.endCompare(false))));
  const refresh = (): void => {
    banner.hidden = settings.comparing === '';
    showing.textContent = `Comparing. On screen: ${nameOf(settings.comparing)}`;
  };
  settings.onState(refresh);
  refresh();
  const setup = [line(first, el('span', '', 'with'), second), line(button('Swap (C)', swap), el('span', 'so-help', 'Press C to swap between the two.'))];
  return { setup, banner };
}

function versionPicker(label: string): HTMLSelectElement {
  const list = el('select', 'so-text');
  list.setAttribute('aria-label', label);
  return list;
}

function defaultParts(settings: SettingsStore, say: Say): HTMLElement[] {
  const original = button('Original defaults', () => { settings.clearDefaults(); say('The original defaults are back. Your present values stay as they are.'); });
  const refresh = (): void => { original.disabled = !settings.hasOwnDefaults; };
  settings.onState(refresh);
  refresh();
  return [line(
    button('Make default', () => { settings.makeDefault(); say('The present values are now your defaults.'); }),
    original,
    button('Reset all', () => { settings.resetAll(); say('Everything is back to your defaults. Undo brings your values back.'); }),
  )];
}

function fileParts(settings: SettingsStore, say: Say): HTMLElement {
  const chooser = el('input');
  chooser.type = 'file';
  chooser.accept = '.json,application/json';
  chooser.hidden = true;
  chooser.addEventListener('change', () => { void readFile(); });
  const readFile = async (): Promise<void> => {
    const file = chooser.files?.[0];
    if (!file) return;
    say(describeImport(settings.importText(await file.text())));
    chooser.value = '';
  };
  return line(button('Save to a file', () => saveFile(settings)), button('Open a file', () => chooser.click()), chooser);
}

function saveFile(settings: SettingsStore): void {
  const link = el('a');
  link.href = URL.createObjectURL(new Blob([settings.exportText()], { type: 'application/json' }));
  link.download = `storm-ocean-settings-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}

function describeImport(r: ImportResult): string {
  if (!r.ok) return r.error;
  const parts = [`${r.read} values read.`];
  if (r.unknown > 0) parts.push(`${r.unknown} not known here, left out.`);
  if (r.invalid > 0) parts.push(`${r.invalid} not usable, left out.`);
  if (r.clamped > 0) parts.push(`${r.clamped} moved to the nearest allowed value.`);
  return parts.join(' ');
}

/** Runs now and whenever a version is added, replaced or removed. */
function onListChange(settings: SettingsStore, run: () => void): void {
  let seen = '';
  const check = (): void => {
    const now = settings.versions().map((v) => `${v.name}\n${v.saved}`).join('\n');
    if (now === seen) return;
    seen = now;
    run();
  };
  settings.onState(check);
  run();
}
