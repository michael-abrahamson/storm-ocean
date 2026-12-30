import { WebGPURenderer } from 'three/webgpu';
import { hideStillPointer, watchMouse } from './camera/mouse';
import type { View } from './camera/rig';
import type { Loader } from './loading/loader';
import { PICTURE_FILES, readPictures } from './scene/boat-pictures';
import { LAND_FILES, readCoast } from './scene/coast';
import { MODEL_FILES, parseModels } from './scene/models';
import { settings } from './settings/store';
import { SOUND_FILES } from './sound/clips';
import { TOOLS } from './core/release';
import type { Perf } from './tools/perf-types';
import { World } from './world';

/** The scene draws about this many dots and stretches them over the window. */
const DRAWN_DOTS = 1920 * 1080;
/** Frames that are looked at together, and the milliseconds for the middle one above which a computer is too slow for the full picture. */
const LOOKED_AT = 90;
const TOO_SLOW = 20;
const SMALLER = 0.8;
const SMALLEST = 0.4;
/** Share of the wanted drawing size that this computer can keep up with. Only the finished version lowers it. */
let share = 1;

export async function start(loader: Loader): Promise<void> {
  try { await open(loader); } catch (error) {
    console.error(error);
    say(`The storm could not start. ${error instanceof Error ? error.message : ''}`);
  }
}

async function open(loader: Loader): Promise<void> {
  if (!navigator.gpu) {
    say('This storm needs WebGPU. Please open it in a current version of Chrome, Edge or Safari.');
    return;
  }
  for (const file of [...MODEL_FILES, ...PICTURE_FILES, ...LAND_FILES]) loader.add({ ...file, kind: 'buffer', needed: 'first' });
  for (const file of SOUND_FILES) loader.add({ ...file, kind: 'buffer' });
  const files = await loader.run();
  const [models, pictures, coast] = await Promise.all([parseModels(files, (done, total) => loader.stage('Preparing models', done, total)), readPictures(files), readCoast(files)]);

  const renderer = new WebGPURenderer({ antialias: false, powerPreference: 'high-performance' });
  await renderer.init();
  document.body.prepend(renderer.domElement);
  const world = new World(renderer, models, pictures, coast);
  fit(renderer, world);
  await world.prepare((done, total) => loader.stage('Building shaders', done, total));
  void world.sound.prepare((id) => loader.file(id));

  const perf = TOOLS ? await createTools(renderer) : null;
  addEventListener('resize', () => fit(renderer, world));
  settings.on('quality.renderScale', () => fit(renderer, world));
  settings.on('storm.minute', () => { world.weather.minute = settings.num('storm.minute'); });
  addEventListener('keydown', (event) => key(event, world));
  hideStillPointer();
  watchMouse(renderer.domElement, world.rig);
  if (TOOLS || import.meta.env.MODE === 'check') Object.assign(window, { storm: { world, settings, perf, renderer, loader } });

  await loader.ready();
  void world.sound.start();
  world.restart();
  // The loading screen shows this same first picture and melts away, so the scene itself must not come up from black.
  world.darkness = 0;
  run(renderer, world, perf);
  await loader.fadeOut();
}

/** The performance view and the tuning panel. The finished version does not even contain their files. */
async function createTools(renderer: WebGPURenderer): Promise<Perf> {
  const [{ createPerf }, { createPanel }] = await Promise.all([import('./tools/perf'), import('./tools/panel')]);
  const perf = createPerf(document.body);
  perf.setCard(cardName(renderer));
  createPanel(document.body, settings);
  return perf;
}

/** Draws fewer dots on a computer that cannot keep up. Answers a function that wants the time of every frame. */
function createPace(apply: () => void): (milliseconds: number) => void {
  const times: number[] = [];
  let before = Infinity;
  let done = false;
  return (milliseconds) => {
    // A hidden tab stops the clock. That says nothing about speed.
    if (done || milliseconds > 400) return;
    if (times.push(milliseconds) < LOOKED_AT) return;
    const middle = times.toSorted((a, b) => a - b)[LOOKED_AT >> 1];
    times.length = 0;
    if (middle > before * 0.94) {
      // The last step did not help, so the dots are not what slows it down.
      share /= SMALLER;
      done = true;
    } else if (middle < TOO_SLOW || share * SMALLER < SMALLEST) {
      before = Infinity;
      return;
    } else {
      before = middle;
      share *= SMALLER;
    }
    apply();
  };
}

function run(renderer: WebGPURenderer, world: World, perf: Perf | null): void {
  const dark = document.getElementById('dark')!;
  let last = performance.now();
  let shade = -1;
  const keepUp = TOOLS ? null : createPace(() => fit(renderer, world));
  const frame = (now: number): void => {
    requestAnimationFrame(frame);
    const begun = performance.now();
    world.frame(Math.max(0, now - last) / 1000);
    keepUp?.(now - last);
    last = now;
    if (world.darkness !== shade) dark.style.opacity = String((shade = world.darkness));
    if (!perf) return;
    world.fill(perf.data, performance.now() - begun);
    perf.frame(now);
  };
  requestAnimationFrame(frame);
}

function fit(renderer: WebGPURenderer, world: World): void {
  const width = innerWidth;
  const height = innerHeight;
  const scale = Math.min(devicePixelRatio, Math.sqrt(DRAWN_DOTS / (width * height)));
  renderer.setPixelRatio(scale * settings.num('quality.renderScale') * share);
  renderer.setSize(width, height, false);
  world.rig.camera.aspect = width / height;
  world.rig.camera.updateProjectionMatrix();
}

function key(event: KeyboardEvent, world: World): void {
  if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
  const digit = /^Digit([0-6])$/.exec(event.code);
  if (digit) world.show(Number(digit[1]) as View);
  else if (event.code === 'KeyC') world.show(world.rig.next);
  else if (event.code === 'KeyO') world.restart();
  else if (TOOLS && event.code === 'KeyF') settings.set('quality.freeze', !settings.bool('quality.freeze'));
}

function cardName(renderer: WebGPURenderer): string {
  const { device } = renderer.backend as unknown as { device?: GPUDevice };
  const info = device?.adapterInfo;
  return [info?.vendor, info?.architecture, info?.description].filter(Boolean).join(' ') || 'unknown';
}

function say(text: string): void {
  document.querySelector('.load')?.remove();
  const line = document.createElement('p');
  line.className = 'plain';
  line.textContent = text;
  document.body.append(line);
}
