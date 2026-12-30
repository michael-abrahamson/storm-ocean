/** Loads the boat and the sea without a page or graphics card, for tests. */
import path from 'node:path';
import { createServer } from 'vite';

export async function openDock() {
  const server = await createServer({ root: path.resolve(import.meta.dirname, '..'), configFile: false, logLevel: 'error', server: { middlewareMode: true, watch: null, hmr: false, ws: false }, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] } });
  const load = (file) => server.ssrLoadModule(file);
  const [{ BoatBody }, { BoatSea }, { createSpectrum }, { Weather }, { EventBus }, { settings }, { SETTINGS }, terrain, math, opening] = await Promise.all([
    '/src/boat/body.ts', '/src/ocean/boat-sea.ts', '/src/ocean/spectrum.ts', '/src/core/weather.ts', '/src/core/events.ts', '/src/settings/store.ts', '/src/settings/settings.ts', '/src/scene/terrain.ts', '/src/core/math.ts', '/src/camera/opening.ts'].map(load));
  const num = (id) => settings.num(id);

  /** The same sea as the page. `calm` makes it flat. */
  function launch({ calm = false, start = 788, minute = 0 } = {}) {
    const sea = new BoatSea();
    const speed = num('sea.waveSpeed');
    sea.setSpectrum(createSpectrum({
      period: num('sea.wavePeriod'), direction: num('sea.waveDirection'), spread: num('sea.spread'), peakFactor: num('sea.peakFactor'),
      swellPeriod: num('sea.swellPeriod'), swellDirection: num('sea.swellDirection'), speed, seed: num('sea.seed'),
      openingStorm: num('sea.waveHeight') * (9.5 / 12), openingSwell: num('sea.swellHeight'),
    }), speed);
    // Flat water needs no waves worked out, so calm tests run fast.
    if (calm) sea.samplePatch = ({ height, speed, pull, shift }) => { for (const list of [height, speed, pull, shift]) list.fill(0); };
    const weather = new Weather();
    const events = new EventBus();
    const body = new BoatBody(sea, weather, events);
    const ship = { sea, weather, events, body, time: start, calm };
    weather.minute = minute;
    ship.step = (steer) => {
      if (ship.count++ % 2 === 0) {
        weather.update(ship.time, 1 / 60);
        if (calm) weather.wind = weather.meanWind = 0;
        sea.storm = calm ? 0 : weather.waveHeight;
        sea.swell = calm ? 0 : num('sea.swellHeight');
        sea.chop = num('sea.choppiness');
      }
      ship.time += 1 / 120;
      steer?.(1 / 120);
      body.update(ship.time, 1 / 120);
    };
    ship.count = 0;
    ship.ready = () => { weather.update(ship.time, 0); if (calm) weather.wind = weather.meanWind = 0; sea.storm = calm ? 0 : weather.waveHeight; sea.swell = calm ? 0 : num('sea.swellHeight'); sea.chop = num('sea.choppiness'); };
    ship.ready();
    return ship;
  }
  return { launch, settings, SETTINGS, terrain, math, opening, load, close: () => server.close() };
}
