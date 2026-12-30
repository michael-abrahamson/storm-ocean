// Puts sources in space with Web Audio nodes: delay by distance, air absorption, echo, HRTF or simple panning.
import { SR, rng, db, clamp, line } from './dsp.js';
import { DUR, PRE, C } from './storm.js';
// ISO 9613-1 air absorption in dB per metre (8 C, 88 % damp, a guess for a December night)
export function airLoss(f, T = 281.15, h = 88) { const T0 = 293.15, T1 = 273.16, ps = Math.pow(10, -6.8346 * Math.pow(T1 / T, 1.261) + 4.6151), H = h * ps, fo = 24 + 4.04e4 * H * (0.02 + H) / (0.391 + H), fn = Math.pow(T / T0, -0.5) * (9 + 280 * H * Math.exp(-4.17 * (Math.pow(T / T0, -1 / 3) - 1))); return 8.686 * f * f * (1.84e-11 * Math.sqrt(T / T0) + Math.pow(T / T0, -2.5) * (0.01275 * Math.exp(-2239.1 / T) / (fo + f * f / fo) + 0.1068 * Math.exp(-3352 / T) / (fn + f * f / fn))); }
export function airCut(d) { let f = 200; while (f < 20000 && airLoss(f) * d < 6) f *= 1.03; return f; } // where the loss is 6 dB
const ears = { deck: { at: [0, 4.5, 0], turn: 0 }, outside: { at: [-14, 3, 24], turn: 30 }, wheelhouse: { at: [0, 5.4, 4.6], turn: 0 } };
function impulse(ctx, seed, len, decay, bright, early) { const b = ctx.createBuffer(2, Math.round(len * SR), SR); for (let c = 0; c < 2; c++) { const r = rng(seed + c), d = b.getChannelData(c); let y = 0; for (let i = 0; i < d.length; i++) { const t = i / SR, k = 1 - Math.exp(-2 * Math.PI * bright * Math.exp(-t / decay * .6) / SR); y += k * (r.g() - y); d[i] = y * Math.exp(-t / decay) * Math.min(1, t / (early ? .03 : .002)); } if (early) for (const [t, a] of early) { const i0 = Math.round((t + r.r(0, .006)) * SR); for (let i = 0; i < 500; i++) d[i0 + i] += a * r.g() * Math.exp(-i / 110) * .4; } let e = 0; for (const v of d) e += v * v; const g = 1 / Math.sqrt(e); for (let i = 0; i < d.length; i++) d[i] *= g; } return b; }
// opt: { placing:'stereo'|'3d'|'bed3d', listen:'deck'|'outside'|'wheelhouse', gain:(source)=>dB, master:(ctx,node)=>node, echo:number }
export async function render(sources, opt = {}) {
  const placing = opt.placing || 'bed3d', listen = opt.listen || 'deck', ear = ears[listen], ctx = new OfflineAudioContext(2, (DUR + PRE) * SR, SR), sum = ctx.createGain(), inside = listen === 'wheelhouse';
  let end = sum; if (opt.master) end = opt.master(ctx, sum); end.connect(ctx.destination);
  const cliffRoom = ctx.createConvolver(); cliffRoom.normalize = false; cliffRoom.buffer = impulse(ctx, 900, 2.6, .55, 2600, [[.05, .9], [.11, .7], [.19, .8], [.33, .5], [.52, .45], [.81, .3]]); const cr = ctx.createGain(); cr.gain.value = .5 * (opt.echo ?? 1); cliffRoom.connect(cr).connect(sum);
  let room = null; if (inside) { room = ctx.createConvolver(); room.normalize = false; room.buffer = impulse(ctx, 910, .5, .07, 2400); const g = ctx.createGain(); g.gain.value = .55; room.connect(g).connect(sum); }
  const turn = ear.turn * Math.PI / 180, rel = (p) => { const x = p[0] - ear.at[0], y = p[1] - ear.at[1], z = p[2] - ear.at[2]; return [x * Math.cos(turn) + z * Math.sin(turn), y, -x * Math.sin(turn) + z * Math.cos(turn)]; }, mag = (p) => Math.max(.7, Math.hypot(...p));
  const deckDist = (p) => Math.max(.7, Math.hypot(p[0], p[1] - 4.5, p[2]));
  for (const s of sources) {
    const extra = opt.gain ? opt.gain(s) : 0; if (extra === null) continue; if (s.optional && opt.mix) continue;
    const src = ctx.createBufferSource(), b = ctx.createBuffer(1, s.buf.length, SR); b.copyToChannel(s.buf, 0); src.buffer = b; const g = ctx.createGain(); let lev = db((s.db || 0) + extra); let node = src;
    const pts = s.path || (s.pos ? [[0, ...s.pos]] : null), flt = (type, f, q = .5, gg = 0) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = type === 'lowpass' || type === 'highpass' ? 20 * Math.log10(q) : q; n.gain.value = gg; node.connect(n); node = n; };
    if (s.far && pts) flt('lowpass', Math.min(20000, airCut(mag(rel(pts[0].slice(1))))), .5);
    if (listen === 'outside') { if (s.via === 'steel') { flt('lowpass', 500); lev *= db(-7); } if (s.roof) lev *= db(-8); }
    if (inside) { // doors shut: the walls stop high sounds most; the hull brings the low ones in
      if (s.via === 'ear') continue; if (s.via === 'steel') { flt('lowpass', 1300); lev *= db(1); } else if (s.roof) { flt('lowpass', 4500); lev *= db(-1); } else if (s.via !== 'inside') { flt('lowpass', 260, .5); flt('highshelf', 1500, .7, 8); lev *= db(-9); } }
    node.connect(g); g.gain.value = lev; node = g;
    const at = PRE + (s.t0 || 0), late = pts && (!s.noDelay || listen === 'outside');
    if (pts) { const D = ctx.createDelay(4); node.connect(D); node = D; const G = ctx.createGain(); node.connect(G); node = G;
      const ref = deckDist(pts[0].slice(1)), set = (param, f) => { param.value = f(pts[0].slice(1)); if (pts.length > 1) { const tt = pts.map(p => p[0]), n = Math.round((tt[tt.length - 1] - tt[0]) * 50), P = [1, 2, 3].map(k => line(pts.map(p => [p[0], p[k]]))), c = new Float32Array(n); for (let i = 0; i < n; i++) { const t = tt[0] + (tt[tt.length - 1] - tt[0]) * i / (n - 1); c[i] = f(P.map(q => q(t))); } param.setValueCurveAtTime(c, PRE + tt[0], tt[tt.length - 1] - tt[0]); } };
      set(D.delayTime, (p) => late ? mag(rel(p)) / C : 0); set(G.gain, (p) => s.far ? clamp(ref / mag(rel(p)), .2, 3) : Math.pow(clamp(ref / mag(rel(p)), .12, 4), .8));
      if (placing === 'stereo' || s.via === 'steel') { const p = ctx.createStereoPanner(), w = s.via === 'steel' ? .35 : .85; set(p.pan, (q) => { const v = rel(q); return w * v[0] / Math.max(1, Math.hypot(v[0], v[2])); }); node.connect(p); node = p; }
      else { const p = ctx.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'linear'; p.rolloffFactor = 0; [['positionX', 0], ['positionY', 1], ['positionZ', 2]].forEach(([k, i]) => set(p[k], (q) => rel(q)[i])); node.connect(p); node = p; } }
    else { const az = ((s.az || 0) - ear.turn) * Math.PI / 180; if (placing === '3d') { const p = ctx.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'linear'; p.rolloffFactor = 0; p.positionX.value = Math.sin(az); p.positionZ.value = -Math.cos(az); node.connect(p); node = p; }
      else if (placing === 'stereo') { const p = ctx.createStereoPanner(); p.pan.value = .5 * Math.sin(az); node.connect(p); node = p; }
      else { const p = ctx.createStereoPanner(); p.pan.value = clamp(1.25 * Math.sin(az), -.95, .95); node.connect(p); const w = ctx.createStereoPanner(), dl = ctx.createDelay(.1), q = ctx.createGain(); dl.delayTime.value = .011 + .013 * Math.abs(Math.cos(az * 1.7)); q.gain.value = .45; w.pan.value = -p.pan.value; node.connect(dl).connect(q).connect(w).connect(sum); node = p; } } // bed: a late, quieter copy on the other side wraps round the head
    node.connect(sum); if (room) node.connect(room); if (s.echo) { const e = ctx.createGain(); e.gain.value = s.echo; node.connect(e).connect(cliffRoom); }
    const start = at; if (start >= 0) src.start(start); else src.start(0, -start);
  }
  const r = await ctx.startRendering(); return [0, 1].map(c => r.getChannelData(c).slice(PRE * SR));
}
