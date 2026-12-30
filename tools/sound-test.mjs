/**
 * Records the storm without a picture and checks what you would hear. Parts run side by side.
 * Needs the page on http://localhost:5178. Run: npm run test:sound
 */
import { spawn } from 'node:child_process';
import path from 'node:path';
import { runBench, WORK } from './bench.mjs';

const REPORT = `await bench.send(name, r); return JSON.stringify({ ...r, sides: undefined, windows: bench.windows(r.sides), loop: bench.M.loopCheck(r.sides) });`;
/** The approved clip was made for this sea. A wilder one is louder, as it should be. */
const APPROVED = `{ 'sea.waveHeight': 12, 'sea.wavePeriod': 13, 'sea.swellHeight': 4, 'sea.peakFactor': 4, 'sea.waveSpeed': 1, 'sea.seed': 1, 'foam.amount': 1, 'foam.sprayAmount': 1, 'foam.sprayWind': 0.8, 'foam.bowSpray': 1, 'rain.visibility': 1500, 'storm.squallRise': 20, 'rain.amount': 0.5, 'boat.enginePower': 1, 'camera.distance': 26, 'camera.height': 9 }`;
const PARTS = {
  outside: `const name = 'game-outside'; const r = await bench.sail({ seconds: 120, minute: 3.66, view: 0, values: ${APPROVED} });`,
  places: `const name = 'game-places'; const r = await bench.sail({ seconds: 60, minute: 6.6, view: 0, views: [[20, 2], [40, 6]], lightning: 6 });`,
  opening: `const name = 'game-opening'; const r = await bench.sail({ seconds: 90, view: 'opening' });`,
  crowd: `const name = 'game-crowd'; const r = await bench.sail({ seconds: 25, minute: 6.8, view: 0, values: { 'sound.voices': 10, 'storm.windSpeed': 45, 'sea.waveHeight': 18 } });`,
};
const lines = [];
const check = (name, ok, detail) => lines.push({ ok, text: `${ok ? 'ok  ' : 'FAIL'} ${name}: ${detail}` });
const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;
const power = (list) => 10 * Math.log10(mean(list.map((v) => 10 ** (v / 10))));

function all(name, r) {
  check(`${name}: never clips`, r.truePeak < -1, `highest peak ${r.truePeak.toFixed(1)} dB`);
  const last = new Map();
  let shortest = Infinity;
  for (const { when, clip, from } of r.log.toSorted((a, b) => a.when - b.when)) {
    const key = `${clip}${from}`;
    if (last.has(key)) shortest = Math.min(shortest, when - last.get(key));
    last.set(key, when);
  }
  check(`${name}: no hit repeats within 30 s`, shortest >= 29.99, shortest === Infinity ? 'none came twice' : `soonest again after ${shortest.toFixed(0)} s`);
}
const judge = {
  outside(r) {
    check('loudness is even with the approved clip', Math.abs(r.loudness + 23.75) < 2.5, `${r.loudness.toFixed(1)} LUFS, the clip has -23.75`);
    const slow = Array.from({ length: Math.floor(r.windows.length / 40) }, (_, i) => power(r.windows.slice(i * 40, i * 40 + 40)));
    check('stays even over two minutes', Math.max(...slow) - Math.min(...slow) < 16, `4 second parts lie between ${Math.min(...slow).toFixed(0)} and ${Math.max(...slow).toFixed(0)} dB`);
    const sorted = r.windows.toSorted((a, b) => a - b);
    const quiet = sorted[Math.floor(sorted.length * 0.1)];
    const loud = sorted[Math.floor(sorted.length * 0.95)];
    check('has quiet gaps', loud - quiet > 7, `quiet moments are ${(loud - quiet).toFixed(1)} dB under the loud ones`);
    const cliff = r.log.filter((l) => l.clip === 'cliffThump' && l.when < 119);
    const sea = r.log.filter((l) => l.clip === 'bowThump' || l.clip === 'slap');
    check('the cliff is heard, with gaps', cliff.length >= 8 && cliff.length <= 40, `${cliff.length} hits in two minutes`);
    check('the boat meets waves', sea.length >= 6, `${sea.length} hits on the hull`);
    const late = cliff.map((l) => { const e = r.seen.filter((s) => s.what === 'surf').reduce((a, b) => (Math.abs(l.when - b.t - b.far / 340) < Math.abs(l.when - a.t - a.far / 340) ? b : a)); return Math.abs(l.when - e.t - e.far / 340); });
    check('far hits arrive late by their distance', Math.max(...late) < 0.08, `at most ${(Math.max(...late) * 1000).toFixed(0)} ms off`);
    // The strongest gust: the background, without the hits, must be louder in the ten seconds after it than before it.
    const wind = r.windows.map((_, i) => r.track[Math.min(r.track.length - 1, i * 3)][1]);
    const [SPAN, COMES] = [100, 60];
    let at = SPAN;
    const rise = (i) => mean(wind.slice(i + COMES, i + COMES + SPAN)) - mean(wind.slice(i - SPAN, i));
    for (let i = SPAN; i < wind.length - SPAN - COMES; i++) if (rise(i) > rise(at)) at = i;
    const low = (list) => list.toSorted((a, b) => a - b)[Math.floor(list.length * 0.3)];
    const louder = low(r.windows.slice(at + COMES, at + COMES + SPAN)) - low(r.windows.slice(at - SPAN, at));
    check('you hear a gust arrive', louder > 4, `${louder.toFixed(1)} dB louder when the wind rises ${rise(at).toFixed(0)} m/s, ${(at / 10).toFixed(0)} s into the recording`);
  },
  places(r) {
    const part = (a, b) => power(r.windows.slice(a * 10, b * 10));
    const [outside, deck, inside] = [part(5, 19), part(25, 39), part(45, 59)];
    check('the closed wheelhouse is quieter than the deck', deck - inside > 4 && deck - inside < 22, `outside ${outside.toFixed(1)}, deck ${deck.toFixed(1)}, wheelhouse ${inside.toFixed(1)} dB`);
    const thunder = r.log.filter((l) => /thunder|farRoll/.test(l.clip));
    check('thunder comes by distance', thunder.length === 3 && Math.min(...thunder.map((l) => l.when)) > 6 + 9000 / 345, `9 km away, heard after ${(Math.min(...thunder.map((l) => l.when)) - 6).toFixed(1)} s`);
  },
  opening(r) {
    const strikes = r.seen.filter((s) => s.what === 'strike');
    const cracks = r.log.filter((l) => l.clip === 'nearThunder').toSorted((a, b) => a.when - b.when);
    check('the opening has its strikes', strikes.length === 17 && cracks.length >= 14, `${strikes.length} strikes, ${cracks.length} crackle`);
    const late = cracks.map((l) => Math.min(...strikes.map((s) => Math.abs(l.when - s.t - s.far / 340))));
    check('thunder waits for its distance', Math.max(...late) < 0.08, `at most ${(Math.max(...late) * 1000).toFixed(0)} ms off, first heard after ${cracks[0].when.toFixed(1)} s, then at ${cracks.slice(1).map((l) => l.when.toFixed(0)).join(', ')} s`);
    const part = (a, b) => power(r.windows.slice(Math.round(a * 10), Math.round(b * 10)));
    const first = part(cracks[0].when, cracks[0].when + 1.5);
    check('thunder stands out from the storm', first - part(cracks[0].when - 1.5, cracks[0].when - 0.2) > 4, `${(first - part(cracks[0].when - 1.5, cracks[0].when - 0.2)).toFixed(1)} dB over what came before`);
    const calm = part(76, 90) - part(4, 40);
    check('it calms down', calm < -2, `${calm.toFixed(1)} dB after the sky has opened`);
    // The background without the thunder and the hits. It must sink bit by bit, not in one drop.
    const under = (a, b) => r.windows.slice(a * 10, b * 10).toSorted((x, y) => x - y)[Math.floor((b - a) * 3)];
    const steps = [[30, 40], [40, 50], [50, 60], [60, 70], [70, 80]].map(([a, b]) => under(a, b));
    const drop = Math.max(...steps.slice(1).map((v, i) => steps[i] - v));
    check('it calms down slowly', drop < 6, `the background goes ${steps.map((v) => v.toFixed(0)).join(', ')} dB in steps of ten seconds`);
  },
  crowd(r) {
    const most = Math.max(...r.track.map((t) => t[5]));
    check('drops sounds when it gets crowded', most <= 10 + 20 + 12, `at most ${most} at once with room for 10 hits, ${r.dropped} left out`);
  },
};

if (process.argv[2]) {
  const text = await runBench(`${PARTS[process.argv[2]]} ${REPORT}`);
  const r = JSON.parse(text);
  all(process.argv[2], r);
  judge[process.argv[2]](r);
  console.log(lines.map((l) => l.text).join('\n'));
  console.log(`     ${process.argv[2]}: ${r.loudness.toFixed(1)} LUFS, sound work ${(r.audioShare * 100).toFixed(0)} % of one core, saved as ${path.relative(process.cwd(), WORK)}/game-${process.argv[2]}.wav`);
  if (process.env.LOG) console.log(r.log.map((l) => `${l.when.toFixed(1)} ${l.clip} ${l.loud.toFixed(0)} ${l.distance.toFixed(0)}m`).join(' | '), `\n${r.track.filter((_, i) => i % 150 === 0).map((t) => t.map((v) => +v.toFixed(2)).join(' ')).join('\n')}`);
  process.exitCode = lines.every((l) => l.ok) ? 0 : 1;
} else {
  const codes = await Promise.all(Object.keys(PARTS).map((name) => new Promise((done) => spawn(process.execPath, [import.meta.filename, name], { stdio: 'inherit' }).on('exit', done))));
  process.exitCode = codes.some(Boolean) ? 1 : 0;
}
