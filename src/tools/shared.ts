/** Small things the performance view and the tuning panel both need. */

const TEXT_INPUTS = new Set(['text', 'search', 'number']);

/** True when a letter key would be typed into the element. */
export function isTyping(target: EventTarget | null): boolean {
  if (target instanceof HTMLInputElement) return TEXT_INPUTS.has(target.type);
  return target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement;
}

/** Runs on a plain letter key anywhere on the page, but never while typing. */
export function onLetter(letter: string, run: () => void): void {
  window.addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() !== letter || e.repeat || e.ctrlKey || e.altKey || e.metaKey || isTyping(e.target)) return;
    run();
  }, true);
}

/**
 * Keys, clicks and the wheel used inside the box never reach the scene.
 * A key that was pressed before the box had the focus may still be released, or the throttle would stick.
 */
export function keepInputInside(box: HTMLElement): void {
  const down = new Set<string>();
  box.addEventListener('keydown', (e) => { down.add(e.code); e.stopPropagation(); });
  box.addEventListener('keyup', (e) => { if (down.delete(e.code)) e.stopPropagation(); });
  for (const type of ['pointerdown', 'mousedown', 'wheel', 'dblclick'] as const) {
    box.addEventListener(type, (e) => e.stopPropagation(), { passive: true });
  }
}

/** Remembers whether a view is shown. Shown until the user hides it. */
export function shownMemory(name: string): { read(): boolean; write(shown: boolean): void } {
  const key = `storm-ocean.shown.${name}`;
  return {
    read() { try { return localStorage.getItem(key) !== 'no'; } catch { return true; } },
    write(shown) { try { localStorage.setItem(key, shown ? 'yes' : 'no'); } catch { /* Storage blocked: it is shown again next time. */ } },
  };
}

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

export function button(text: string, run: () => void, className = 'so-button'): HTMLButtonElement {
  const node = el('button', className, text);
  node.type = 'button';
  node.addEventListener('click', run);
  return node;
}
