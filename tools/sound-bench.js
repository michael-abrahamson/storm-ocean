/** Sails the real physics without a picture and records what the game's own sound engine makes of it. Used by sound-test.mjs. */
import { Quaternion, Vector3 } from 'three/webgpu';
import { holdCourse } from '/src/boat/autopilot.ts';
import { BoatBody } from '/src/boat/body.ts';
import { CameraRig } from '/src/camera/rig.ts';
import { EventBus } from '/src/core/events.ts';
import { RAD } from '/src/core/math.ts';
import { Weather } from '/src/core/weather.ts';
import { OPENING_START } from '/src/camera/opening.ts';
import { BoatSea } from '/src/ocean/boat-sea.ts';
import { ShoreWaves } from '/src/ocean/shore.ts';
import { createSpectrum } from '/src/ocean/spectrum.ts';
import { HullSpray } from '/src/scene/hull-spray.ts';
import { Surf } from '/src/scene/surf.ts';
import { map } from '/src/scene/terrain.ts';
import { settings } from '/src/settings/store.ts';
import { SOUND_FILES } from '/src/sound/clips.ts';
import liveCode from '/src/sound/live.worklet.ts?worker&url';
import { BEDS, LIVE } from '/src/sound/recipe.ts';
import { Sound } from '/src/sound/sound.ts';
import { level } from '/design/sound/src/dsp.js';
import * as M from '/design/sound/src/measure.js';

const num = (id) => settings.num(id);
const files = new Map(await Promise.all(SOUND_FILES.map(async ({ id, url }) => [id, await (await fetch(url)).arrayBuffer()])));

/** `view` as in the game. `views` changes it on the way: [[second, view]]. `at` puts the boat somewhere else: [x, north, bearing]. */
async function sail({ seconds = 120, minute = 0, view = 0, views = [], at = null, values = {}, only = null, lightning = -1, sea: seaTime = view === 'opening' ? OPENING_START.sea : 788 } = {}) {
  for (const [id, value] of Object.entries(values)) settings.set(id, value);
  const sea = new BoatSea();
  const shore = new ShoreWaves();
  shore.build(num('sea.waveDirection'), num('sea.wavePeriod'));
  sea.shore = shore;
  sea.setSpectrum(createSpectrum({
    period: num('sea.wavePeriod'), direction: num('sea.waveDirection'), spread: num('sea.spread'), peakFactor: num('sea.peakFactor'), swellPeriod: num('sea.swellPeriod'), swellDirection: num('sea.swellDirection'),
    speed: num('sea.waveSpeed'), seed: num('sea.seed'), openingStorm: num('sea.waveHeight') * (9.5 / 12), openingSwell: num('sea.swellHeight'),
  }), num('sea.waveSpeed'));
  const weather = new Weather();
  const events = new EventBus();
  const body = new BoatBody(sea, weather, events);
  const stub = { burst() {} };
  const surf = new Surf(sea, stub, events);
  const spray = new HullSpray();
  const rig = new CameraRig(sea, weather);
  const sound = new Sound(events, sea);
  // Unpacking empties the list, so every trip gets its own copy.
  await sound.prepare((id) => files.get(id)?.slice(0));
  const context = new OfflineAudioContext(2, seconds * 48000, 48000);
  await sound.start(context);
  if (only) {
    const { mixer } = sound;
    if (!only.includes('cliff')) mixer.echo.disconnect();
    const made = mixer.input.bind(mixer);
    const mute = (key, node) => { if (!only.includes(key)) node.disconnect(); return node; };
    for (const [key, node] of mixer.inputs) mute(key.split(' ')[0], node);
    mixer.input = (group, way) => { const known = mixer.inputs.has(`${group} ${way}`); const node = made(group, way); return known ? node : mute(group, node); };
  }
  sound.log = [];
  const track = [];
  const seen = [];
  events.on('slam', (e) => seen.push({ t: context.currentTime, what: 'slam', size: e.force }));
  events.on('surf', (e) => seen.push({ t: context.currentTime, what: 'surf', size: e.strength, far: Math.hypot(e.x - rig.camera.position.x, e.z - rig.camera.position.z) }));
  events.on('hit', (e) => seen.push({ t: context.currentTime, what: 'hit', size: e.speed }));

  let time = seaTime;
  weather.x = at ? at[0] : view === 'opening' ? OPENING_START.x : map.common.boat.start[0];
  weather.z = at ? -at[1] : view === 'opening' ? OPENING_START.z : -map.common.boat.start[1];
  weather.minute = minute;
  settings.set('storm.minute', minute);
  weather.reset();
  weather.update(time, 0);
  const heights = () => { sea.storm = weather.waveHeight; sea.swell = num('sea.swellHeight'); sea.chop = num('sea.choppiness'); sea.shortest = num('boat.shortWaves'); };
  heights();
  body.helm.throttle = 0.9;
  body.place(weather.x, weather.z, (at ? at[2] : 268) * RAD, time, 4);
  rig.show(view);
  const course = at ? at[2] * RAD : null;
  const boat = new Vector3();
  const turn = new Quaternion();
  const ahead = new Vector3();
  const hearing = { time, delta: 0, silent: false, place: 0, eye: rig.camera.position, ahead: new Vector3(), up: new Vector3(), right: new Vector3(), boat, turn, weather, body, thrown: 0, gulls: 2 };
  let { strikes } = weather;
  // The same pull as in the opening of the scene.
  const pull = Math.min(1, 1.65 / num('boat.enginePower'));
  const STEPS = 4;
  const delta = STEPS / 120;
  const frame = () => {
    weather.x = body.position.x;
    weather.z = body.position.z;
    weather.update(time, delta);
    heights();
    for (let i = 0; i < STEPS; i++) {
      holdCourse(body, course ?? (rig.view === 'opening' ? rig.frame.course : 268 * RAD), rig.view === 'opening' ? pull : 0.9, 1 / 120);
      time += 1 / 120;
      body.update(time, 1 / 120);
    }
    sea.prepare?.(time);
    boat.copy(body.position);
    turn.copy(body.turn);
    ahead.set(1, 0, 0).applyQuaternion(turn);
    const t = context.currentTime;
    for (const [from, next] of views) if (t >= from && t < from + delta) rig.show(next);
    rig.update(time, delta, boat, ahead, turn);
    rig.camera.updateMatrixWorld(true);
    surf.update(time, delta, rig.camera.position, weather);
    spray.update(body, time, delta, stub);
    if (weather.strikes !== strikes) {
      strikes = weather.strikes;
      const { x, z, distance } = weather.strike;
      seen.push({ t, what: 'strike', size: distance, far: Math.hypot(x - rig.camera.position.x, weather.strike.y - rig.camera.position.y, z - rig.camera.position.z) });
      events.emit('lightning', weather.strike);
    }
    if (lightning >= 0 && t >= lightning && t < lightning + delta) events.emit('lightning', { x: weather.x - 7600, y: 1700, z: weather.z + 4800, distance: 9000 });
    const { matrixWorld } = rig.camera;
    hearing.time = time;
    hearing.delta = delta;
    hearing.place = rig.ears;
    hearing.right.setFromMatrixColumn(matrixWorld, 0);
    hearing.up.setFromMatrixColumn(matrixWorld, 1);
    hearing.ahead.setFromMatrixColumn(matrixWorld, 2).negate();
    hearing.thrown = spray.thrown;
    sound.update(hearing);
    track.push([t, weather.wind, weather.rain, sound.trough, sound.toRock, sound.playing, body.engine.covered, body.deck.volume]);
  };
  const began = performance.now();
  frame();
  let working = performance.now() - began;
  for (let t = delta; t < seconds - 0.01; t += delta) void context.suspend(t).then(() => { const a = performance.now(); frame(); working += performance.now() - a; void context.resume(); });
  const made = await context.startRendering();
  const took = performance.now() - began;
  const sides = [0, 1].map((c) => made.getChannelData(c));
  return { sides, log: sound.log, seen, track, dropped: sound.dropped, audioShare: (took - working) / 1000 / seconds, loudness: M.loudness(sides), truePeak: M.truePeak(sides) };
}

/** Each live output alone at the wind, rain and engine speed of the approved clips: how loud its loud part is. */
async function levels() {
  const context = new OfflineAudioContext(LIVE.length, 20 * 48000, 48000);
  await context.audioWorklet.addModule(liveCode);
  const node = new AudioWorkletNode(context, 'storm-live', { numberOfInputs: 0, numberOfOutputs: LIVE.length, outputChannelCount: LIVE.map(() => 1) });
  const join = new ChannelMergerNode(context, { numberOfInputs: LIVE.length });
  LIVE.forEach((_, i) => node.connect(join, i, i));
  join.connect(context.destination);
  node.port.postMessage({ state: { wind: 26, growth: 2.6, thickness: 16, rpm: 1300, load: 1, covered: 1, rain: 0.6, lamp: 1, cabin: 1 } });
  void context.suspend(2).then(() => { node.port.postMessage({ groan: 1, seconds: 1.7 }); setTimeout(() => context.resume(), 80); });
  void context.suspend(14).then(() => { node.port.postMessage({ state: { wind: 26, growth: 2.6, thickness: 16, rpm: 1700, load: 0.35, covered: 0.3, rain: 0.6, lamp: 1, cabin: 1 } }); setTimeout(() => context.resume(), 80); });
  const began = performance.now();
  const made = await context.startRendering();
  const share = (performance.now() - began) / 20000;
  return { share, levels: LIVE.map((recipe, i) => {
    const x = made.getChannelData(i).slice(24000);
    const y = x.slice();
    level(y, 0);
    let k = 0;
    for (let n = 0; n < x.length; n++) if (Math.abs(x[n]) > Math.abs(x[k])) k = n;
    return { i, group: recipe.group, raise: +(y[k] / x[k]).toPrecision(4), bad: x.some((v) => !Number.isFinite(v)) };
  }) };
}

async function send(name, { sides }) {
  const n = sides[0].length;
  const both = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { both[i * 2] = sides[0][i]; both[i * 2 + 1] = sides[1][i]; }
  const { port } = window;
  await fetch(`http://127.0.0.1:${port}/${name}`, { method: 'POST', body: both });
}

/** Loudness of every tenth of a second, dB. */
function windows([a, b]) {
  const out = [];
  for (let i = 0; i + 4800 <= a.length; i += 4800) {
    let sum = 1e-10;
    for (let n = i; n < i + 4800; n++) sum += a[n] ** 2 + b[n] ** 2;
    out.push(+(10 * Math.log10(sum / 9600)).toFixed(2));
  }
  return out;
}

Object.assign(window, { bench: { sail, levels, send, windows, M, BEDS }, ready: true });
