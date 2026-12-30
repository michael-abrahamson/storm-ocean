/**
 * Tests how the trawler floats, rolls, drives and survives, without a page or graphics card.
 * Parts run side by side, each in its own process. Run: npm run test:boat
 */
import { spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { openDock } from './dry-dock.mjs';

const DEG = 180 / Math.PI;
const KNOT = 1.944;
const LENGTH = 23;
/** Far out at sea, where nothing is near. */
const OPEN = [0, 9000];

const lines = [];
const check = (name, ok, detail) => lines.push({ name, ok, detail });
const heel = (b) => Math.asin(Math.max(-1, Math.min(1, -b.side.y))) * DEG;
const trim = (b) => Math.asin(Math.max(-1, Math.min(1, b.forward.y))) * DEG;
const speed = (b) => Math.hypot(b.velocity.x, b.velocity.z) * KNOT;

function calm(dock, start = 0) {
  const s = dock.launch({ calm: true });
  s.body.place(...OPEN, 0, s.time, start);
  s.run = (seconds, each) => { for (let i = 0; i < seconds * 120; i++) { s.step(); each?.(i / 120); } };
  return s;
}

const parts = {
  async float(dock) {
    const s = calm(dock);
    s.body.position.y += 0.7;
    s.run(40);
    const b = s.body;
    check('floats level at her waterline', Math.abs(b.position.y) < 0.03 && Math.abs(heel(b)) < 0.2 && Math.abs(trim(b)) < 0.3, `${(b.position.y * 100).toFixed(1)} cm, heel ${heel(b).toFixed(2)}, trim ${trim(b).toFixed(2)} degrees`);
    check('stops bobbing', Math.abs(b.velocity.y) < 0.003 && b.spin.length() < 0.001, `${(Math.abs(b.velocity.y) * 1000).toFixed(2)} mm/s after a 70 cm drop`);
    const r = calm(dock);
    r.run(5);
    const V = r.body.velocity.constructor;
    r.body.turn.premultiply(r.body.turn.clone().setFromAxisAngle(new V(1, 0, 0).applyQuaternion(r.body.turn), 20 / DEG));
    r.body.hull.forget();
    const zero = [];
    let last = 20;
    let swing = 0;
    r.run(30, (t) => { const h = heel(r.body); if (h > 0 !== last > 0) zero.push(t); if (zero.length === 2) swing = Math.max(swing, Math.abs(h)); last = h; });
    const period = (zero[4] - zero[0]) / 2;
    check('rolls back from 20 degrees in 6 to 7 seconds', period >= 6 && period <= 7, `${period.toFixed(2)} s, next swing the same way ${swing.toFixed(1)} degrees`);
  },
  async drive(dock) {
    // The engine of the real boat. The slider may stand higher.
    dock.settings.set('boat.enginePower', 1);
    const s = calm(dock);
    s.body.helm.throttle = 1;
    s.run(90);
    const top = speed(s.body);
    check('top speed is about 10 knots', top > 9.3 && top < 10.7, `${top.toFixed(1)} knots, ${(s.body.engine.thrust / 1000).toFixed(0)} kN`);
    check('keeps a straight course', Math.abs(s.body.bearing * DEG) < 2, `${(s.body.bearing * DEG).toFixed(2)} degrees off after 90 s`);
    const from = s.body.position.clone();
    const side = s.body.side.clone();
    s.body.helm.rudder = 1;
    let turned = 0, last = s.body.bearing, wide = 0, lean = 0, seconds = 0;
    s.run(60, (t) => {
      const b = s.body.bearing;
      turned += Math.atan2(Math.sin(b - last), Math.cos(b - last));
      last = b;
      lean = Math.max(lean, Math.abs(heel(s.body)));
      if (!wide && turned > Math.PI) { wide = s.body.position.clone().sub(from).dot(side); seconds = t; }
    });
    check('turning circle is 3 to 5 boat lengths', wide > 3 * LENGTH && wide < 5 * LENGTH, `${wide.toFixed(0)} m wide, half a circle in ${seconds.toFixed(0)} s, leans ${lean.toFixed(1)} degrees`);
    const a = calm(dock, 5);
    a.body.helm.throttle = -0.5;
    let stop = 0;
    a.run(80, (t) => { if (!stop && a.body.velocity.z > 0) stop = t; });
    check('stops with the engine astern', stop > 15 && stop < 75, `${stop.toFixed(0)} s from 10 knots`);
  },
  /** Many boats on one sea, each with one slider at one end. Every slider must change how she moves. */
  async sliders(dock) {
    const { settings, SETTINGS } = dock;
    const { holdCourse } = await dock.load('/src/boat/autopilot.ts');
    const s = dock.launch({ start: 788 + 300, minute: 5 });
    const { BoatBody } = await dock.load('/src/boat/body.ts');
    const boats = [{ id: '', body: s.body }];
    for (const x of SETTINGS) {
      if (!x.id.startsWith('boat.') || !x.inUse || /shortWaves|damage|hardHit|deckWater|drainTime|wake/.test(x.id)) continue;
      for (const value of [x.min, x.max]) boats.push({ id: x.id, value, def: x.def, body: new BoatBody(s.sea, s.weather, s.events) });
    }
    const steer = (body) => { holdCourse(body, 250 / DEG + 0.3 * Math.sin(s.time * 0.7), Math.sin(s.time * 0.9) > 0 ? 1 : 0.2, 1 / 120); };
    for (const boat of boats) boat.body.place(...OPEN, 250 / DEG, s.time, 3);
    const moved = new Map();
    let bad = 0;
    for (let i = 0; i < 12 * 120; i++) {
      s.step(() => steer(s.body));
      for (const boat of boats.slice(1)) {
        settings.set(boat.id, boat.value);
        steer(boat.body);
        boat.body.update(s.time, 1 / 120);
        settings.set(boat.id, boat.def);
        const p = boat.body.position;
        if (!Number.isFinite(p.x + p.y + p.z)) bad++;
        moved.set(boat.id, Math.max(moved.get(boat.id) ?? 0, p.distanceTo(s.body.position) + boat.body.turn.angleTo(s.body.turn) * 10));
      }
    }
    const dead = [...moved].filter(([, far]) => far < 0.05).map(([id]) => id);
    check('every boat slider does something', !dead.length && !bad, `${moved.size} sliders, weakest ${[...moved].sort((x, y) => x[1] - y[1]).slice(0, 3).map(([id, far]) => `${id.slice(5)} ${far.toFixed(2)}`).join(', ')}${dead.length ? `, DEAD: ${dead.join(' ')}` : ''}`);
  },
  /** Eight tonnes of sea on deck in still water: does it weigh her down, and does it leave in time? */
  async deck(dock) {
    const flood = (drain, weight = 1) => {
      dock.settings.set('boat.drainTime', drain);
      dock.settings.set('boat.deckWater', weight);
      const s = calm(dock);
      s.run(20);
      const level = s.body.position.y;
      s.body.deck.splash(8);
      let gone = 0, deepest = 0, lost = 0;
      let last = 8;
      s.run(90, (t) => {
        const v = s.body.deck.volume;
        if (v > last + 1e-3) lost++;
        last = v;
        if (!gone && v < 1.6) gone = t;
        deepest = Math.max(deepest, level - s.body.position.y);
      });
      dock.settings.set('boat.drainTime', 6);
      dock.settings.set('boat.deckWater', 1);
      return { gone: gone || 90, deepest, left: s.body.deck.volume, lost };
    };
    const [quick, usual, slow, light, heavy] = [flood(2), flood(6), flood(20), flood(6, 0), flood(6, 3)];
    check('a flooded deck drains in about the set time', usual.gone > 3.5 && usual.gone < 9 && usual.left < 0.4, `8 to 1.6 cubic metres in ${usual.gone.toFixed(1)} s, ${usual.left.toFixed(2)} left after 90 s`);
    check('the drain slider works', quick.gone < usual.gone && usual.gone < slow.gone, `set to 2, 6 and 20 s: ${quick.gone.toFixed(1)}, ${usual.gone.toFixed(1)}, ${slow.gone.toFixed(1)} s`);
    check('water on deck weighs her down, and the slider works', light.deepest < 0.005 && usual.deepest > 0.01 && heavy.deepest > usual.deepest * 1.8, `sinks ${(light.deepest * 100).toFixed(1)}, ${(usual.deepest * 100).toFixed(1)}, ${(heavy.deepest * 100).toFixed(1)} cm at 0, 1 and 3 times the weight`);
    const { holdCourse } = await dock.load('/src/boat/autopilot.ts');
    const s = dock.launch({ start: 788 + 240, minute: 4 });
    s.body.place(...OPEN, 250 / DEG, s.time, 3);
    let most = 0, seas = 0, dry = 0, bad = 0, over = false;
    for (let i = 0; i < 90 * 120; i++) {
      s.step((dt) => holdCourse(s.body, 250 / DEG, 0.9, dt));
      const v = s.body.deck.volume;
      if (!Number.isFinite(v)) bad++;
      if (v > 2 && !over) { seas++; over = true; }
      if (v < 1) over = false;
      if (v < 0.5) dry++;
      most = Math.max(most, v);
    }
    check('storm seas come aboard and run off again', !bad && seas > 0 && most < 30 && dry > 1200, `${seas} big seas in 90 s, most ${most.toFixed(1)} tonnes, nearly dry ${((dry / 10800) * 100).toFixed(0)}% of the time`);
  },
  async rock(dock) {
    const crash = (knots, set = {}) => {
      for (const [id, value] of Object.entries(set)) dock.settings.set(id, value);
      const s = dock.launch({ calm: true });
      let lost = '', hits = 0, fastest = 0;
      s.events.on('lost', (e) => { lost = e.reason; });
      s.events.on('hit', (e) => { hits++; fastest = Math.max(fastest, e.speed); });
      // Aim at the cliff from 40 m off.
      const shore = dock.terrain.shorePoints(20).reduce((best, q) => (Math.abs(q.x + 60) < Math.abs(best.x + 60) ? q : best));
      s.body.place(shore.x + shore.outX * 40, shore.z + shore.outZ * 40, Math.atan2(-shore.outX, shore.outZ), s.time, knots / KNOT);
      let inside = -99;
      for (let i = 0; i < 40 * 120; i++) { s.step(); inside = Math.max(inside, dock.terrain.landHeight(s.body.position.x, -s.body.position.z)); }
      for (const id of Object.keys(set)) dock.settings.set(id, dock.SETTINGS.find((q) => q.id === id).def);
      return { lost, hits, fastest: +fastest.toFixed(1), damage: +s.body.damage.toFixed(2), inside: +inside.toFixed(1), still: +s.body.velocity.length().toFixed(2) };
    };
    const soft = crash(5);
    const hard = crash(18);
    const never = crash(18, { 'boat.damage': 0 });
    check('a soft touch hurts but does not end the trip', soft.hits > 0 && !soft.lost && soft.damage > 0, JSON.stringify(soft));
    check('a hard hit ends it', hard.lost === 'rock', JSON.stringify(hard));
    check('damage 0 makes her unbreakable, and she never goes into the rock', !never.lost && never.inside < 0, JSON.stringify(never));
  },
  async water(dock) {
    const { WaterPatch } = await dock.load('/src/ocean/boat-sea.ts');
    const s = dock.launch({ minute: 5 });
    const patch = new WaterPatch(100);
    const one = { height: 0, vx: 0, vy: 0, vz: 0 };
    let worst = 0;
    for (let round = 0; round < 6; round++) {
      const time = 800 + round * 3.37;
      for (let n = 0; n < 100; n++) { patch.x[n] = Math.sin(n * 12.9 + round) * 400; patch.z[n] = Math.cos(n * 78.2 + round) * 400; }
      s.sea.samplePatch(patch, time);
      for (let n = 0; n < 100; n++) worst = Math.max(worst, Math.abs(s.sea.sample(patch.x[n], patch.z[n], time, one).height - patch.height[n]));
    }
    check('hull and cameras read the same water', worst < 0.03, `at 600 places at most ${(worst * 1000).toFixed(1)} mm apart`);
  },
  async shore(dock) {
    const { ShoreWaves } = await dock.load('/src/ocean/shore.ts');
    const { shorePoints, shoreDistance } = dock.terrain;
    const shore = new ShoreWaves();
    shore.build(240, 13);
    const here = {};
    check('the coast leaves the open sea alone', !shore.look(0, 0, here) && !shore.look(-300, 400, here) && !shore.look(3000, 0, here), 'at the start of the trip, 600 m out and past the map');
    // Along the open western coast: how much closer crests stand 30 m from the rock, and how strong the returning wave is.
    let shorter = 0, back = 0, n = 0, bad = 0;
    for (const p of shorePoints(20)) {
      const a = { ...here }, b = { ...here };
      if (!shore.look(p.x + p.outX * 30, p.z + p.outZ * 30, a) || !shore.look(p.x + p.outX * 60, p.z + p.outZ * 60, b)) continue;
      for (const v of Object.values(a)) if (!Number.isFinite(v)) bad++;
      const far = Math.hypot(a.aheadX, a.aheadZ) - Math.hypot(b.aheadX, b.aheadZ);
      shorter += far / 30; back += a.back; n++;
    }
    check('waves shorten near the rock and come back from it', !bad && n > 60 && shorter / n > 0.05 && back / n > 0.1, `${n} places, ${(shorter / n * 100).toFixed(0)}% more wave per metre, ${(back / n * 100).toFixed(0)}% comes back`);
    let off = 0;
    for (const p of shorePoints(20)) off = Math.max(off, Math.abs(shoreDistance(p.x, -p.z)));
    check('land, waves and boat agree where the rock starts', off < 4, `at most ${off.toFixed(1)} m apart`);
  },
  ...Object.fromEntries([0, 2, 4, 6, 8].map((minute) => [`storm${minute}`, (dock) => storm(dock, minute, 270 / DEG, 0.6)])),
  adrift: (dock) => storm(dock, 5, null, 0),
};

/** Two minutes of storm. Without a course she lies as the sea wants. */
async function storm(dock, minute, course, throttle) {
  const { holdCourse } = await dock.load('/src/boat/autopilot.ts');
  const s = dock.launch({ start: 788 + minute * 60, minute });
  const b = s.body;
  const slams = [];
  let lost = '', races = 0;
  s.events.on('slam', (e) => slams.push(e));
  s.events.on('lost', (e) => { lost = e.reason; });
  s.events.on('propeller', (e) => { if (!e.inWater) races++; });
  b.place(...OPEN, course ?? 200 / DEG, s.time, 3);
  let roll = 0, pitch = 0, spin = 0, jump = 0, bad = 0, light = 0, clear = 0, rise = 0, propeller = 0;
  const before = b.velocity.clone();
  const steps = 120 * 120;
  for (let i = 0; i < steps; i++) {
    s.step((dt) => { if (course !== null) holdCourse(b, course, throttle, dt); });
    if (!Number.isFinite(b.position.x + b.position.y + b.position.z + b.turn.w)) bad++;
    roll = Math.max(roll, Math.abs(heel(b)));
    pitch = Math.max(pitch, Math.abs(trim(b)));
    spin = Math.max(spin, b.spin.length() * DEG);
    jump = Math.max(jump, before.sub(b.velocity).length() * 120 / 9.81);
    before.copy(b.velocity);
    const { water, out } = b.hull;
    if (out.volume < 118) light++;
    if (out.volume < 5) clear++;
    if (!b.propellerInWater) propeller++;
    const level = water.height.reduce((sum, h) => sum + h, 0) / water.count;
    rise = Math.max(rise, b.position.y - level);
  }
  const name = course === null ? 'adrift at the height of the storm' : `storm minutes ${minute} to ${minute + 2}`;
  const strongest = Math.max(0, ...slams.map((e) => e.force));
  check(name, !bad && !lost && spin < 120 && jump < 6 && clear / steps < 0.01, `roll ${roll.toFixed(0)}, pitch ${pitch.toFixed(0)} degrees, turns ${spin.toFixed(0)} deg/s, hardest knock ${jump.toFixed(1)} g, ${slams.length} slams (${strongest.toFixed(1)} of her weight, ${Math.max(0, ...slams.map((e) => e.speed)).toFixed(1)} m/s), propeller out ${races} times (${((propeller / steps) * 100).toFixed(1)}%), half out of the water ${((light / steps) * 100).toFixed(1)}%, clear of it ${((clear / steps) * 100).toFixed(2)}%, rides up to ${rise.toFixed(1)} m high, ${speed(b).toFixed(1)} knots, bearing ${((b.bearing * DEG + 360) % 360).toFixed(0)}${lost ? `, LOST: ${lost}` : ''}`);
}

const chosen = process.argv[2];
if (chosen && parts[chosen]) {
  const dock = await openDock();
  await parts[chosen](dock);
  await dock.close();
  process.stdout.write(JSON.stringify(lines), () => process.exit());
} else {
  const names = Object.keys(parts).filter((name) => !chosen || name.startsWith(chosen));
  let failed = 0;
  const run = (name) => new Promise((done) => {
    const child = spawn(process.execPath, ['--no-warnings', process.argv[1], name], { stdio: ['ignore', 'pipe', 'inherit'] });
    let text = '';
    child.stdout.on('data', (data) => { text += data; });
    child.on('close', () => {
      let results;
      try { results = JSON.parse(text); } catch { results = [{ name, ok: false, detail: `did not finish: ${text.slice(0, 200)}` }]; }
      for (const { name: title, ok, detail } of results) { if (!ok) failed++; console.log(`${ok ? 'pass' : 'FAIL'}  ${title}: ${detail}`); }
      done();
    });
  });
  // Leave some of the computer free.
  const lanes = Math.max(1, Math.min(8, Math.floor(availableParallelism() / 2)));
  await Promise.all(Array.from({ length: lanes }, async () => { while (names.length) await run(names.shift()); }));
  process.exit(failed ? 1 : 0);
}
