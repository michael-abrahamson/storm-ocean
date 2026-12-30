// The 20 second storm: wind, engine speed and sea as curves over time. Times come from design/sitting4-shared.json.
import { S, SR, fbm, rng, line, smooth, clamp } from './dsp.js';
export const DUR = 20, PRE = 2, N = S(DUR + 1), C = 340; // one spare second for tails
export const ev = {}; export function load(json) { for (const e of json.timeline) ev[e.event] = e; }
let W = null;
export function wind() { // metres a second at the boat
  if (W) return W; const r = rng(101), g = ev.gust, a = fbm(N, r, 0.12, 24), slow = fbm(N, rng(102), 0.12, 1);
  const base = line([[0, 26], [g.t, 26], [g.peak, g.speed], [5.2, 32], [g.end, 25.5], [9, 24], [11, 25], [ev.rainStart.t, 26], [14, 31], [15.5, 30], [18, 28], [18.8, 18], [20, 16.5]]);
  W = new Float32Array(N); for (let i = 0; i < N; i++) W[i] = Math.max(6, base(i / SR) * (1 + 0.10 * a[i] + 0.035 * slow[i])); return W;
}
export const shelter = line([[0, 1], [18, 1], [18.7, 0.38], [21, 0.35]]);       // trough: wave walls block the sea and wind
export const rainRate = line([[12.45, 0], [12.9, 0.10], [14, 0.32], [15, 0.7], [16, 1], [18.2, 1], [19, 0.8], [21, 0.8]]); // 1 = 25 mm an hour
let R = null; export function rpm() { if (R) return R; const f = fbm(N, rng(103), 0.15, 2), b = line([[0, 1300], [7.5, 1300], [7.75, 1245], [8.8, 1300], [ev.propRace.t, 1300], [14.75, 1690], [15.3, 1730], [ev.propRace.end, 1700], [15.85, 1190], [16.4, 1240], [17.6, 1300], [21, 1300]]); R = new Float32Array(N); for (let i = 0; i < N; i++) R[i] = b(i / SR) + 9 * f[i]; return R; }
export const load_ = line([[0, 1], [7.5, 1], [7.75, 1.25], [8.8, 1], [14.2, 1], [14.5, 0.35], [15.55, 0.35], [15.8, 1.5], [17, 1.05], [21, 1]]);
export const swell = (t) => 0.5 + 0.5 * Math.sin(2 * Math.PI * (t / 13 - 0.02)) * 0.8 + 0.2 * Math.sin(2 * Math.PI * t / 8.7 + 1); // 13 s waves with a second train
