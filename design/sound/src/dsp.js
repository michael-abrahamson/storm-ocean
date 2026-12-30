// Sound building blocks. Everything is seeded, so a clip always comes out the same.
export const SR = 48000;
export function rng(seed) { // mulberry32 with a few helpers
  let a = seed >>> 0;
  const u = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  let spare = null;
  u.g = () => { if (spare !== null) { const s = spare; spare = null; return s; } let x, y, s; do { x = 2 * u() - 1; y = 2 * u() - 1; s = x * x + y * y; } while (s >= 1 || s === 0); const m = Math.sqrt(-2 * Math.log(s) / s); spare = y * m; return x * m; };
  u.r = (lo, hi) => lo + (hi - lo) * u();
  u.lr = (lo, hi) => lo * Math.pow(hi / lo, u());         // even on a log scale
  u.ln = (sigma) => Math.exp(sigma * u.g());              // lognormal around 1
  u.exp = (mean) => -mean * Math.log(1 - u());
  return u;
}
export const S = (t) => Math.round(t * SR);
export const zeros = (sec) => new Float32Array(S(sec));
export function noise(n, r) { const o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = r.g(); return o; }
export const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
export const smooth = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
export const db = (x) => Math.pow(10, x / 20);
// piecewise line [[t,v],...]
export function line(pts) { return (t) => { if (t <= pts[0][0]) return pts[0][1]; for (let i = 1; i < pts.length; i++) if (t <= pts[i][0]) { const [a, va] = pts[i - 1], [b, vb] = pts[i]; const u = (t - a) / (b - a); return va + (vb - va) * u * u * (3 - 2 * u); } return pts[pts.length - 1][1]; }; }

// Irregular movement at many time scales. PSD like turbulence: amplitude per octave ~ f^-h (h=1/3 is Kolmogorov). Unit variance.
export function fbm(n, r, lo, hi, h = 1 / 3) {
  const o = new Float32Array(n); let v = 0;
  for (let f = lo; f <= hi; f *= 2) {
    const w = Math.pow(f, -h), step = SR / (2 * f), m = Math.ceil(n / step) + 5, k = new Float32Array(m);
    for (let i = 0; i < m; i++) k[i] = r.g();
    const off = r();
    for (let i = 0; i < n; i++) { const p = i / step + off, j = p | 0, u = p - j, a = k[j], b = k[j + 1], c = k[j + 2], d = k[j + 3]; o[i] += w * (b + 0.5 * u * (c - a + u * (2 * a - 5 * b + 4 * c - d + u * (3 * (b - c) + d - a)))); }
    v += w * w * 0.8;
  }
  const g = 1 / Math.sqrt(v); for (let i = 0; i < n; i++) o[i] *= g; return o;
}
// State variable filter; f may be a number or function of sample index (updated every 16 samples)
export function svf(x, f, Q, mode = 'lp', out = new Float32Array(x.length)) {
  let a = 0, b = 0, g = 0, k = 1 / (typeof Q === 'number' ? Q : 1), a1 = 0, a2 = 0, a3 = 0; const fn = typeof f === 'function', qn = typeof Q === 'function';
  for (let i = 0; i < x.length; i++) {
    if (i === 0 || ((fn || qn) && (i & 15) === 0)) { if (qn) k = 1 / Q(i); g = Math.tan(Math.PI * clamp(fn ? f(i) : f, 5, SR * 0.45) / SR); a1 = 1 / (1 + g * (g + k)); a2 = g * a1; a3 = g * a2; }
    const v3 = x[i] - b, v1 = a1 * a + a2 * v3, v2 = b + a2 * a + a3 * v3; a = 2 * v1 - a; b = 2 * v2 - b;
    out[i] = mode === 'lp' ? v2 : mode === 'bp' ? k * v1 : x[i] - k * v1 - v2;
  }
  return out;
}
export function lp1(x, f, out = x) { const c = 1 - Math.exp(-2 * Math.PI * f / SR); let y = 0; for (let i = 0; i < x.length; i++) { y += c * (x[i] - y); out[i] = y; } return out; }
export function hp1(x, f, out = x) { const c = 1 - Math.exp(-2 * Math.PI * f / SR); let y = 0; for (let i = 0; i < x.length; i++) { y += c * (x[i] - y); out[i] = x[i] - y; } return out; }
export function mul(x, f) { if (typeof f === 'function') for (let i = 0; i < x.length; i++) x[i] *= f(i); else for (let i = 0; i < x.length; i++) x[i] *= f; return x; }
export function add(a, b, g = 1, at = 0) { const o = S(at), n = Math.min(b.length, a.length - o); for (let i = Math.max(0, -o); i < n; i++) a[o + i] += g * b[i]; return a; }
// Level by the loud part: rms of the loudest third of 50 ms blocks set to dB
export function level(x, d) { const B = 2400, e = []; for (let i = 0; i + B <= x.length; i += B) { let s = 0; for (let j = 0; j < B; j++) s += x[i + j] ** 2; e.push(s / B); } e.sort((a, b) => b - a); const k = Math.max(1, Math.ceil(e.filter(v => v > e[0] * 1e-4).length / 3)); let s = 0; for (let i = 0; i < k; i++) s += e[i]; const g = db(d) / Math.sqrt(s / k + 1e-30); return mul(x, g); }

// Round off rare spikes above k times the loud-part level, the way air and ears do. Keeps the limiter from squashing the clip
export function soften(x, k) { level(x, 0); for (let i = 0; i < x.length; i++) x[i] /= Math.sqrt(1 + (x[i] / k) ** 2); return x; }

// A damped ring: bubble, drop tick, steel ping. rise: pitch climbs (bubbles near the surface)
export function ring(out, t, f, tau, amp, r, rise = 0, attack = 0) {
  let i0 = Math.round(t * SR); if (i0 < 0 || i0 >= out.length) return;
  const n = Math.min(out.length - i0, Math.ceil(tau * 6 * SR)), d = Math.exp(-1 / (tau * SR)); let e = amp;
  if (rise === 0) { const w = 2 * Math.PI * f / SR, c = 2 * Math.cos(w); let y1 = 0, y0 = Math.sin(w); for (let i = 0; i < n; i++) { out[i0 + i] += e * y1 * (attack ? Math.min(1, i / (attack * SR)) : 1); const y2 = c * y0 - y1; y1 = y0; y0 = y2; e *= d; } }
  else { let ph = 0; for (let i = 0; i < n; i++) { out[i0 + i] += e * Math.sin(ph) * (attack ? Math.min(1, i / (attack * SR)) : 1); ph += 2 * Math.PI * f * (1 + rise * i / (tau * SR)) / SR; e *= d; } }
}
// One bubble of radius R metres: Minnaert pitch 3.26/R, damping after van den Doel 2005
export function bubble(out, t, R, amp, r) { const f = Math.min(3.26 / R, 16000), d = 0.13 / R + 0.0072 * Math.pow(R, -1.5); ring(out, t, f, 1 / d, amp, r, r() < 0.3 ? r.r(0.02, 0.12) : 0, 0.0002); }
// Many bubbles. density(t) per second; radii spread as a power law between R0 and R1; loudness heavy tailed
export function bubbles(out, r, t0, t1, density, R0, R1, gain = 1, tail = 0.9, clump = null) {
  let t = t0, max = 0; for (let x = t0; x < t1; x += 0.02) max = Math.max(max, density(x)); if (max <= 0) return out;
  while (t < t1) { t += r.exp(1 / max); if (r() * max > density(t)) continue; if (clump && clump[Math.min(clump.length - 1, S(t))] < r.g()) continue; const R = r.lr(R0, R1); bubble(out, t, R, gain * Math.pow(R / R1, 0.6) * (1.02 - Math.pow(R / R1, 1.5)) * 1.5 * r.ln(tail), r); }
  return out;
}
// Resonator bank: modes = [[Hz, seconds to fall 60 dB, gain],...], driven by x
export function modal(x, modes) {
  const o = new Float32Array(x.length);
  for (const [f, t60, g] of modes) { const R = Math.exp(-6.91 / (t60 * SR)), w = 2 * Math.PI * f / SR, a1 = 2 * R * Math.cos(w), a2 = -R * R, b = g * Math.sin(w); let y1 = 0, y2 = 0; for (let i = 0; i < x.length; i++) { let y = b * x[i] + a1 * y1 + a2 * y2; if (y < 1e-15 && y > -1e-15) y = 0; y2 = y1; y1 = y; o[i] += y; } }
  return o;
}
// Random steel panel modes; steelwork in water loses its ring quickly
export function plate(r, f0, f1, n, t60lo, t60hi) { const m = []; for (let i = 0; i < n; i++) { const f = r.lr(f0, f1); m.push([f, r.lr(t60lo, t60hi) * Math.pow(f0 / f, 0.35), r.ln(0.5) * Math.pow(f0 / f, 0.5)]); } return m; }
// Lumpy hit: a strong first blow and a trail of smaller ones. Returns [t, amp] list
export function lumps(r, n, spread, first = 1) { const l = [[0, first]]; for (let i = 1; i < n; i++) { const t = r.exp(spread); l.push([t, first * 0.75 * r.ln(0.6) * Math.exp(-t / (spread * 1.6))]); } return l; }
// Envelope from lumps: attack and decay in seconds
export function lumpEnv(sec, list, att, dec) { const o = zeros(sec); for (const [t, a] of list) { const i0 = S(t), n = Math.min(o.length - i0, S(dec * 7)); for (let i = 0; i < n; i++) { const x = i / SR; o[i0 + i] += a * (x < att ? x / att : Math.exp(-(x - att) / dec)); } } return o; }
export function fft(re, im) { const n = re.length; for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let len = 2; len <= n; len <<= 1) { const h = len >> 1, c = new Float64Array(h), s = new Float64Array(h); for (let k = 0; k < h; k++) { c[k] = Math.cos(-2 * Math.PI * k / len); s[k] = Math.sin(-2 * Math.PI * k / len); }
    for (let i = 0; i < n; i += len) for (let k = 0; k < h; k++) { const a = i + k, b = a + h, xr = re[b] * c[k] - im[b] * s[k], xi = re[b] * s[k] + im[b] * c[k]; re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi; } } }
