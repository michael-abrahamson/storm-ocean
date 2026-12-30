import type { SettingsStore } from '../settings/store';
import type { ChoiceSetting, ColourSetting, NumberSetting, Setting, SettingValue, SwitchSetting } from '../settings/types';
import { button, el } from './shared';

export interface PanelRow {
  setting: Setting;
  box: HTMLElement;
  /** Shows the present value. */
  sync(): void;
}

type Say = (message: string) => void;
interface Control { nodes: HTMLElement[]; slider?: HTMLElement; sync(): void }

const decimals = (step: number): number => (String(step).split('.')[1] ?? '').length;

/** The value as the user reads it. */
function plain(setting: Setting, value: SettingValue): string {
  if (setting.kind === 'switch') return value ? 'on' : 'off';
  if (setting.kind === 'choice') return setting.options.find((o) => o.value === value)?.label ?? String(value);
  return setting.kind === 'number' && setting.unit ? `${value} ${setting.unit}` : String(value);
}

export function createRow(settings: SettingsStore, setting: Setting, say: Say): PanelRow {
  const { id } = setting;
  const box = el('div', 'so-row');
  const name = el('label', 'so-name', setting.name);
  name.htmlFor = `so-${id}`;
  const control = makeControl(settings, setting, say);
  const reset = button('Reset', () => settings.reset(id), 'so-reset');
  reset.setAttribute('aria-label', `Reset ${setting.name}`);
  const outside = el('span', 'so-tag so-tag-warn', '▲ outside realistic range');
  const help = el('p', 'so-help');
  help.id = `so-${id}-help`;
  if (!setting.inUse) help.append(el('span', 'so-tag', 'later'));
  if (setting.rebuild) help.append(el('span', 'so-tag', 'short rebuild'));
  help.append(outside, setting.help);

  const line = el('div', 'so-line');
  line.append(name, ...control.nodes, reset);
  box.append(line);
  if (control.slider) box.append(control.slider);
  box.append(help);

  const sync = (): void => {
    control.sync();
    const changed = settings.isChanged(id);
    box.classList.toggle('so-changed', changed);
    reset.classList.toggle('so-invisible', !changed);
    reset.title = `Back to ${plain(setting, settings.default(id))}`;
    outside.hidden = settings.isRealistic(id);
  };
  sync();
  return { setting, box, sync };
}

function makeControl(settings: SettingsStore, setting: Setting, say: Say): Control {
  switch (setting.kind) {
    case 'number': return numberControl(settings, setting, say);
    case 'switch': return switchControl(settings, setting);
    case 'choice': return choiceControl(settings, setting);
    case 'colour': return colourControl(settings, setting);
  }
}

function numberControl(settings: SettingsStore, s: NumberSetting, say: Say): Control {
  const slider = input(s, 'range', 'so-slider');
  slider.id = `so-${s.id}-slider`;
  slider.setAttribute('aria-label', s.unit ? `${s.name}, ${s.unit}` : s.name);
  const box = input(s, 'number', 'so-number');
  for (const field of [slider, box]) {
    field.min = String(s.min);
    field.max = String(s.max);
    field.step = String(s.step);
  }
  const places = decimals(s.step) + 2;
  const sync = (): void => {
    const value = settings.num(s.id);
    slider.value = String(value);
    box.value = String(Number(value.toFixed(places)));
  };

  // A drag is one undo step. A value that needs a rebuild waits until the drag ends.
  slider.addEventListener('input', () => {
    if (s.rebuild) { box.value = slider.value; return; }
    settings.beginStep();
    settings.set(s.id, slider.valueAsNumber);
  });
  slider.addEventListener('change', () => {
    settings.set(s.id, slider.valueAsNumber);
    settings.endStep();
  });
  box.addEventListener('change', () => {
    const wanted = box.valueAsNumber;
    if (!settings.set(s.id, wanted)) say(`${s.name} needs a number.`);
    else if (settings.num(s.id) !== wanted) say(`${s.name} goes from ${s.min} to ${s.max}. Set to ${settings.num(s.id)}.`);
    sync();
  });
  return { nodes: [box, el('span', 'so-unit', s.unit)], slider, sync };
}

function switchControl(settings: SettingsStore, s: SwitchSetting): Control {
  const box = input(s, 'checkbox', 'so-switch');
  box.setAttribute('role', 'switch');
  const word = el('span', 'so-unit');
  box.addEventListener('change', () => { settings.set(s.id, box.checked); });
  return { nodes: [box, word], sync() { box.checked = settings.bool(s.id); word.textContent = box.checked ? 'on' : 'off'; } };
}

function choiceControl(settings: SettingsStore, s: ChoiceSetting): Control {
  const list = el('select', 'so-text so-choice');
  list.id = `so-${s.id}`;
  list.setAttribute('aria-describedby', `so-${s.id}-help`);
  list.append(...s.options.map((o) => new Option(o.label, o.value)));
  list.addEventListener('change', () => { settings.set(s.id, list.value); });
  return { nodes: [list], sync() { list.value = settings.str(s.id); } };
}

function colourControl(settings: SettingsStore, s: ColourSetting): Control {
  const box = input(s, 'color', 'so-colour');
  const code = el('span', 'so-unit');
  box.addEventListener('input', () => { settings.beginStep(); settings.set(s.id, box.value); });
  box.addEventListener('change', () => { settings.set(s.id, box.value); settings.endStep(); });
  return { nodes: [box, code], sync() { box.value = code.textContent = settings.str(s.id); } };
}

function input(s: Setting, type: string, className: string): HTMLInputElement {
  const node = el('input', className);
  node.type = type;
  node.id = `so-${s.id}`;
  node.setAttribute('aria-describedby', `so-${s.id}-help`);
  return node;
}
