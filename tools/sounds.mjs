/**
 * Makes the sound packs of the game from the approved recordings, with the same cuts and filters as the clips Michael chose.
 * Needs design/sound/work/rec (made by design/sound/src/convert.py) and Blender for MP3. Run: npm run sounds
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { bubbles, fbm, level, lumpEnv, lumps, modal, mul, add, noise, plate, rng, S, smooth, soften, SR, svf, lp1, zeros } from '../design/sound/src/dsp.js';
import { thunder } from '../design/sound/src/gen.js';

const root = path.resolve(import.meta.dirname, '..');
const RECORDINGS = path.join(root, 'design/sound/work/rec');
const WORK = path.join(root, 'design/sound/work/game');
const OUT = path.join(root, 'public/sound');
const BLENDER = process.env.BLENDER ?? 'C:/Program Files (x86)/Steam/steamapps/common/Blender/blender.exe';
const GAP = 0.25;
const PEAK = 0.8;
/** A click here at the start of each pack. MP3 readers add a short silence, and the click tells the game how much. */
const MARK = 0.1;
const BLOCK = 0.5;
fs.mkdirSync(WORK, { recursive: true });
fs.mkdirSync(OUT, { recursive: true });

const T = (i) => i / SR;
const open = new Map();
const recording = (id) => {
  if (!open.has(id)) {
    const file = fs.openSync(path.join(RECORDINGS, `${id}.wav`), 'r');
    open.set(id, { file, seconds: (fs.fstatSync(file).size - 44) / 8 / SR });
  }
  return open.get(id);
};
/** Two channels of a piece of a recording. */
function read(id, from, to) {
  const { file, seconds } = recording(id);
  const start = S(Math.max(0, from));
  const count = S(Math.min(to, seconds)) - start;
  const raw = Buffer.alloc(count * 8);
  fs.readSync(file, raw, 0, raw.length, 44 + start * 8);
  const both = new Float32Array(raw.buffer, raw.byteOffset, count * 2);
  const sides = [new Float32Array(count), new Float32Array(count)];
  for (let i = 0; i < count; i++) { sides[0][i] = both[i * 2]; sides[1][i] = both[i * 2 + 1]; }
  return sides;
}
const middle = ([a, b]) => a.map((v, i) => (v + b[i]) / 2);
function clean(x, { hp = 0, lp = 0 }) {
  let y = x;
  if (hp) y = svf(svf(y, hp, 0.54, 'hp'), hp, 1.31, 'hp');
  if (lp) y = svf(svf(y, lp, 0.54, 'lp'), lp, 1.31, 'lp');
  return y;
}
function fade(x, before, after) {
  const a = Math.max(1, S(before));
  const b = Math.max(1, S(after));
  for (let i = 0; i < a && i < x.length; i++) x[i] *= Math.sin((Math.PI / 2) * (i / a));
  for (let i = 0; i < b && i < x.length; i++) x[x.length - 1 - i] *= Math.sin((Math.PI / 2) * (i / b));
  return x;
}

/** Loudness of the bands in each half second, to find more of the same sound around an approved piece. */
function bands(x) {
  const out = [];
  const parts = [[40, 160], [160, 630], [630, 2500], [2500, 9000]].map(([lo, hi]) => svf(svf(x, lo, 0.7, 'hp'), hi, 0.7, 'lp'));
  for (let i = 0; i + S(BLOCK) <= x.length; i += S(BLOCK)) out.push(parts.map((p) => { let sum = 1e-9; for (let k = i; k < i + S(BLOCK); k++) sum += p[k] ** 2; return 10 * Math.log10(sum / S(BLOCK)); }));
  return out;
}
/** Makes an approved stretch longer while the recording keeps the same character. */
function widen(id, from, to, most) {
  const all = bands(middle(read(id, 0, recording(id).seconds)));
  const inside = all.slice(Math.ceil(from / BLOCK), Math.floor(to / BLOCK));
  const low = [0, 1, 2, 3].map((b) => Math.min(...inside.map((v) => v[b])) - 2);
  const high = [0, 1, 2, 3].map((b) => Math.max(...inside.map((v) => v[b])) + 2);
  const fits = (n) => all[n]?.every((v, b) => v >= low[b] && v <= high[b]);
  let a = Math.ceil(from / BLOCK);
  let b = Math.floor(to / BLOCK);
  let grows = true;
  while (grows && (b - a) * BLOCK < most) {
    grows = false;
    if (fits(b) && fits(b + 1)) { b++; grows = true; }
    if (a > 1 && fits(a - 1) && fits(a - 2)) { a--; grows = true; }
  }
  return [Math.min(from, a * BLOCK), Math.max(to, b * BLOCK)];
}
/** Finds the clearest hits in a recording: loud just after, quiet just before. Returns the seconds of their attack. */
function findHits(id, count, seconds, { hp = 60, lp = 4000, known = [] } = {}) {
  const x = clean(middle(read(id, 0, recording(id).seconds)), { hp, lp });
  const step = S(0.01);
  const power = [];
  for (let i = 0; i + step <= x.length; i += step) { let sum = 1e-10; for (let k = i; k < i + step; k++) sum += x[k] ** 2; power.push(sum / step); }
  const mean = (a, b) => { let sum = 0; for (let i = Math.max(0, a); i < b; i++) sum += power[i] ?? 0; return sum / (b - a) + 1e-10; };
  const scored = [];
  for (let i = 60; i < power.length - seconds * 100; i++) {
    const after = mean(i, i + 12);
    const jump = 10 * Math.log10(after / mean(i - 50, i - 2));
    if (jump > 4) scored.push({ at: i / 100, score: jump + 5 * Math.log10(after) });
  }
  scored.sort((a, b) => b.score - a.score);
  const out = [...known];
  for (const { at } of scored) if (out.length < count && out.every((o) => Math.abs(o - at) > seconds * 0.8)) out.push(at);
  return out;
}

const packs = { beds: [], boat: [], hits: [] };
const index = {};
/** `x` is one or two channels. `gain` brings it to a loud part of 0 dB, so the recipe's level can be used as it is. */
function put(pack, name, x, hit = 0) {
  const sides = Array.isArray(x) ? x : [x];
  const wide = Float32Array.from(sides[0], (v, i) => (sides.length > 1 ? Math.sqrt((v * v + sides[1][i] ** 2) / 2) : v));
  let first = 0;
  while (first < wide.length && wide[first] === 0) first++;
  const before = wide.slice();
  level(before, 0);
  let k = 0;
  for (let i = 0; i < wide.length; i++) if (Math.abs(wide[i]) > Math.abs(wide[k])) k = i;
  const toZero = before[k] / wide[k];
  let top = 0;
  for (const side of sides) for (const v of side) top = Math.max(top, Math.abs(v));
  const scale = PEAK / top;
  for (const side of sides) for (let i = 0; i < side.length; i++) side[i] *= scale;
  (index[name] ??= []).push({ pack, from: 0, seconds: +(sides[0].length / SR).toFixed(4), hit: +hit.toFixed(4), gain: +(toZero / scale).toFixed(4) });
  packs[pack].push({ sides, entry: index[name].at(-1) });
}
function cut(pack, name, id, from, to, o = {}) {
  const sides = read(id, from, to).map((x) => clean(x, o));
  if (!o.stereo) sides.splice(0, 2, middle(sides));
  if (o.fall) for (const side of sides) mul(side, (i) => Math.exp(-Math.max(0, T(i) - (o.hold ?? 0.2)) / o.fall));
  for (const side of sides) fade(side, o.fadeIn ?? 0.004, o.fadeOut ?? 0.4);
  put(pack, name, o.stereo ? sides : sides[0], o.lead ?? 0);
}
/** Several takes of the same kind of hit. */
function takes(name, id, count, seconds, o = {}) {
  const lead = o.lead ?? 0.012;
  for (const at of findHits(id, count, seconds, o)) cut('hits', name, id, at - lead, at - lead + seconds, { ...o, lead, fadeIn: o.fadeIn ?? 0.006 });
}
function bed(pack, name, id, from, to, o = {}) {
  const [a, b] = widen(id, from, to, o.most ?? 40);
  cut(pack, name, id, a, b, { fadeIn: 0.02, fadeOut: 0.02, ...o });
  console.log(`${name}: ${a} to ${b} s of ${id} (approved ${from} to ${to})`);
}

// Beds that never stop.
bed('beds', 'sea', '544119', 18.6, 41, { hp: 40, stereo: true });
bed('beds', 'roar', '426075', 52, 74.5, { hp: 35, lp: 1500, stereo: true });
bed('beds', 'gusts', '876000', 200.4, 213, { hp: 42, stereo: true });
bed('beds', 'gusts', '876000', 4.4, 13.4, { hp: 42, stereo: true });
bed('beds', 'rainSea', '572429', 188, 201, { hp: 400, stereo: true, most: 30 });
bed('boat', 'rumble', '42798', 40, 62, { hp: 26, lp: 85 });
bed('boat', 'slop', '435668', 1, 22, { hp: 170, most: 25 });
bed('boat', 'whistle', '463373', 38.6, 59.5, { hp: 260 });
bed('boat', 'rattle', '360633', 40, 61, { hp: 90 });
bed('boat', 'howl', '117610', 13, 35.5, { hp: 70 });
bed('boat', 'cloth', '451958', 45, 66, { hp: 90, most: 25 });
bed('boat', 'rainMetal', '693095', 38, 47, { hp: 90, most: 30 });
bed('boat', 'rainGlass', '866354', 19, 28, { hp: 120, most: 25 });
bed('boat', 'diesel', '35499', 5, 25.6, { hp: 32, most: 25 });
bed('boat', 'engineRoom', '74915', 3, 27, { hp: 32, lp: 900, most: 25 });
bed('boat', 'drain', '381418', 4, 9.6, { hp: 140, most: 12 });
bed('boat', 'drain', '381418', 30, 35.6, { hp: 140, most: 12 });
bed('boat', 'runAft', '11505', 69, 74, { hp: 260, most: 12 });
bed('boat', 'surge', '449883', 9, 31, { hp: 48, most: 25 });
bed('boat', 'wipers', '474897', 23.5, 30.6, { hp: 100, most: 10 });

// Hits, each with several takes.
cut('hits', 'steelBoom', '205615', 0, 4.5, { hp: 28, fall: 1.1, fadeOut: 2 });
takes('bowThump', '384360', 6, 2.4, { hp: 34, fall: 0.9, fadeOut: 0.8, known: [9.94] });
takes('bowThump', '384359', 4, 2.2, { hp: 34, fall: 0.8, fadeOut: 0.8 });
cut('hits', 'thrown', '226381', 0.01, 1.5, { hp: 110, fadeOut: 0.5 });
cut('hits', 'thrown', '226381', 0.05, 1.3, { hp: 110, fadeOut: 0.4 });
takes('sheet', '384359', 5, 3.5, { hp: 45, fall: 1.3, hold: 0.4, fadeOut: 1.6, known: [40.06] });
takes('slap', '435668', 6, 1.7, { hp: 45, fadeOut: 0.8, known: [31.56] });
takes('fall', '413326', 4, 4.1, { hp: 32, fall: 1.6, hold: 0.5, fadeOut: 1.6, known: [118.12] });
takes('fall', '376794', 4, 3.4, { hp: 32, fall: 1.5, hold: 0.5, fadeOut: 1.4, known: [26.2, 33, 41.1] });
takes('fall', '426075', 4, 3.6, { hp: 38, fall: 1.5, hold: 0.5, fadeOut: 1.5, known: [153.89, 159.05] });
takes('crack', '384359', 5, 0.42, { hp: 40, fadeOut: 0.14, known: [75.78, 27.82] });
takes('boom', '193783', 4, 4.1, { hp: 24, lp: 6000, fall: 1.8, hold: 0.6, fadeOut: 1.8, known: [17.88] });
takes('burst', '376794', 5, 3.7, { hp: 32, fadeOut: 1.6, known: [45.68] });
for (const at of [6, 12.4, 90.5]) cut('hits', 'sprayFall', '413326', at, at + 3.8, { hp: 700, fadeIn: 0.8, fadeOut: 1.8 });
for (const at of [106.3, 69, 57]) cut('hits', 'pourBack', '11505', at, at + 6.9, { hp: 130, fadeIn: 1.2, fadeOut: 3.2 });
for (const at of [132.6, 140.2, 90.5]) cut('hits', 'foam', '413326', at, at + 4.8, { hp: 60, fadeIn: 0.6, fadeOut: 1.6 });
cut('hits', 'fizz', '11505', 57, 61.4, { hp: 900, fadeIn: 0.5, fadeOut: 2.2 });
cut('hits', 'fizz', '11505', 72, 76, { hp: 900, fadeIn: 0.5, fadeOut: 2.2 });
for (const [a, b] of [[235.5, 238.1], [217.8, 219.3], [221, 222.8], [239, 241], [146.2, 147.4], [225, 226.2]]) cut('hits', 'groan', '269061', a, b, { hp: 150, fadeIn: 0.12, fadeOut: 0.35 });
for (const [a, b] of [[18.75, 19.7], [23.9, 24.9], [4.1, 5], [13, 13.8]]) cut('hits', 'chain', '61685', a, b, { hp: 420, fadeIn: 0.02, fadeOut: 0.35 });
for (const [a, b] of [[21.5, 22.9], [24.85, 25.75], [26.2, 27.6]]) cut('hits', 'rope', '145721', a, b, { hp: 420, fadeIn: 0.05, fadeOut: 0.2 });
for (const [a, b] of [[7.35, 9.1], [14.3, 15.2], [11.55, 12.5], [16.5, 17.3]]) cut('hits', 'gear', '438439', a, b, { hp: 130, fadeOut: 0.4 });
for (const [a, b] of [[13.8, 14.3], [8.28, 12.8]]) cut('hits', 'gull', '538016', a, b, { hp: 250, fadeIn: 0.02, fadeOut: 0.15 });
cut('hits', 'thunder', '367702', 3.4, 17.5, { hp: 20, lp: 260, fadeIn: 1.1, fadeOut: 4 });
cut('hits', 'thunderFar', '367702', 15.5, 34, { hp: 20, lp: 200, fadeIn: 2, fadeOut: 5 });

// Layers made by the computer, a few of each. The same recipe as design/sound/src/gen.js.
const torn = (r, env, fc0, fc1, tau, Q = 0.5, tilt = 0) => {
  const rough = fbm(env.length, r, 6, 200, 0.12);
  const y = svf(noise(env.length, r), (i) => fc1 + (fc0 - fc1) * Math.exp(-T(i) / tau), Q, 'bp');
  if (tilt) lp1(y, tilt);
  return mul(y, (i) => env[i] * Math.exp(0.55 * rough[i]));
};
const hullModes = (r) => [[24, 1.3, 1.2], [37, 1.1, 1.6], [52, 0.9, 1.6], [66, 0.8, 1.2], ...plate(r, 72, 420, 26, 0.18, 0.6), ...plate(r, 450, 2200, 22, 0.05, 0.2).map(([f, t, g]) => [f, t, g * 0.4])];
function steel(seed, force, seconds) {
  const r = rng(seed);
  const list = lumps(r, (9 + force * 14) | 0, 0.11 * force + 0.03, 1);
  const n = S(seconds);
  list[0][1] = 1.7;
  const press = lumpEnv(seconds, list, 0.0025, 0.016 + 0.02 * force);
  const rough = noise(n, r);
  const push = zeros(seconds);
  for (let i = 0; i < n; i++) push[i] = press[i] * (0.5 + 0.8 * rough[i]);
  svf(push, (i) => 260 + 1800 * Math.exp(-T(i) / 0.05), 0.6, 'lp', push);
  const out = modal(push, hullModes(r));
  const thump = lumpEnv(seconds, list.slice(0, 7), 0.005, 0.17 * (0.6 + force));
  const low = svf(noise(n, r), 150, 0.8, 'lp');
  for (let i = 0; i < n; i++) out[i] = out[i] * 0.4 + thump[i] * (low[i] * 5 + Math.sin(2 * Math.PI * (34 * T(i) + 1.6 * (1 - Math.exp(-T(i) / 0.05)))) * 0.22) * force;
  return fade(soften(out, 3), 0.0005, 0.4);
}
function cliffThump(seed) {
  const r = rng(seed);
  const L = 5.5;
  const n = S(L);
  const out = zeros(L);
  const press = lumpEnv(L, lumps(r, 16, 0.14), 0.005, 0.2);
  const deep = svf(svf(noise(n, r), (i) => 55 + 90 * Math.exp(-T(i) / 0.12), 0.8, 'lp'), 20, 0.7, 'hp');
  for (let i = 0; i < n; i++) out[i] = press[i] * deep[i] * 9;
  const snap = lumpEnv(L, [[0, 1], [r.r(0.015, 0.03), 0.7], [r.r(0.04, 0.07), 0.5], [r.r(0.25, 0.35), 0.35]], 0.0008, 0.011);
  const crack = svf(mul(noise(n, r), (i) => snap[i]), 3400, 0.6, 'lp');
  add(out, crack, 2.6);
  add(out, modal(crack, [[19, 1.6, 5], [33, 1.3, 5], [52, 1, 4], [77, 0.8, 3], [104, 0.7, 2.4], [139, 0.5, 2], [186, 0.45, 1.4], [251, 0.35, 1], [338, 0.3, 0.7]].map(([f, t, g]) => [f * r.r(0.93, 1.07), t, g])), 0.12);
  add(out, torn(r, lumpEnv(L, lumps(r, 45, 0.5), 0.02, 0.3), 1500, 300, 0.6, 0.4, 3500), 2);
  return fade(soften(out, 3.5), 0.0005, 1.5);
}
for (const seed of [32, 232, 233, 234, 235, 236, 239, 240]) put('hits', 'slamSteel', steel(seed, 1, 3.2));
for (const seed of [37, 237, 238, 243, 244, 245]) put('hits', 'slapSteel', steel(seed, 0.45, 2.2));
for (const seed of [41, 241, 242, 246, 247, 248]) put('hits', 'cliffThump', cliffThump(seed));
put('hits', 'farRoll', thunder(0)[0].buf);
/**
 * Thunder of a strike a few kilometres away. A sound pulse leaves every metre of a crooked channel at once, and each arrives at its
 * own time. Pieces that lie across your line of hearing arrive together: those are the cracks. The air has eaten less of the high tones.
 */
function nearThunder(seed, away, top) {
  const r = rng(seed);
  const L = 12;
  const out = zeros(L);
  const pieces = [];
  const walk = (from, way, count, loud) => {
    let p = from.slice();
    let d = way.slice();
    for (let i = 0; i < count; i++) {
      d = d.map((v, k) => v + 0.36 * r.g() + (k === 1 ? 0.05 : 0));
      if (p[1] > 1900) { d[1] -= 0.25; d[0] += 0.22; }
      if (p[1] < 60 && d[1] < 0) d[1] *= -1;
      const size = Math.hypot(...d);
      d = d.map((v) => v / size);
      p = p.map((v, k) => v + 7 * d[k]);
      pieces.push([p, d, loud]);
      if (loud === 1 && r() < 0.016) walk(p, [r.g(), -Math.abs(r.g()) * 0.6, r.g()], 25 + r() * 90 | 0, 0.45);
    }
  };
  walk([away, 0, 0], [0, 1, 0], 720, 1);
  const nearest = Math.min(...pieces.map(([p]) => Math.hypot(...p)));
  for (const [p, d, loud] of pieces) {
    const far = Math.hypot(...p);
    const across = Math.max(0, 1 - Math.abs(p.reduce((s, v, k) => s + v * d[k], 0) / far));
    const at = S((far - nearest) / 340 + 0.12);
    const size = loud * (0.1 + across ** 2) * (nearest / far) ** 1.6 * r.ln(0.7);
    const long = S(r.lr(0.0016, 0.007));
    for (let i = 0; i < long && at + i < out.length; i++) out[at + i] += size * (1 - (2 * i) / long);
  }
  // Rough air tears each pulse into a rattle, and cloud and sea send it back again and again.
  const wet = out.slice();
  for (let k = 0; k < 120; k++) add(wet, out, 0.24 * r.g() * Math.exp(-k / 34), 0.004 + (r.r(0, 1.9) * k) / 70);
  svf(wet, (i) => 240 + top * Math.exp(-T(i) / 1.5), 0.55, 'lp', wet);
  const deep = svf(wet.slice(), 95, 0.7, 'lp');
  add(wet, deep, 1.6);
  svf(wet, 24, 0.7, 'hp', wet);
  return fade(level(soften(wet, 3), -14), 0.004, 4);
}
for (const [seed, away, top] of [[301, 2200, 3400], [302, 2600, 2600], [303, 3000, 2200], [304, 2300, 3000], [305, 3400, 1800], [306, 1500, 4600], [307, 2500, 2800], [308, 1300, 4800], [309, 3200, 2000], [310, 2100, 3200], [311, 1700, 4200], [312, 2800, 2400], [313, 1900, 3600], [314, 3600, 1700]]) put('hits', 'nearThunder', nearThunder(seed, away, top));
{
  // Drips that fall off the rigging after a big wave.
  const r = rng(105);
  const x = zeros(9);
  bubbles(x, r, 0.05, 8.6, () => 26, 0.0012, 0.006, 1, 0.8);
  put('boat', 'drips', fade(x, 0.02, 0.02));
}

for (const [name, list] of Object.entries(packs)) {
  const channels = list[0].sides.length;
  let length = S(GAP) * 2;
  for (const { sides, entry } of list) { entry.from = +(length / SR).toFixed(4); length += sides[0].length + S(GAP); }
  const data = new Float32Array(length * channels);
  for (const { sides, entry } of list) sides.forEach((side, c) => { const at = Math.round(entry.from * SR); for (let i = 0; i < side.length; i++) data[(at + i) * channels + c] = side[i]; });
  for (let c = 0; c < channels; c++) for (let i = 0; i < 24; i++) data[(S(MARK) + i) * channels + c] = 0.7 * Math.sin((Math.PI * i) / 24);
  const head = Buffer.alloc(44);
  head.write('RIFF', 0); head.writeUInt32LE(36 + data.byteLength, 4); head.write('WAVEfmt ', 8); head.writeUInt32LE(16, 16); head.writeUInt16LE(3, 20); head.writeUInt16LE(channels, 22);
  head.writeUInt32LE(SR, 24); head.writeUInt32LE(SR * 4 * channels, 28); head.writeUInt16LE(4 * channels, 32); head.writeUInt16LE(32, 34); head.write('data', 36); head.writeUInt32LE(data.byteLength, 40);
  fs.writeFileSync(path.join(WORK, `${name}.wav`), Buffer.concat([head, Buffer.from(data.buffer)]));
  console.log(`${name}: ${list.length} pieces, ${(length / SR).toFixed(0)} s`);
}
fs.writeFileSync(path.join(root, 'src/sound/clips.json'), `${JSON.stringify(index, null, 1).replace(/\n {3,}/g, ' ').replace(/\n {2}\}/g, ' }')}\n`);
const code = `import aud
for n, wide, rate in (('beds', 1, 160000), ('boat', 0, 96000), ('hits', 0, 112000)):
    s = aud.Sound.file(r'${WORK}' + '/' + n + '.wav')
    s.write(r'${OUT}' + '/' + n + '.mp3', 48000, aud.CHANNELS_STEREO if wide else aud.CHANNELS_MONO, aud.FORMAT_FLOAT32, aud.CONTAINER_MP3, aud.CODEC_MP3, rate, 4096)
    print('ENC', n)
`;
const done = spawnSync(BLENDER, ['-b', '--python-expr', code], { encoding: 'utf8' });
console.log(done.stdout.match(/ENC.*/g)?.join('\n') ?? done.stdout + done.stderr);
for (const name of Object.keys(packs)) console.log(name, (fs.statSync(path.join(OUT, `${name}.mp3`)).size / 1e6).toFixed(2), 'MB');
