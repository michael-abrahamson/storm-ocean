/** One value the user can change. All values that affect look, sound or physics are listed this way. */
export type SettingValue = number | boolean | string;

interface Base {
  /** For example "sea.waveHeight". The part before the dot is the group. */
  id: string;
  name: string;
  /** One line, plain words. */
  help: string;
  /** True when the present build reacts to it. False means planned for a later phase. */
  inUse: boolean;
  /** True when a change needs a short rebuild. */
  rebuild?: boolean;
}

export interface NumberSetting extends Base {
  kind: 'number';
  def: number;
  min: number;
  max: number;
  step: number;
  unit: string;
  /** Values outside this range are allowed but break realism. */
  safe?: readonly [number, number];
}

export interface SwitchSetting extends Base { kind: 'switch'; def: boolean }
export interface ChoiceSetting extends Base { kind: 'choice'; def: string; options: readonly { value: string; label: string }[] }
export interface ColourSetting extends Base { kind: 'colour'; def: string }

export type Setting = NumberSetting | SwitchSetting | ChoiceSetting | ColourSetting;
