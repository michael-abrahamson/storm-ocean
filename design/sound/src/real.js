// Options A (one recording) and B (layers driven by the storm) for every group.
// Times "from", "to" and "hit" are seconds in the recording; "at" is the time in the 20 s storm.
import { SR, S, db, smooth, line, clamp } from './dsp.js';
import { ev, wind, shelter, rainRate, rpm, load_, swell } from './storm.js';
import * as C from './gen.js'; import { fromRecordings } from './recordings.js';
const P = Math.PI * 2, W = (t) => wind()[clamp(S(t), 0, wind().length - 1)];
let slow = null; const breeze = (t) => { if (!slow) { const w = wind(), k = 1 - Math.exp(-P * 1.2 / SR); slow = new Float32Array(w.length); let y = 26; for (let i = 0; i < w.length; i++) { y += k * (w[i] - y); slow[i] = y; } } return slow[clamp(S(t), 0, slow.length - 1)] / 26; }; // wind strength with the fast shake taken off
// a stereo recording as two wide beds, left and right channel
const wide = (o) => [{ ...o, channel: 0, bed: true, az: -(o.spread || 75), name: (o.name || o.rec) + ' left' }, { ...o, channel: 1, bed: true, az: o.spread || 75, name: (o.name || o.rec) + ' right' }];
const quiet = (d) => wide({ rec: '544119', name: 'quiet sea', from: 20.4, to: 41, at: -0.3, hp: 45, level: -24 + d, fadeIn: .3, fadeOut: .3 }); // sits far underneath, the same in A and B
const live = (list, re, d = 0) => C.pick(list, re).map(s => ({ ...s, db: (s.db || 0) + d, live: true }));
const straight = { bed: true };
const B = {
  sea: () => [...wide({ rec: '544119', from: 18.6, to: 41, at: -1.3, hp: 40, level: -23, gainAt: (t) => .75 + .25 * shelter(t) }),
    ...wide({ rec: '426075', name: 'far roar', from: 52, to: 74.5, at: -1, hp: 35, lp: 1500, level: -26, spread: 140, gainAt: (t) => (.45 + .75 * swell(t - 2)) * (.4 + .6 * shelter(t)) }),
    { rec: '42798', name: 'deep rumble', from: 40, to: 62, at: -.5, hp: 26, lp: 85, level: -30, bed: true, az: 180, gainAt: (t) => .4 + .8 * swell(t - 1) },
    { rec: '413326', name: 'foam passing left', from: 132.6, hit: 133.3, to: 137.2, at: .9, hp: 60, level: -24, fadeIn: .4, fadeOut: 1.2, path: [[0, -14, 0, -10], [5, -6, 0, 9]], noDelay: true },
    { rec: '413326', name: 'foam passing right', from: 140.2, hit: 141, to: 145.4, at: 9.6, hp: 60, level: -25, fadeIn: .6, fadeOut: 1.2, path: [[8, 18, 0, -12], [14.5, 9, 0, 14]], noDelay: true },
    { rec: '413326', name: 'foam behind', from: 90.5, hit: 92.5, to: 98, at: 14.6, hp: 60, level: -28, fadeIn: .8, fadeOut: 1.5, pos: [-12, 0, 16], noDelay: true },
    { rec: '435668', name: 'slop at the hull', from: 1, to: 22, at: 0, hp: 170, level: -31, pos: [-4.5, .4, -2], noDelay: true }],
  break: () => { const c = ev.crest, path = [[c.t, ...c.pos], [8, ...c.movesTo]]; return [
    { rec: '413326', name: 'crest rising and tearing', from: 125.65, to: 127.0, at: c.t, hp: 300, level: -22, fadeIn: .15, fadeOut: .25, path, gainAt: (t) => .25 + 1.1 * smooth(3, 3.9, t) },
    { rec: '413326', name: 'the fall', from: 118.05, hit: 118.12, to: 122.2, at: 3.9, hp: 32, level: -13, fadeOut: 1.6, gainAt: (t) => .12 + Math.exp(-Math.max(0, t - 4.1) / .9), path, mark: true },
    { rec: '376794', name: 'low body of the fall', from: 25.9, hit: 26.2, to: 28.8, at: 3.98, hp: 32, lp: 700, level: -20, gainAt: (t) => Math.exp(-Math.max(0, t - 4.2) / .8), fadeIn: .02, fadeOut: 1, path },
    { rec: '426075', name: 'second blow', from: 153.78, hit: 153.89, to: 156.3, at: 4.75, hp: 38, level: -23, fadeOut: .8, path },
    { rec: '11505', name: 'fizz', from: 57, to: 61.4, at: 4.3, hp: 900, level: -26, fadeIn: .5, fadeOut: 2.2, path },
    { rec: '384359', name: 'far crest 1', from: 27.5, hit: 27.82, to: 31, at: 7.4, hp: 50, level: -29, fadeOut: 1, pos: [55, 1, -60], far: true },
    { rec: '376794', name: 'far crest 2', from: 32.4, hit: 33, to: 36.6, at: 11.2, hp: 45, level: -30, fadeIn: .3, fadeOut: 1, pos: [-90, 1, 20], far: true },
    { rec: '426075', name: 'far crest 3', from: 158.9, hit: 159.05, to: 163, at: 14.6, hp: 45, level: -30, fadeOut: 1.5, pos: [38, 1, 52], far: true },
    { rec: '376794', name: 'far crest 4', from: 40.2, hit: 41.1, to: 43.8, at: 17.8, hp: 45, level: -32, fadeIn: .3, fadeOut: 1, pos: [-45, 1, -75], far: true }, ...quiet(-17)]; },
  hull: () => { const b = ev.bowSlam.t, d = ev.deckWater, s = ev.sideSlap, roll = (k) => (t) => t < 8.9 || t > 14.3 ? 0 : (.25 + Math.pow(.5 + .5 * Math.sin(P * (t - 8.9) / 5.1 + (k ? 0 : 2.4)), 1.5)) * smooth(8.9, 9.6, t) * smooth(14.3, 13, t) * Math.exp(-(t - 8.9) / 4); return [
    { rec: '205615', name: 'steel boom of the slam', from: 0, to: 4.5, at: b, hp: 28, level: -13, rate: .9, fadeIn: .002, fadeOut: 2, pos: [0, 1.5, -7], via: 'steel', noDelay: true, gainAt: (t) => Math.exp(-(t - b) / 1.1) }, ...live(C.hull(), /slam in the steel/, -2),
    { rec: '384360', name: 'thump and splash at the bow', from: 9.935, hit: 9.94, to: 10.42, at: b, hp: 34, level: -15, fadeOut: .2, pos: [0, 2.5, -8], noDelay: true, mark: true },
    { rec: '384360', name: 'spray from the bow', from: 10.62, to: 12.2, at: b + .1, hp: 60, level: -19, fadeIn: .12, fadeOut: .7, pos: [0, 2.5, -8], noDelay: true },
    { rec: '226381', name: 'thrown water', from: .01, hit: .02, to: 1.5, at: b + .02, hp: 110, rate: .72, level: -17, fadeOut: .5, pos: [0, 2.5, -9], noDelay: true },
    { rec: '384359', name: 'sheet of water on deck', from: 40.055, hit: 40.06, to: 43.6, at: d.t, hp: 45, level: -16, fadeOut: 1.8, gainAt: (t) => Math.exp(-Math.max(0, t - d.t - .3) / 1.1), path: [[d.t, ...d.pos], [d.t + 1, .8, 2, -1], [d.t + 3.4, -.8, 2, 6]], noDelay: true, mark: true },
    { rec: '226381', name: 'splash on deck', from: .05, to: 1.3, at: d.t, hp: 110, rate: .9, level: -19, fadeOut: .4, pos: [1.5, 2, -3], noDelay: true },
    ...[0, 1].map(k => ({ rec: '381418', name: 'freeing port ' + k, from: k ? 30 : 4, to: k ? 35.6 : 9.6, at: 8.85, hp: 140, level: -24, fadeIn: .1, fadeOut: .8, gainAt: roll(k), pos: [k ? 3.6 : -3.6, 1.6, k ? 2 : -1], noDelay: true })),
    { rec: '11505', name: 'water running aft', from: 69, to: 74, at: 9, hp: 260, level: -25, fadeIn: .5, fadeOut: 2, path: [[9, 0, 2, -3], [13.5, 0, 2, 8]], noDelay: true }, ...live(C.hull(), /^drips/),
    { rec: '435668', name: 'side slap', from: 31.555, hit: 31.56, to: 33.2, at: s.t, hp: 45, level: -15, fadeOut: .8, pos: s.pos, noDelay: true, mark: true },
    ...live(C.hull(), /side slap steel/, 1), ...quiet(-13)]; },
  cliff: (close) => { const c = ev.cliffHit, k = close ? 90 / 350 : 1, p = c.pos.map(v => v * k), up = [p[0], p[1] + 14, p[2]], foot = [p[0] * .99, 1, p[2] * 1.04]; return [
    { rec: '384359', name: 'crack on the rock', from: 75.775, hit: 75.78, to: 76.17, at: c.t, hp: 40, level: -15, fadeOut: .12, pos: p, far: true, echo: 1 },
    { rec: '193783', name: 'boom in the tunnel', from: 17.875, hit: 17.88, to: 22, at: c.t, hp: 24, level: -13, fadeIn: .01, fadeOut: 1.8, pos: p, far: true, echo: .6, mark: true }, ...live(C.cliff(close), /thump and crack/, -5),
    { rec: '376794', name: 'wave bursting', from: 45.675, hit: 45.68, to: 49.4, at: c.t + .03, hp: 32, level: -14, fadeIn: .1, fadeOut: 1.6, pos: up, far: true, echo: .4 },
    { rec: '413326', name: 'spray falling', from: 6, to: 9.8, at: c.t + 1.2, hp: 700, level: -27, fadeIn: .8, fadeOut: 1.8, pos: up, far: true, echo: .3 },
    { rec: '11505', name: 'water pouring back', from: 106.3, to: 113.2, at: c.t + 1.3, hp: 130, level: -22, fadeIn: 1.2, fadeOut: 3.2, pos: foot, far: true, echo: .4 },
    { rec: '449883', name: 'surge at the foot', from: 9, to: 31, at: 0, hp: 48, level: -29, fadeIn: .3, pos: foot, far: true, echo: .2, noDelay: true }]; },
  wind: () => [...wide({ rec: '876000', name: 'gusts', from: 4.4, to: 13.4, at: -.1, hp: 42, level: -21, fadeIn: .1, fadeOut: 1.8 }),
    ...wide({ rec: '876000', name: 'later gusts', from: 200.4, to: 213, at: 7.3, hp: 42, level: -22, fadeIn: 1.8, fadeOut: .6, gainAt: (t) => shelter(t) * (.55 + .45 * smooth(10, 14, t)) }),
    { rec: '463373', name: 'whistle in the masts', from: 38.6, to: 59.5, at: -.2, hp: 260, level: -24, fadeIn: .2, pos: [-1.5, 9, -4], noDelay: true, gainAt: (t) => breeze(t) ** 3 },
    { rec: '360633', name: 'wires and rattle', from: 40, to: 61, at: -.2, hp: 90, level: -27, fadeIn: .2, pos: [2, 8, 2], noDelay: true, gainAt: (t) => breeze(t) ** 3 },
    { rec: '117610', name: 'howl at the wheelhouse', from: 13, to: 28, at: 1.6, hp: 110, level: -26, fadeIn: 1.2, fadeOut: 1.5, pos: [1.5, 5.5, 5], noDelay: true, gainAt: (t) => breeze(t) ** 3 },
    { rec: '451958', name: 'cloth flapping', from: 45, to: 66, at: -.2, hp: 90, level: -30, fadeIn: .2, pos: [1.8, 3.6, 5.5], noDelay: true, gainAt: (t) => breeze(t) ** 3 }, ...live(C.windG(), /^wire/, -4)],
  rain: () => { const on = (t) => Math.sqrt(rainRate(t)), sea = line([[7.5, 0], [10.5, .32], [12.4, .55], [14, .85], [16, 1], [21, 1]]); return [
    ...wide({ rec: '572429', name: 'rain on water', from: 188, to: 201, at: 7.6, hp: 400, level: -28, fadeOut: .3, gainAt: sea }),
    ...[0, 1].map(k => ({ rec: '693095', name: 'rain on metal ' + k, channel: k, from: 38, to: 47, at: 12.4, hp: 90, level: -24, fadeOut: .3, gainAt: on, pos: [k ? 2.6 : -2.6, 3, -1], noDelay: true, roof: true })),
    { rec: '866354', name: 'rain on glass', from: 19, to: 28, at: 12.6, hp: 120, level: -30, fadeOut: .3, gainAt: on, pos: [0, 5.5, 2.5], noDelay: true, roof: true },
    ...live(C.rain(), /rain on steel/, -5), ...live(C.rain(), /hood|run-off/), ...live(C.rain(), /rain on sea/, -8), ...quiet(-21)]; },
  boat: () => { const rate = (t) => rpm()[clamp(S(t), 0, rpm().length - 1)] / 1300, pull = (t) => .55 + .45 * load_(t); return [
    { rec: '35499', name: 'diesel', from: 5.0, to: 25.6, at: 0, rate, hp: 32, level: -22, pos: [.8, 7, 4.5], noDelay: true, gainAt: pull }, { rec: '74915', name: 'engine room', from: 3, to: 27, at: 0, rate, hp: 32, lp: 900, level: -25, pos: [.3, 1, 5], via: 'steel', noDelay: true, gainAt: pull },
    ...live(C.boat(), /propeller/), ...live(C.boat(), /exhaust/, -7), ...live(C.boat(), /hull groan/, -6),
    ...[[235.5, 238.1, 7.9, -23], [217.8, 219.3, 1.2, -31], [221, 222.8, 10.6, -29], [239, 241, 18.3, -27], [146.2, 147.4, 5.2, -32], [225, 226.2, 17.2, -29]].map(([a, b, t, l], i) => ({ rec: '269061', name: 'metal groan ' + i, from: a, to: b, at: t, hp: 150, level: l, fadeIn: .12, fadeOut: .35, pos: [i % 2 ? 1.5 : -1, 1.5, -3 + i], noDelay: true })),
    ...[[18.75, 19.7, 7.56, -24], [23.9, 24.9, 8.4, -29], [4.1, 5.0, 3.6, -33], [13.0, 13.8, 17.05, -28]].map(([a, b, t, l], i) => ({ rec: '61685', name: 'chain ' + i, from: a, to: b, at: t, hp: 420, level: l, fadeIn: .02, fadeOut: .35, pos: [-2.2, 3, -2.5], noDelay: true })),
    ...[[21.5, 22.9, 2.3, -30], [24.85, 25.75, 6.0, -32], [26.2, 27.6, 12.1, -31]].map(([a, b, t, l], i) => ({ rec: '145721', name: 'rope ' + i, from: a, to: b, at: t, hp: 420, level: l, fadeIn: .05, fadeOut: .2, pos: [-1.8, 4, 2.5], noDelay: true })),
    ...[[7.35, 9.1, 7.6, -24], [14.3, 15.2, 4.4, -34], [11.55, 12.5, 17.05, -27], [16.5, 17.3, 14.4, -31]].map(([a, b, t, l], i) => ({ rec: '438439', name: 'loose gear ' + i, from: a, to: b, at: t, hp: 130, level: l, fadeIn: .004, fadeOut: .4, pos: [2.4, 3, 3.5], noDelay: true })),
    { rec: '474897', name: 'wipers', from: 23.5, to: 30.6, at: 12.9, hp: 100, level: -34, fadeIn: .1, fadeOut: .4, pos: [.5, 5.6, 2.4], noDelay: true, roof: true }, ...quiet(-19)]; },
  light: () => [...wide({ rec: '117610', name: 'wind round the building', from: 14, to: 35.5, at: -.3, hp: 70, level: -25, fadeIn: .3, gainAt: (t) => .5 + .5 * breeze(t) }), ...live(C.light(), /motor/), { rec: '866354', name: 'rain on the lantern glass', from: 19, to: 28, at: 12.5, hp: 150, level: -29, fadeOut: .3, gainAt: (t) => Math.sqrt(rainRate(t)), pos: [0, 5, -2], noDelay: true, roof: true }],
  birds: (close) => [{ rec: '538016', name: 'gull single call', from: 13.8, to: 14.3, at: 1.4, hp: 250, level: -20, fadeIn: .02, fadeOut: .1, pos: [-8, 7.5, 6] },
    { rec: '538016', name: 'gull long call', from: 8.28, to: 12.8, at: 8.6, hp: 250, level: -17, fadeIn: .02, fadeOut: .2, path: [[8.6, 6, 8, 11], [13.2, 9, 7, 3]] },
    { rec: '623933', name: 'second gull, farther', from: .9, to: 5.5, at: 14.9, hp: 750, level: -26, fadeIn: .3, fadeOut: .5, path: [[14.9, 16, 9, 10], [19.6, 5, 12, 22]] }, ...live(C.birds(close), /fulmar/, -6), ...quiet(-23)],
  thunder: (start = 2) => [{ rec: '367702', name: 'near end of the roll', from: 3.4, hit: 3.72, to: 17.5, at: start + .35, hp: 20, lp: 260, level: -18, fadeIn: 1.1, fadeOut: 4, pos: [-5200, 1500, -6100], noDelay: true, echo: .3, mark: true },
    { rec: '367702', name: 'far end of the roll', from: 15.5, to: 34, at: start + 1.8, hp: 20, lp: 200, rate: .92, level: -25, fadeIn: 2, fadeOut: 5, pos: [5200, 1500, -5200], noDelay: true, echo: .3 }, ...live(C.thunder(start), /far roll/, -6), ...quiet(-28)],
};
const one = (o) => wide({ fadeIn: .05, fadeOut: .05, level: -20, at: 0, ...o });
const A = {
  sea: () => one({ rec: '544119', from: 18, to: 38.5 }), break: () => one({ rec: '413326', from: 114, hit: 118.12, to: 134.6, at: 3.98, notch: [122.4, 125.9, 4700, 2] }),
  hull: () => one({ rec: '435668', from: 15.9, hit: 23.48, to: 36.6, at: ev.bowSlam.t }), cliff: () => one({ rec: '376794', from: 34.7, hit: 45.72, to: 55.2, at: ev.cliffHit.t + 90 / 340, hp: 30 }),
  wind: () => one({ rec: '463373', from: 32.6, to: 53.2 }), rain: () => [...one({ rec: '693095', from: 34, to: 42.6, at: 12.4, gainAt: (t) => Math.sqrt(rainRate(t)) }), ...quiet(-19)],
  boat: () => one({ rec: '35499', from: 5.1, to: 25.5 }), light: () => one({ rec: '117610', from: 14, to: 35, hp: 55 }),
  birds: () => [{ rec: '538016', from: 8.28, to: 18.75, at: 4, level: -18, hp: 200, fadeIn: .02, fadeOut: .2, pos: [5, 7.5, 6], noDelay: true, name: 'gull' }, ...quiet(-21)], thunder: () => [...one({ rec: '367702', from: .1, to: 17.8, at: 2, fadeOut: 2.5, hp: 20 }), ...quiet(-26)],
};
export const plan = (g, opt, ...a) => (opt === 'a' ? A : B)[g](...a);
export const idsOf = (list) => [...new Set(list.filter(s => s.rec).map(s => s.rec))];
export function build(recs, list) { return list.map(s => s.rec ? fromRecordings(recs, [s])[0] : s); }
