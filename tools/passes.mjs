/**
 * Times every step of a frame on the graphics card, at every camera, and prints a table in milliseconds.
 * Run: node tools/passes.mjs [storm minute] [parts]. With "parts" it also hides one thing at a time to see what it costs.
 */
import { openPage, sleep } from './browser.mjs';

const minute = Number(process.argv[2] ?? 6.8);
const parts = process.argv[3] === 'parts';
const VIEWS = [['chase', 0], ['1', 1], ['2 deck', 2], ['3', 3], ['4', 4], ['5', 5], ['6 wheelhouse', 6]];

/** Runs in the page. Adds a start and end time to every pass the scene makes, and remembers which part of the code asked for it. */
function install() {
  const { world: w, renderer: r } = window.storm;
  const { device } = r.backend;
  const MOST = 120;
  const set = device.createQuerySet({ type: 'timestamp', count: MOST * 2 });
  const answer = device.createBuffer({ size: MOST * 16, usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC });
  let names = null;
  let now = [];
  const wrap = (object, key, name) => {
    const real = object[key];
    object[key] = function (...a) { now.push(typeof name === 'function' ? name(...a) : name); try { return real.apply(this, a); } finally { now.pop(); } };
  };
  for (const kind of ['beginRenderPass', 'beginComputePass']) {
    const real = GPUCommandEncoder.prototype[kind];
    GPUCommandEncoder.prototype[kind] = function (d = {}) {
      if (!names || names.length >= MOST) return real.call(this, d);
      const i = names.push(now.at(-1) ?? 'other') - 1;
      return real.call(this, { ...d, timestampWrites: { querySet: set, beginningOfPassWriteIndex: i * 2, endOfPassWriteIndex: i * 2 + 1 } });
    };
  }
  wrap(w.waves, 'draw', 'waves'); wrap(w.clouds, 'update', 'clouds'); wrap(w.spray, 'update', 'spray sums'); wrap(w.crests, 'update', 'spray sums'); wrap(w.mirror, 'render', 'reflections');
  const { picture } = w;
  wrap(r, 'render', (scene) => (scene === w.scene ? (now.includes('scene') ? 'shadow' : 'scene') : scene === w.air ? 'lit mist' : scene === w.drops ? 'rain and spray' : (now.at(-1) ?? 'other')));
  wrap(r, 'compute', () => now.at(-1) ?? 'eye');
  wrap(picture, 'draw', (pass) => ({ smooth: 'smoothing', mist: 'join mist', finish: 'finish' })[pass.material.name] ?? 'glow');
  window.passes = async (frames) => {
    const sum = {};
    const lists = [];
    // All answers come back together at the end, because waiting for each one takes half a second.
    const read = device.createBuffer({ size: MOST * 16 * frames, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
    for (let n = 0; n < frames; n++) {
      await new Promise(requestAnimationFrame);
      names = [];
      w.frame(1 / 60);
      lists.push(names);
      names = null;
      const e = device.createCommandEncoder();
      e.resolveQuerySet(set, 0, MOST * 2, answer, 0);
      e.copyBufferToBuffer(answer, 0, read, n * MOST * 16, MOST * 16);
      device.queue.submit([e.finish()]);
    }
    await read.mapAsync(GPUMapMode.READ);
    const t = new BigInt64Array(read.getMappedRange());
    lists.forEach((list, n) => list.forEach((name, i) => {
      const at = (n * MOST + i) * 2;
      sum[name] = (sum[name] ?? 0) + Math.max(0, Number(t[at + 1] - t[at]) / 1e6) / frames;
    }));
    read.destroy();
    return sum;
  };
}

const page = await openPage();
try {
  for (let i = 0; i < 200 && !(await page.run('!!window.storm').catch(() => false)); i++) await sleep(200);
  await page.key('Enter', 'Enter');
  await sleep(2500);
  await page.run(`(${install})()`);
  const table = {};
  const views = parts ? VIEWS.filter(([, v]) => [0, 3].includes(v)) : VIEWS;
  for (const [name, view] of views) {
    await page.run(`(async()=>{const w=storm.world;w.restart();w.clock.reset(788+${minute}*60);w.weather.minute=${minute};w.show(${view});for(let i=0;i<60;i++){await new Promise(requestAnimationFrame);w.frame(1/60)}})()`);
    table[name] = await page.run('passes(60)');
    if (!parts) continue;
    const hide = { sea: 'sea.mesh', land: 'land.group', tower: 'tower.group', boat: 'boat', birds: 'birds.group', rock: 'rock.group' };
    for (const [part, where] of Object.entries(hide)) {
      const all = await page.run(`(async()=>{storm.settings.set('quality.freeze',true);const o=storm.world.${where};const a=await passes(30);o.visible=false;o.layers?.disableAll?.();const b=await passes(30);o.visible=true;o.layers.enable(0);storm.settings.set('quality.freeze',false);return [a.scene-b.scene]})()`);
      console.log(`${name}: ${part} costs ${all[0].toFixed(2)} ms in the scene step`);
    }
  }
  const rows = [...new Set(Object.values(table).flatMap(Object.keys))];
  const line = (cells) => cells.map((c, i) => (i ? String(c).padStart(9) : String(c).padEnd(16))).join('');
  console.log(line(['ms', ...Object.keys(table).map((n) => n.slice(0, 8))]));
  for (const row of rows) console.log(line([row, ...Object.values(table).map((t) => (t[row] ?? 0).toFixed(2))]));
  console.log(line(['all', ...Object.values(table).map((t) => Object.values(t).reduce((a, b) => a + b, 0).toFixed(2))]));
} catch (error) {
  console.log('FAILED', error.message, page.problems.slice(0, 3).join('\n'));
  process.exitCode = 1;
}
await page.close();
process.exit();
