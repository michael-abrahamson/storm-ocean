import night from '../../design/looks/final/look1-1.jpg';
import { SETTINGS } from '../settings/settings';
import { SettingsStore, type Shelf } from '../settings/store';
import './mockup.css';
import { createPanel } from './panel';
import { createPerf } from './perf';
import type { PerfData } from './perf-types';
import { button, el } from './shared';

/** A clickable picture of both views. The performance numbers are examples, not measurements. */

/** Its own shelf, so playing with the mock-up never changes the settings of the real scene. */
const mockShelf: Shelf = {
  getItem: (key) => localStorage.getItem(`mockup.${key}`),
  setItem: (key, value) => localStorage.setItem(`mockup.${key}`, value),
};

const settings = new SettingsStore(SETTINGS, mockShelf);
const picture = el('div', 'mock-picture');
const note = el('div', 'mock-note');
document.body.append(picture, note);

const perf = createPerf(document.body);
createPanel(document.body, settings);
perf.setCard('example numbers, nothing is measured');

const backgrounds = button('Plain grey', () => {
  const grey = picture.classList.toggle('mock-grey');
  backgrounds.textContent = grey ? 'Night picture' : 'Plain grey';
});
note.append(el('p', '', 'Mock-up. All performance numbers are examples. Only Brightness changes this picture.'), backgrounds);

picture.style.setProperty('--night', `url("${night}")`);
const brighten = (): void => { picture.style.filter = `brightness(${settings.num('image.exposure')})`; };
settings.on('image.exposure', brighten);
brighten();

/** Believable numbers that move a little and follow a few of the settings. Returns the frame time. */
function fillExample(d: PerfData, seconds: number): number {
  const wobble = Math.sin(seconds * 1.7) * 0.5 + Math.sin(seconds * 4.3) * 0.3;
  const scale = settings.num('quality.renderScale');
  const dots = scale ** 2;
  const spray = settings.num('quality.sprayMax');
  d.cpuMs = 3.4 + wobble * 0.3;
  d.physicsMs = 0.7 + wobble * 0.1;
  d.gpuOcean = 4.1 * dots + wobble * 0.2;
  d.gpuClouds = 1.1 * dots;
  d.gpuBeams = 1.9 * dots;
  d.gpuParticles = (1.4 * spray) / 20_000;
  d.gpuShadows = 1.6;
  d.gpuEffects = 2.2 * dots;
  d.gpuMs = d.gpuOcean + d.gpuClouds + d.gpuBeams + d.gpuParticles + d.gpuShadows + d.gpuEffects + 1.3;
  d.drawCalls = 214;
  d.triangles = 1_840_000;
  d.particlesMax = spray;
  d.particles = Math.round(spray * (0.6 + wobble * 0.1));
  d.pooledMax = 512;
  d.pooled = 188;
  d.lodTower = 2;
  d.lodCliff0 = 2;
  d.lodCliff1 = 5;
  d.lodCliff2 = 9;
  d.geometries = 96;
  d.textures = 71;
  d.gpuBytes = 1.36e9;
  d.width = Math.round(1920 * scale);
  d.height = Math.round(1080 * scale);
  d.sounds = 17;
  return Math.max(16.6, d.gpuMs + 1.5) + Math.abs(wobble) * 0.2;
}

let exampleNow = 1;
let frames = 0;
let nextFrame = 0;
function tick(now: number): void {
  requestAnimationFrame(tick);
  if (now < nextFrame) return;
  const ms = fillExample(perf.data, now / 1000);
  nextFrame = now + ms - 4;
  frames++;
  exampleNow += frames % 140 === 0 ? ms * 1.6 : ms;
  perf.frame(exampleNow);
}
requestAnimationFrame(tick);
