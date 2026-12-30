// Option C: every sound made from noise, bubbles and resonators. Each function returns "sources":
// { name, buf, t0 (when the buffer starts, at the source), pos or path (metres, boat axes), db (level at the listener on deck),
//   bed:true for sounds that come from all round, far:true for air absorption, via:'air'|'steel'|'ear'|'inside' , noDelay }
import { SR, S, rng, zeros, noise, fbm, svf, lp1, hp1, mul, add, level, ring, bubble, bubbles, modal, plate, lumps, lumpEnv, line, smooth, clamp, db, soften } from './dsp.js';
import { N, DUR, ev, wind, shelter, rainRate, rpm, load_, swell } from './storm.js';
const buf = () => new Float32Array(N), T = (i) => i / SR;
const colour = (n, r, lo, hi, tilt) => { const x = noise(n, r); hp1(x, lo); lp1(x, hi); if (tilt) lp1(x, tilt); return x; };

// A burst of torn-water noise whose colour moves from fc0 to fc1; env is a ready made curve
function torn(r, env, fc0, fc1, tau, Q = 0.5, tilt = 0) { const x = noise(env.length, r), rough = fbm(env.length, r, 6, 200, 0.12), y = svf(x, (i) => fc1 + (fc0 - fc1) * Math.exp(-i / SR / tau), Q, 'bp'); if (tilt) lp1(y, tilt); return mul(y, (i) => env[i] * Math.exp(0.55 * rough[i])); }

export function sea() {
  const o = [], r = rng(11), W = wind();
  for (const [k, az] of [[0, -60], [1, 60], [2, 180]]) { // deep rumble
    const m = fbm(N, r, 0.12, 6, 0.4), x = svf(svf(noise(N, r), (i) => 62 + 16 * m[i], 0.6, 'lp'), 24, 0.7, 'hp'); mul(x, (i) => Math.exp(0.65 * m[i]) * (0.35 + 0.9 * swell(T(i) - k * 1.7)) * (0.6 + 0.4 * shelter(T(i)))); o.push({ name: 'rumble' + k, buf: level(x, -24), bed: true, az }); }
  for (let k = 0; k < 6; k++) { // far roar: hundreds of crests breaking all round, big ones rare
    const x = buf(), rr = rng(200 + k); let t = -2;
    while (t < DUR) { t += rr.exp(0.62); const size = Math.pow(1 - rr() * 0.985, -0.75), d = clamp(0.5 * size * rr.r(0.7, 1.6), 0.4, 5), n = S(d * 2.2), e = new Float32Array(n), m = fbm(n, rr, 1.5, 48, 0.3), up = rr.r(0.12, 0.35) * d; for (let i = 0; i < n; i++) { const u = i / SR; e[i] = smooth(0, up, u) * Math.exp(-Math.max(0, u - up) / (d * 0.42)) * Math.exp(0.6 * m[i]) * smooth(n, n * 0.8, i); }
      add(x, torn(rr, e, 900 / Math.sqrt(size), 260 / Math.sqrt(size), d * 0.5, 0.45, rr.lr(900, 3500)), size * rr.ln(0.35), t); }
    mul(x, (i) => 0.35 + 0.65 * shelter(T(i))); o.push({ name: 'crests' + k, buf: level(x, -21 - (k % 3)), bed: true, az: -150 + 60 * k }); }
  for (let k = 0; k < 4; k++) { // foam hiss, thousands of small bubbles, follows the passing crests
    const rr = rng(300 + k), x = buf(), m = fbm(N, rr, 0.2, 3, 0.35), dens = (t) => 1500 * Math.exp(0.9 * m[clamp(S(t), 0, N - 1)]) * Math.pow(swell(t + k * 1.1), 1.5); bubbles(x, rr, 0, DUR + .9, dens, 0.00028, 0.0022, 1, 0.8);
    const h = mul(colour(N, rr, 1800, 4200, 6000), (i) => Math.exp(0.7 * m[i]) * swell(T(i) + k * 1.1)); level(x, -30); add(x, level(h, -35)); o.push({ name: 'foam' + k, buf: x, bed: true, az: -135 + 90 * k }); }
  for (let k = 0; k < 2; k++) { // water working along the hull: gulps and slops
    const rr = rng(330 + k), x = buf(), cl = fbm(N, rr, 0.5, 12, 0.25), sw = fbm(N, rr, 0.25, 4, 0.3); bubbles(x, rr, 0, DUR + .9, () => 420, 0.0014, 0.026, 1, 0.8, cl.map(v => v * 1.6 - 0.4));
    const w = torn(rr, Float32Array.from(sw, v => Math.exp(1.0 * v) * 0.5), 520, 520, 1, 0.5, 1500); level(x, -29); add(x, level(w, -29)); o.push({ name: 'slop' + k, buf: x, pos: [k ? 4.5 : -4.5, 0.3, k ? 3 : -2], noDelay: true }); }
  return o;
}

function breaker(seed, big, tear, fizz) { // buffer starts when the crest begins to tear
  const r = rng(seed), L = tear + fizz + 1, n = S(L), x = zeros(L), m = fbm(n, r, 3, 96, 0.22);
  const e = new Float32Array(n); for (let i = 0; i < n; i++) { const t = T(i); e[i] = (0.10 + 0.9 * Math.pow(clamp(t / tear, 0, 1), 1.6)) * smooth(0, 0.02, t) * Math.exp(0.8 * m[i]) * (t > tear ? Math.exp(-(t - tear) / 0.25) : 1); } add(x, torn(r, e, 3200, 1500, tear, 0.4), 2.0); // tearing
  const l = lumps(r, 60, 0.38), hit = lumpEnv(L - tear, l, 0.004, 0.09), h2 = hit.slice(); // the lip lands in many pieces
  add(x, torn(r, hit, 2200, 420, 0.35, 0.4), 2.6, tear);
  const deep = svf(svf(noise(h2.length, r), 95, 0.7, 'lp'), 28, 0.7, 'hp'), de = lumpEnv(L - tear, l.slice(0, 26), 0.012, 0.22); add(x, mul(deep, (i) => de[i]), 7 * big, tear);
  const roar = lumpEnv(L - tear, lumps(r, 25, 0.7), 0.05, 0.5); add(x, torn(r, roar, 900, 280, 1.2, 0.45, 2500), 1.7, tear); // tumbling roar
  const g = zeros(L), gl = fbm(n, r, 1, 16, 0.25); bubbles(g, r, tear, tear + 2.6, (t) => 900 * Math.exp(-(t - tear) / 0.9), 0.002, 0.034, 0.22, 0.8, gl); // big bubbles gulping
  bubbles(g, r, tear * 0.5, L - 0.6, (t) => 5200 * smooth(tear * 0.5, tear + 0.4, t) * Math.exp(-Math.max(0, t - tear - 0.4) / (fizz * 0.36)), 0.00026, 0.0016, 0.11, 0.85, gl.map(v => v * 1.3 + 0.6)); add(x, g);
  return soften(mul(x, (i) => smooth(n, n - S(0.6), i)), 3.2);
}
export function brk() {
  const c = ev.crest, o = [], b = breaker(21, 1, 0.9, 4.1);
  o.push({ name: 'main crest', buf: level(b, -13), t0: c.t, path: [[c.t, ...c.pos], [8, ...c.movesTo]], mark: true });
  // smaller far crests, part of the heavy sea: never the same twice
  [[0.2, 0.5, -70, -45, -33], [6.3, 0.7, 55, -60, -30], [9.4, 0.6, -90, 20, -31], [12.1, 0.8, 38, 52, -27], [14.9, 0.5, -45, -75, -29], [17.2, 0.4, 80, 10, -36]].forEach(([t, s, x, z, d], i) => o.push({ name: 'far crest ' + i, buf: level(breaker(40 + i, s, 0.5 + s * 0.4, 2 + s * 1.7), d), t0: t, pos: [x, 1, z], far: true }));
  return o;
}

const HULL = (r) => [[24, 1.3, 1.2], [37, 1.1, 1.6], [52, 0.9, 1.6], [66, 0.8, 1.2], ...plate(r, 72, 420, 26, 0.18, 0.6), ...plate(r, 450, 2200, 22, 0.05, 0.2).map(([f, t, g]) => [f, t, g * 0.4])];
function slam(seed, force, sec) { // returns {steel, water}
  const r = rng(seed), l = lumps(r, 9 + force * 14 | 0, 0.11 * force + 0.03, 1), n = S(sec); l[0][1] = 1.7; const press = lumpEnv(sec, l, 0.0025, 0.016 + 0.02 * force); // blows on the plates
  const ex = zeros(sec), nn = noise(n, r); for (let i = 0; i < n; i++) ex[i] = press[i] * (0.5 + 0.8 * nn[i]); svf(ex, (i) => 260 + 1800 * Math.exp(-i / SR / 0.05), 0.6, 'lp', ex);
  const steel = modal(ex, HULL(r)); const thump = lumpEnv(sec, l.slice(0, 7), 0.005, 0.17 * (0.6 + force)); const th = svf(noise(n, r), 150, 0.8, 'lp'); for (let i = 0; i < n; i++) steel[i] = steel[i] * 0.4 + thump[i] * (th[i] * 5 + Math.sin(2 * Math.PI * (34 * T(i) + 1.6 * (1 - Math.exp(-T(i) / 0.05)))) * 0.22) * force;
  const wa = zeros(sec); add(wa, torn(r, lumpEnv(sec, l, 0.0015, 0.05), 4200, 600, 0.12, 0.4), 1.6); add(wa, torn(r, lumpEnv(sec, lumps(r, 30, 0.3 * force + 0.06), 0.02, 0.18), 1500, 500, 0.5, 0.45), 1.0 * force);
  const up = zeros(sec); bubbles(up, r, 0.12, sec - 0.3, (t) => 2600 * force * smooth(0.1, 0.5, t) * Math.exp(-t / (0.9 * force)), 0.0003, 0.0022, 0.10, 0.9, fbm(n, r, 2, 24, 0.2)); add(wa, up); // thrown spray falling back
  return { steel: soften(steel, 3), water: soften(wa, 3) };
}
export function hull() {
  const o = [], r = rng(31), b = ev.bowSlam, s = slam(32, 1, 3.2);
  o.push({ name: 'slam in the steel', buf: level(s.steel, -9), t0: b.t, pos: [0, 1.5, -7], via: 'steel', noDelay: true, mark: true }, { name: 'slam water', buf: level(s.water, -16), t0: b.t, pos: [0, 2.5, -11.5] });
  const d = ev.deckWater, L = 6.6, n = S(L), x = zeros(L); // the sheet lands in lumps and runs aft
  const l = lumps(r, 42, 0.26); l[0][1] = 2.2; add(x, torn(r, lumpEnv(L, l, 0.002, 0.045), 2600, 700, 0.6, 0.4), 2.2);
  const plateHit = lumpEnv(L, l.slice(0, 24), 0.002, 0.012), pn = noise(n, r); add(x, modal(mul(pn, (i) => plateHit[i]), plate(r, 90, 900, 24, 0.08, 0.3)), 0.025);
  const run = fbm(n, r, 2, 64, 0.25), re = new Float32Array(n); for (let i = 0; i < n; i++) { const t = T(i); re[i] = smooth(0.05, 0.6, t) * Math.exp(-t / 1.5) * Math.exp(0.75 * run[i]); } add(x, torn(r, re, 1300, 520, 1.5, 0.4), 1.3);
  const cl = fbm(n, r, 1.5, 24, 0.2); bubbles(x, r, 0.1, L - 0.5, (t) => 2400 * Math.exp(-t / 1.5), 0.0006, 0.006, 0.2, 0.9, cl);
  o.push({ name: 'water on deck', buf: level(soften(mul(x, (i) => smooth(n, n - S(0.5), i)), 3), -18), t0: d.t, path: [[d.t, ...d.pos], [d.t + 1, 0.8, 2, -1], [d.t + 2.6, -0.8, 2, 5], [d.t + 5, 0, 2, 8]], noDelay: true, mark: true });
  for (const k of [0, 1]) { // freeing ports: gulping streams that follow the roll, done by 14 s
    const rr = rng(34 + k), y = zeros(6.8), m = y.length, c2 = fbm(m, rr, 1.2, 20, 0.2), roll = (t) => Math.pow(0.5 + 0.5 * Math.sin(2 * Math.PI * t / 5.1 + (k ? 0 : 2.4)), 1.5) * smooth(0, 0.7, t) * Math.exp(-t / 3.2) * smooth(5.6, 4.6, t); bubbles(y, rr, 0, 5.6, (t) => 1500 * roll(t), 0.0010, 0.022, 1, 0.9, c2.map(v => v + 0.2)); level(y, -24);
    const e = new Float32Array(m); for (let i = 0; i < m; i++) e[i] = roll(T(i)) * Math.exp(0.9 * c2[i]); add(y, level(torn(rr, e, 800, 800, 1, 0.45), -26)); o.push({ name: 'freeing port ' + k, buf: y, t0: d.t + 0.8, pos: [k ? 3.6 : -3.6, 1.6, k ? 2 : -1], noDelay: true }); }
  const dr = buf(), dp = plate(r, 700, 5200, 6, 0.02, 0.07); let t = 10.2; while (t < 20) { t += r.exp(0.26); const a = r.ln(0.7); for (const [f, t60, g] of dp) ring(dr, t, f * r.r(0.97, 1.03), t60 / 6.9, a * g * 0.5, r); if (r() < 0.6) bubble(dr, t + r.r(0.004, 0.03), r.lr(0.0012, 0.005), a * 1.2, r); } level(dr, -33); o.push({ name: 'drips', buf: dr, pos: [1.6, 3.8, 1.5], noDelay: true });
  const p = ev.sideSlap, q = slam(37, p.force, 2.2); o.push({ name: 'side slap steel', buf: level(q.steel, -17), t0: p.t, pos: [-3, 1.5, 0], via: 'steel', noDelay: true, mark: true }, { name: 'side slap water', buf: level(q.water, -18), t0: p.t, pos: p.pos, noDelay: true });
  return o;
}

export function cliff(close) { // close: listener 90 m from the rock
  const c = ev.cliffHit, r = rng(41), L = 8.4, n = S(L), o = [], P = close ? c.pos.map(v => v * 90 / 350) : c.pos, up = [P[0], P[1] + 14, P[2]], foot = [P[0] * 0.99, 1, P[2] * 1.04];
  const l = lumps(r, 16, 0.14), a = zeros(L); const pr = lumpEnv(L, l, 0.005, 0.2), dn = svf(svf(noise(n, r), (i) => 55 + 90 * Math.exp(-T(i) / 0.12), 0.8, 'lp'), 20, 0.7, 'hp'); for (let i = 0; i < n; i++) a[i] = pr[i] * dn[i] * 9;
  const cr = lumpEnv(L, [[0, 1], [0.021, 0.7], [0.055, 0.5], [0.31, 0.35], [0.37, 0.25]], 0.0008, 0.011), cn = noise(n, r), crack = svf(mul(cn, (i) => cr[i]), 3400, 0.6, 'lp'); add(a, crack, 2.6);
  add(a, modal(crack, [[19, 1.6, 5], [33, 1.3, 5], [52, 1.0, 4], [77, 0.8, 3], [104, 0.7, 2.4], [139, 0.5, 2], [186, 0.45, 1.4], [251, 0.35, 1], [338, 0.3, .7]]), 0.12); // air trapped in the cave
  add(a, torn(r, lumpEnv(L, lumps(r, 45, 0.5), 0.02, 0.3), 1500, 300, 0.6, 0.4, 3500), 2.0);
  o.push({ name: 'thump and crack', buf: level(soften(a, 3.5), -10), t0: c.t, pos: P, far: true, echo: 1, mark: true });
  const s = zeros(L), g = fbm(n, r, 1.5, 24, 0.25), se = new Float32Array(n); for (let i = 0; i < n; i++) { const t = T(i); se[i] = smooth(0.25, 1.5, t) * Math.exp(-Math.max(0, t - 1.5) / 1.0) * Math.exp(0.7 * g[i]); } add(s, torn(r, se, 2600, 1700, 1.5, 0.4), 0.8); // spray falls from 20 to 40 m up: 2 to 3 s
  { let t = 0.8; while (t < 5.5) { t += r.exp(0.0016 / Math.max(0.03, se[S(t)] / Math.exp(0.7 * g[S(t)]))); ring(s, t, r.lr(700, 6000), r.lr(0.0004, 0.003), 0.5 * r.ln(1.0), r); } } o.push({ name: 'spray falling', buf: level(s, -22), t0: c.t, pos: up, far: true, echo: .4 });
  const w = zeros(L), pm = fbm(n, r, 0.8, 32, 0.28), pe = new Float32Array(n); for (let i = 0; i < n; i++) { const t = T(i); pe[i] = smooth(0.9, 2.3, t) * Math.exp(-Math.max(0, t - 2.3) / 2.1) * smooth(8.2, 6.4, t) * Math.exp(0.8 * pm[i]); } add(w, torn(r, pe, 900, 420, 3, 0.4, 2600), 1.2); bubbles(w, r, 1, 7.6, (t) => 1300 * smooth(0.9, 2.3, t) * Math.exp(-Math.max(0, t - 2.3) / 2.2), 0.0015, 0.045, 0.35, 0.9, pm); o.push({ name: 'water pouring back', buf: level(w, -20), t0: c.t, pos: foot, far: true, echo: .5 });
  // the sea never stops at a cliff foot: small surges the rest of the time
  const bg = rng(43), y = buf(); let t = -1; while (t < DUR - 1) { t += 0.5 + Math.min(1.8, bg.exp(1.0)); if (t > c.t - 0.9 && t < c.t + 2) continue; const z = bg.lr(0.25, 1), d = 1 + 2 * z, m = S(d + 1), e = new Float32Array(m), f = fbm(m, bg, 1.5, 48, 0.25), u0 = bg.r(0.08, 0.4); for (let i = 0; i < m; i++) { const x = T(i); e[i] = smooth(0, u0, x) * Math.exp(-Math.max(0, x - u0) / (d * 0.35)) * Math.exp(0.75 * f[i]) * smooth(m, m * 0.85, i); } add(y, torn(bg, e, 1100, 330, d * 0.4, 0.4, 2600), z, t); }
  const lo = svf(noise(N, bg), 70, 0.6, 'lp'), lm = fbm(N, bg, 0.2, 5, 0.35); level(y, -28); add(y, level(mul(lo, (i) => Math.exp(0.6 * lm[i])), -29)); o.push({ name: 'surge at the foot', buf: y, pos: foot, far: true, echo: .4, noDelay: true });
  return o;
}

export function windG() {
  const o = [], W = wind();
  for (const k of [0, 1]) { // roar at each ear: slow, steep, never steady
    const r = rng(51 + k), a = fbm(N, r, 0.25, 32, 0.33), x = svf(svf(noise(N, r), (i) => 85 * W[i] / 26, 0.5, 'lp'), 22, 0.7, 'hp'); mul(x, (i) => (W[i] / 26) ** 2 * Math.exp(0.5 * a[i])); level(x, -23);
    const b = fbm(N, r, 0.5, 64, 0.2), y = svf(noise(N, r), (i) => 420 * (W[i] / 26) * Math.exp(0.35 * b[i]), 0.45, 'bp'); mul(y, (i) => (W[i] / 26) ** 3 * Math.exp(0.55 * b[i])); lp1(y, 3000); add(x, level(y, -27)); o.push({ name: 'air at ear ' + k, buf: x, bed: true, ear: k, az: k ? 80 : -80, via: 'ear' }); }
  for (const [k, az] of [[0, -50], [1, 40], [2, 150]]) { const r = rng(55 + k), b = fbm(N, r, 0.15, 24, 0.3), y = svf(noise(N, r), (i) => (300 + 90 * k) * (W[i] / 26) * Math.exp(0.3 * b[i]), 0.5, 'bp'); mul(y, (i) => (W[i] / 26) ** 3 * Math.exp(0.6 * b[i])); lp1(y, 2600); o.push({ name: 'gust ' + k, buf: level(y, -25 - k), bed: true, az }); }
  // wires sing at 0.2 x wind speed / thickness; each wire feels its own wind
  [[12, -1.5, 9, -4, -26], [16, 1.8, 9, -3, -27], [10, -2.6, 8, 3, -29], [20, 2.6, 7, 4, -27], [7, 0.4, 10, -6, -34], [14, -0.5, 11, 1, -29]].forEach(([mm, x, y, z, lev], k) => {
    const r = rng(60 + k), own = fbm(N, r, 0.3, 20, 0.33), on = fbm(N, r, 0.25, 12, 0.3), lag = S(0.03 * (z + 8)), out = buf(), base = r.r(38, 61), lean = r.r(0.86, 0.98);
    for (let s = 0; s < 3; s++) { const seg = fbm(N, r, 0.8, 30, 0.25), f = (i) => 0.2 * W[Math.max(0, i - lag)] * lean * (1 + 0.05 * own[i] + 0.035 * seg[i]) / (mm / 1000), y1 = svf(noise(N, r), f, (i) => 9 + 7 * Math.max(0, seg[i]), 'bp'), y2 = svf(noise(N, r), (i) => 2 * f(i), 8, 'bp'); // three stretches of the same wire
      for (let i = 0; i < N; i++) { const h = f(i) / base, q = h - Math.round(h), lock = 0.45 + 0.75 * Math.exp(-q * q * 40); out[i] += (y1[i] + 0.15 * y2[i]) * (W[i] / 26) ** 3 * lock * Math.exp(0.85 * on[i] + 0.35 * seg[i]); } }
    o.push({ name: 'wire ' + mm + ' mm', buf: level(out, lev), pos: [x, y, z], noDelay: true }); });
  { const r = rng(70), m = fbm(N, r, 0.3, 14, 0.25), m2 = fbm(N, r, 0.3, 14, 0.25), a = svf(noise(N, r), (i) => 172 * Math.pow(W[i] / 26, 0.7) * (1 + 0.04 * m2[i]), 5, 'bp'), b = svf(noise(N, r), (i) => 268 * Math.pow(W[i] / 26, 0.8) * (1 + 0.05 * m[i]), 5, 'bp'); const x = buf(); for (let i = 0; i < N; i++) { const u = Math.max(0, W[i] - 19) / 9; x[i] = u ** 2 * (a[i] * Math.exp(0.8 * m[i]) + 0.6 * b[i] * Math.exp(0.8 * m2[i])); } o.push({ name: 'howl at the wheelhouse', buf: level(x, -28), pos: [1.5, 5.5, 5], noDelay: true }); }
  { const r = rng(71), x = buf(), on = fbm(N, r, 0.3, 4, 0.2); let t = 0.05; while (t < DUR + .8) { const u = W[S(t)] / 26; t += (0.09 / u) * r.ln(0.4); const i = clamp(S(t), 0, N - 1), a = u ** 4 * Math.exp(1.0 * on[i]) * r.ln(0.5), n = S(0.05), e = lumpEnv(0.05, [[0, 1], [r.r(0.004, 0.012), r.r(0.2, 0.6)]], 0.0015, r.r(0.004, 0.011)), y = noise(n, r); mul(y, (j) => e[j]); svf(y, r.lr(350, 1500), 0.8, 'bp', y); add(x, y, a, t); } o.push({ name: 'flutter', buf: level(x, -32), pos: [1.8, 3.6, 5.5], noDelay: true }); }
  return o;
}

export function rain() {
  const o = [], gust = fbm(N, rng(80), 0.4, 12, 0.3), R = (t) => rainRate(t) * Math.exp(0.35 * gust[clamp(S(t), 0, N - 1)]);
  const front = line([[7.5, 0], [10.5, 0.10], [12.4, 0.35], [14, 0.8], [16, 1], [21, 1]]); // heard coming over the water from the port bow
  [[-50, 1], [-115, 0.6], [40, 0.6], [140, 0.55]].forEach(([az, g], k) => { const r = rng(81 + k), m = fbm(N, r, 0.3, 30, 0.25), e = k ? (t) => 0.75 * rainRate(t) : front; const x = noise(N, r); hp1(x, 700); lp1(x, 5200); mul(x, (i) => Math.sqrt(e(T(i))) * Math.exp(0.35 * m[i]) * (0.7 + 0.3 * shelter(T(i)))); const y = buf(); bubbles(y, r, 7.5, DUR + .9, (t) => 1800 * e(t), 0.0003, 0.0045, 1, 0.8); level(x, -27); add(x, level(y, -35)); mul(x, g); o.push({ name: 'rain on sea ' + k, buf: x, bed: true, az }); });
  // drops on steel around the listener. Few big ones first. Loudness follows drop weight x speed, so a few stand out
  for (let k = 0; k < 6; k++) { const r = rng(90 + k), x = buf(), pl = plate(r, 380, 6500, 10, 0.012, 0.07), an = Math.PI * 2 * (k + 0.4) / 6; let t = 12.5; while (t < DUR + .9) { t += r.exp(1 / (520 * Math.max(0.004, R(t)))); const D = 0.7 + r.exp(0.55) * (t < 13.5 ? 1.6 : 1), a = Math.min(12, D ** 3) * r.r(0.4, 1) * 0.2; ring(x, t, r.lr(1200, 9000) / Math.sqrt(D), r.r(0.00025, 0.0012), a, r); if (D > 1.4) for (let j = 0; j < 3; j++) { const [f, t60, g] = pl[r() * 10 | 0]; ring(x, t, f * r.r(0.98, 1.02), t60 / 6.9, a * g * 0.45, r); } if (r() < 0.06) bubble(x, t + 0.004, r.lr(0.0008, 0.0028), a * 0.8, r); }
    const w = noise(N, r); hp1(w, 900); lp1(w, 4200); const m = fbm(N, r, 1, 60, 0.2); mul(w, (i) => Math.sqrt(R(T(i))) * Math.exp(0.3 * m[i])); level(x, -27); add(x, level(w, -32)); o.push({ name: 'rain on steel ' + k, buf: x, pos: [2.6 * Math.sin(an), 3.0, -2.6 * Math.cos(an)], via: 'air', noDelay: true, roof: true }); }
  for (const k of [0, 1]) { const r = rng(100 + k), x = buf(); let t = 12.55; while (t < DUR + .9) { t += r.exp(1 / (150 * Math.max(0.004, R(t)))); const D = 0.7 + r.exp(0.55), a = Math.min(8, D ** 3) * r.r(0.3, 1); ring(x, t, r.lr(160, 900), r.r(0.0012, 0.004), a * 0.5, r); ring(x, t, r.lr(1500, 5000), 0.0004, a * 0.22, r); } o.push({ name: 'rain on the hood ' + k, buf: level(x, -31), pos: [k ? 1 : -1, 5, -0.2], via: 'ear', noDelay: true }); }
  { const r = rng(104), x = buf(), pl = plate(r, 1300, 7000, 9, 0.01, 0.035); let t = 12.6; while (t < DUR + .9) { t += r.exp(1 / (420 * Math.max(0.004, R(t)))); const D = 0.7 + r.exp(0.5), a = Math.min(8, D ** 3) * r.r(0.3, 1), [f, t60, g] = pl[r() * 9 | 0]; ring(x, t, f * r.r(.98, 1.02), t60 / 6.9, a * g, r); ring(x, t, r.lr(2500, 9000), 0.0003, a * .7, r); } o.push({ name: 'rain on glass', buf: level(x, -31), pos: [0, 5.5, 2.5], noDelay: true, roof: true }); }
  { const r = rng(105), x = buf(), m = fbm(N, r, 1, 20, 0.2); bubbles(x, r, 14.6, DUR + .9, (t) => 260 * smooth(14.6, 17.5, t), 0.0012, 0.008, 1, 0.8, m); o.push({ name: 'run-off', buf: level(x, -34), pos: [2.2, 3, 3], noDelay: true }); }
  return o;
}

export function boat() {
  const o = [], r = rng(110), P = rpm(), pulse = buf(), clat = buf(), cyl = [1, .78, 1.12, .9, 1.2, .74], late = cyl.map(() => 0.02 * r.g()); let ph = 0, k = 0;
  for (let i = 0; i < N; i++) { ph += P[i] / 60 * 3 / SR; if (ph >= k + 1 + late[k % 6]) { k++; const c = k % 6, a = cyl[c] * (1 + 0.13 * r.g()) * (0.5 + 0.5 * load_(T(i))), j = i + Math.round(r.g() * 0.00025 * SR); const d = S(0.022); for (let u = 0; u < d && j + u < N; u++) { const x = u / SR; pulse[Math.max(0, j + u)] += a * (x < 0.0012 ? x / 0.0012 : Math.exp(-(x - 0.0012) / 0.0024) - 0.25 * Math.exp(-(((x - 0.010) / 0.003) ** 2))); } const m = S(0.012); for (let u = 0; u < m && j + u < N; u++) clat[Math.max(0, j + u)] += a * r.g() * Math.exp(-u / SR / 0.0022); } }
  hp1(pulse, 14); const pipe = modal(pulse, [[43, .14, .5], [76, .10, .6], [118, .09, 1.3], [167, .07, 1.5], [236, .055, 1.4], [318, .045, 1.1], [455, .035, .9], [610, .028, .7], [890, .022, .45], [1240, .018, .3]]); const hiss = mul(svf(noise(N, r), 900, 0.5, 'bp'), (i) => Math.max(0, pulse[i]) * 0.8); add(pipe, hiss, 1.4); const carry = fbm(N, r, 0.2, 5, 0.35); mul(pipe, (i) => Math.exp(0.28 * carry[i]) * (0.8 + 0.4 * swell(T(i)))); o.push({ name: 'exhaust', buf: level(pipe, -23), pos: [0.8, 8, 4.5], noDelay: true });
  const block = modal(clat, plate(r, 260, 2600, 26, 0.02, 0.07)); add(block, svf(pulse, 190, 0.8, 'lp'), 3); const rough = fbm(N, r, 0.5, 20, 0.3); mul(block, (i) => 1 + 0.12 * rough[i]); lp1(block, 1400); o.push({ name: 'engine under the deck', buf: level(block, -25), pos: [0.3, 1, 5], via: 'steel', noDelay: true });
  { const x = buf(), n = noise(N, r); let q = 0; const wob = fbm(N, r, 0.3, 9, 0.3); for (let i = 0; i < N; i++) { q += P[i] / 60 / 6 * 4 / SR; const race = 1 - smooth(0.4, 0.95, load_(T(i))), b = 0.5 + 0.5 * Math.cos(2 * Math.PI * (q + 0.02 * wob[i])); x[i] = n[i] * (0.25 + (1 + 3 * race) * b ** (3 + 9 * race) * (1 + 0.4 * wob[i])); } // four blades, 14 beats a second
    const y = svf(x, (i) => 130 + 750 * (1 - smooth(0.4, 0.95, load_(T(i)))), 0.6, 'lp'); hp1(y, 22); o.push({ name: 'propeller', buf: level(y, -28), pos: ev.propRace.pos, via: 'steel', noDelay: true, mark: true });
    const sp = buf(); const m = fbm(N, r, 3, 40, 0.2); mul(add(sp, svf(noise(N, r), 1100, 0.45, 'bp')), (i) => (1 - smooth(0.4, 0.95, load_(T(i)))) * Math.exp(0.8 * m[i]) + 1.4 * Math.exp(-(((T(i) - 15.85) / 0.16) ** 2)) * Math.exp(0.6 * m[i])); o.push({ name: 'propeller thrash', buf: level(sp, -27), pos: [0, 0, 11], noDelay: true }); }
  { const x = buf(), modes = plate(r, 85, 1300, 24, 0.06, 0.28); for (const [t0, d, f0, f1, a] of [[1.1, .5, 88, 60, .3], [5.3, .7, 52, 74, .35], [7.9, 1.7, 47, 83, 1], [10.0, .6, 95, 70, .4], [13.4, .5, 60, 66, .3], [17.25, .8, 66, 49, .5], [18.9, .9, 58, 41, .5]]) { let t = t0; while (t < t0 + d) { const u = (t - t0) / d; t += r.ln(0.16) / (f0 + (f1 - f0) * u); if (r() < 0.12) t += r.r(0.01, 0.05); const j = S(t); if (j + 40 < N) { const e = a * Math.sin(Math.PI * clamp(u, 0, 1)) ** 0.7 * r.ln(0.45); for (let q = 0; q < 34; q++) x[j + q] += e * (q < 26 ? q / 26 : -(q - 26) / 8 + 1) * (1 + 0.3 * r.g()); } } } o.push({ name: 'hull groan', buf: level(modal(x, modes), -22), pos: [0, 1.5, -3], via: 'steel', noDelay: true }); }
  const clank = (x, t, a, m) => { for (const [f, t60, g] of m) if (r() < (m.length > 30 ? 0.13 : 0.6)) ring(x, t, f * r.r(0.94, 1.06), t60 / 6.9 * r.r(0.6, 1.1), a * g * r.r(0.2, 1), r, 0, 0.0002); };
  { const x = buf(), m = []; for (let i = 0; i < 70; i++) m.push([r.lr(900, 9500), r.lr(0.015, 0.12), r.ln(0.3)]); for (const [t0, d, n, a] of [[0.7, .5, 9, .3], [3.6, .7, 16, .4], [7.56, 1.3, 46, 1], [12.2, .4, 7, .3], [15.9, .5, 14, .4], [17.03, .7, 20, .6]]) for (let i = 0; i < n; i++) clank(x, t0 + r.exp(d / 2.2), a * r.ln(0.7), m); o.push({ name: 'chain', buf: level(x, -27), pos: [-2.2, 3, -2.5], noDelay: true });
    const y = buf(), m2 = plate(r, 240, 2600, 14, 0.04, 0.2); for (const [t0, d, n, a] of [[7.6, 1.0, 15, 1], [17.05, .5, 6, .5], [4.4, .3, 2, .25], [14.3, .4, 3, .3]]) for (let i = 0; i < n; i++) clank(y, t0 + r.exp(d / 2), a * r.ln(0.6), m2); o.push({ name: 'loose gear', buf: level(y, -25), pos: [2.4, 3, 3.5], noDelay: true, mark: true }); }
  { const x = buf(), m = plate(r, 280, 2100, 10, 0.02, 0.06); let t = 0.4; while (t < 19.8) { const d = r.r(0.25, 0.7), a = r.ln(0.5); let u = t; const f = r.r(24, 60), g = r.r(-.4, .6); while (u < t + d) { const q = (u - t) / d; u += r.ln(0.2) / (f * (1 + g * q)); ring(x, u, 1, 0.0001, 0, r); const j = S(u); if (j < N) x[j] += a * Math.sin(Math.PI * clamp(q, 0, 1)) * r.ln(0.4); } t += d + 0.5 + r.exp(1.6); } o.push({ name: 'rope creak', buf: level(modal(x, m), -28), pos: [-1.8, 4, 2.5], noDelay: true }); }
  { const x = buf(); let t = 12.9, s = 1; while (t < 19.5) { const d = 0.62 * r.r(0.95, 1.08), n = S(d), e = new Float32Array(n); for (let i = 0; i < n; i++) e[i] = Math.sin(Math.PI * i / n) ** 1.3; add(x, torn(r, e, s > 0 ? 1500 : 1900, s > 0 ? 2300 : 1300, 0.3, 1.2), 1, t); const th = noise(S(.06), r); mul(th, (i) => Math.exp(-i / SR / 0.008)); svf(th, 240, 1, 'lp', th); add(x, th, 5, t + d); t += d + r.r(0.03, 0.09); s = -s; } o.push({ name: 'wipers', buf: level(x, -34), pos: [0.5, 5.6, 2.4], noDelay: true, roof: true }); }
  return o;
}

export function light() { // in the lantern room. Galley Head has a drive without gears and never had a fog signal
  const o = [], r = rng(120), w = fbm(N, r, 0.2, 6, 0.4), a = buf();
  for (const [f, g] of [[50, .35], [100, 1], [150, .2], [200, .4], [300, .2], [400, .1], [600, .04]]) { let p = r() * 6; const m = fbm(N, r, 0.3, 5, 0.4); for (let i = 0; i < N; i++) { p += 2 * Math.PI * f * (1 + 0.0004 * w[i]) / SR; a[i] += g * (1 + 0.2 * m[i]) * Math.sin(p); } } level(a, -32);
  const rm = fbm(N, r, 1, 40, 0.2), rn = svf(noise(N, r), 230, 0.8, 'bp'); for (let i = 0; i < N; i++) rn[i] *= Math.exp(0.5 * rm[i]) * (1 + 0.45 * Math.sin(2 * Math.PI * T(i) / 5)); add(a, level(rn, -34)); o.push({ name: 'motor hum and turning lens', buf: a, pos: [0.5, 4, -1.4], echo: .4, noDelay: true }); // the lens speed is a guess
  const W = wind(), wm = fbm(N, r, 0.3, 12, 0.3); for (const k of [0, 1]) { const x = svf(noise(N, r), (i) => 240 * W[i] / 26, 0.5, 'bp'); mul(x, (i) => (W[i] / 26) ** 3 * Math.exp(0.6 * wm[i])); lp1(x, 900); o.push({ name: 'wind outside ' + k, buf: level(x, -28 - k), bed: true, az: k ? 70 : -70 }); }
  { const q = noise(N, r), g = fbm(N, r, 1, 40, .2); hp1(q, 900); lp1(q, 3800); mul(q, (i) => Math.sqrt(rainRate(T(i))) * Math.exp(.4 * g[i])); o.push({ name: 'rain on the lantern glass', buf: level(q, -31), pos: [0, 5, -2], noDelay: true, roof: true }); }
  return o;
}

export function birds(close) {
  const o = [], r = rng(130);
  // Pitches and timing read by eye from the sonograms at fssbirding.org.uk (fulmar and herring gull)
  const gnote = (x, t, d, f0, f1, a, sub) => { const n = S(d), j = fbm(n, r, 20, 160, 0.3); let p = 0; for (let i = 0; i < n && S(t) + i < x.length; i++) { const u = i / n, f = (f0 + (f1 - f0) * u ** 1.4 + 180 * Math.sin(Math.PI * Math.min(1, u * 2.2)) * (u < .45 ? 1 : 0)) * (1 + 0.012 * j[i]); p += 2 * Math.PI * f / SR; const e = smooth(0, .12, u) * smooth(1, .55, u) * (1 + 0.25 * j[i]); let y = 0; for (let h = 1; h <= 7; h++) { const ff = f * h; if (ff > 15000) break; y += [0, 1, .85, .5, .2, .13, .07, .05][h] * Math.sin(h * p + h * h) + sub * (h < 5 ? .4 : .1) * Math.sin((h - .5) * p + h); } x[S(t) + i] += a * e * (Math.tanh(1.3 * y) + 0.10 * r.g() * (0.5 + 0.5 * Math.abs(y))); } };
  const g = buf(); // herring gull: two single calls, one short long-call, one mew
  gnote(g, 1.4, .24, 1150, 780, .7, .5); gnote(g, 2.05, .2, 1180, 820, .5, .5);
  { let t = 8.9; for (let i = 0; i < 9; i++) { gnote(g, t, r.r(.12, .155), 1420 * r.r(.97, 1.03) - 12 * i, 1130 * r.r(.97, 1.03), (.55 + .45 * Math.min(1, i / 3)) * r.r(.8, 1.05), r.r(.15, .5)); t += .305 * r.r(.95, 1.06); } }
  { const t = 16.6, n = S(.95), j = fbm(n, r, 4, 90, .3); let p = 0; for (let i = 0; i < n; i++) { const u = i / n, f = 400 * (1 + .16 * Math.sin(Math.PI * u) + .012 * j[i]); p += 2 * Math.PI * f / SR; let y = 0; for (let h = 1; h <= 14; h++) y += Math.exp(-(((h * f - 1250) / 800) ** 2)) * Math.sin(h * p + h * h * .7); g[S(t) + i] += .4 * smooth(0, .15, u) * smooth(1, .7, u) * (Math.tanh(y) + .06 * r.g()) * (1 + .15 * j[i]); } }
  o.push({ name: 'herring gull', buf: level(svf(g, 350, .7, 'hp'), -15), path: [[0, -9, 8, 4], [3, -5, 7, 9], [8.5, 6, 8, 11], [12, 9, 7, 4], [16, 2, 8, 8], [20, -6, 9, 9]] });
  // fulmars: staccato rough notes, about 9 a second slowing to 3, strongest 1 to 2 kHz, with hoarse "craaark" bursts
  const birdsAt = close ? 4 : 1; for (let b = 0; b < birdsAt; b++) { const rr = rng(140 + b), x = buf(), fm = rr.r(1250, 1700), f2 = fm * rr.r(1.7, 2.1), pit = rr.r(95, 150);
    const hoarse = (t, d, a) => { const n = S(d), m = fbm(n, rr, 15, 120, .2), y = new Float32Array(n); let p = 0; for (let i = 0; i < n; i++) { const u = i / n; p += pit * (1 + .12 * Math.sin(3 * u) + .1 * m[i]) / SR; const s = p - Math.floor(p); y[i] = (Math.exp(-s * 7) * 1.5 + .5 * rr.g()) * smooth(0, .12, u) * smooth(1, .7, u) * Math.exp(.35 * m[i]); } const z = svf(y, fm, 3, 'bp'); add(z, svf(y, f2, 3.5, 'bp'), .55); add(z, svf(y, 6100, 5, 'bp'), .16); add(z, svf(y, 780, 2, 'bp'), .4); add(x, z, a, t); };
    const start = [[3.2], [6.0, 17.9], [12.2], [13.6]][b]; for (const s of start) { let t = s; for (let i = 0; i < 3 + rr() * 3; i++) { const d = rr() < .4 ? rr.r(.26, .42) : rr.r(.05, .1); hoarse(t, d, rr.r(.6, 1)); t += d + rr.r(.07, .2); } let gap = .105; const n = 12 + rr() * 16 | 0; for (let i = 0; i < n && t < 19.7; i++) { hoarse(t, .05 * rr.r(.8, 1.3), .8 * rr.r(.6, 1.1) * (1 - .5 * i / n)); t += gap * rr.r(.92, 1.1); gap *= 1.045; } }
    o.push({ name: 'fulmar ' + b, buf: level(x, close ? -23 - b * 2 : -60), pos: close ? [-30 + b * 7, 14 + 6 * (b % 2), -30 - b * 4] : ev.cliffHit.pos, far: !close, echo: .35, noDelay: true }); }
  return o;
}

export function thunder(start) { // sound from every metre of a crooked 6 km channel arrives at its own time
  const r = rng(150), L = 17, x = zeros(L), C = 340; let p = [-5200, 0, -6100], d = [.15, 1, .1]; const seg = [], step = 13; let z = 0;
  const walk = (p, d, n, w) => { p = p.slice(); d = d.slice(); for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) d[k] += .33 * r.g(); if (p[1] > 3300) { d[1] = d[1] * .5 - (p[1] - 3600) * 3e-4; d[0] -= .24; d[2] -= .28; } else d[1] += .06; const m = Math.hypot(...d); d = d.map(v => v / m); if (p[1] < 60 && d[1] < 0) d[1] *= -1; p = p.map((v, k) => v + step * d[k]); seg.push([p, d, w]); if (w === 1 && r() < .012) walk(p, [r.g(), r.g() * .6, r.g()], 30 + r() * 120 | 0, .4); } }; walk(p, d, 1350, 1);
  const R0 = Math.min(...seg.map(s => Math.hypot(...s[0]))); for (const [q, dir, w] of seg) { const R = Math.hypot(...q), across = Math.max(0, 1 - Math.abs(q.reduce((s, v, k) => s + v * dir[k], 0) / R)), t = (R - R0) / C + .15, a = w * (0.12 + across ** 1.5) * (R0 / R) * r.ln(.45), len = S(r.lr(.007, .02)), i0 = S(t); for (let i = 0; i < len && i0 + i < x.length; i++) x[i0 + i] += a * (1 - 2 * i / len); } // one N shaped pulse per piece
  const e = new Float32Array(x.length); const re = noise(S(1.8), r); mul(re, (i) => Math.exp(-T(i) / .5)); // clouds and ground smear it
  const y = zeros(L); for (let k = 0; k < 90; k++) add(y, x, .16 * r.g() * Math.exp(-k / 38), r.r(0, 1.6) * k / 60); add(y, x); svf(y, 115, .55, 'lp', y); lp1(y, 200); svf(y, 17, .7, 'hp', y); mul(y, (i) => smooth(0, .3, T(i)) * smooth(L, L - 3.5, T(i)));
  return [{ name: 'far roll', buf: level(soften(y, 3), -18), t0: start, pos: [-5200, 1500, -6100], noDelay: true, echo: .3, mark: true }];
}
const under = (list, d) => list.map(s => ({ ...s, db: (s.db || 0) + d, under: true }));
export const pick = (list, re) => list.filter(s => re.test(s.name));
// What plays in each group clip. A quiet bit of sea or wind sits far underneath so no clip is ever dead silent
export const groups = {
  sea: () => sea(), break: () => [...brk(), ...under(pick(sea(), /rumble|crests/), -17)], hull: () => [...hull(), ...under(pick(sea(), /rumble|crests|slop/), -18)],
  cliff: () => cliff(true), wind: () => windG(), rain: () => [...rain(), ...under(pick(sea(), /rumble|crests/), -20)], boat: () => [...boat(), ...under(pick(windG(), /gust/), -16)],
  light: () => light(), birds: () => [...birds(true), ...under(pick(sea(), /rumble|crests/), -23), ...under(pick(windG(), /gust/), -23)], thunder: () => [...thunder(2), ...under(pick(sea(), /rumble|crests/), -28)]
};
