// Options A and B: play cut pieces of recordings through the same placing code as option C.
import { SR, S, db, level, svf, clamp } from './dsp.js';
import { DUR } from './storm.js';
export async function decode(url) { const c = new OfflineAudioContext(1, SR, SR); return c.decodeAudioData(await (await fetch(url)).arrayBuffer()); }
/* recordings: { name: AudioBuffer }
   cuts: [{ rec, from, to (seconds in the recording), at (time in the 20 s storm), onset (seconds from the cut to its attack, optional),
            hit (time in the recording of the attack, read from the file in 20 ms steps; it then lands exactly at "at"),
            hp, lp (Hz), notch: [from, to, Hz, Q] (takes out a bird or beep in part of the cut), gainAt: function of storm time, rate may be a function of storm time,
            level (dB) or gain (dB), rate, fadeIn, fadeOut, loopTo (cross-faded repeat until this time, beds only), channel 0|1|'mix',
            pos | path | az+bed, far, echo, via, roof, noDelay, mark }]  */
export function fromRecordings(recordings, cuts) {
  return cuts.map((k, n) => {
    const a = recordings[k.rec]; if (!a) throw new Error('missing recording ' + k.rec); const from = k.from || 0, to = k.to ?? a.duration; if (to > a.duration + 1e-3) throw new Error('cut runs past the end of ' + k.rec);
    const ch = k.channel === undefined || k.channel === 'mix' ? [...Array(a.numberOfChannels).keys()] : [Math.min(k.channel, a.numberOfChannels - 1)], o0 = Math.round(from * SR), len = Math.floor((to - from) * SR), x = new Float32Array(len);
    for (const c of ch) { const d = a.getChannelData(c); for (let i = 0; i < len; i++) x[i] += (d[o0 + i] || 0) / ch.length; }
    let lead = k.onset || 0; if (k.hit !== undefined) lead = k.hit - from;
    let y = x; if (k.hp) y = svf(svf(y, k.hp, .54, 'hp'), k.hp, 1.31, 'hp'); if (k.lp) y = svf(svf(y, k.lp, .54, 'lp'), k.lp, 1.31, 'lp');
    if (k.notch) { const [t0, t1, f, Q] = k.notch, b = svf(y, f, Q, 'bp'), q = y.slice(); for (let i = 0; i < len; i++) { const t = from + i / SR, g = clamp(Math.min(t - t0, t1 - t) / .2, 0, 1); q[i] = y[i] - .95 * g * b[i]; } y = q; }
    const vary = typeof k.rate === 'function', t0 = k.at - (vary ? lead : lead / (k.rate || 1)); let out;
    if (vary) { out = new Float32Array(S(21.5)); let pos = 0, m = 0; for (; m < out.length && pos < len - 2; m++) { const j = pos | 0, u = pos - j; out[m] = y[j] * (1 - u) + y[j + 1] * u; pos += k.rate(t0 + m / SR); } out = out.slice(0, m); }
    else { const r = k.rate || 1, m = Math.floor(len / r) - 1; out = new Float32Array(m); for (let i = 0; i < m; i++) { const q = i * r, j = q | 0, u = q - j; out[i] = y[j] * (1 - u) + y[j + 1] * u; } }
    if (k.loopTo) { const one = out, m = one.length, X = S(k.cross ?? 1.5), T = S(k.loopTo - k.at); if (m < 2 * X) throw new Error('cut too short to repeat: ' + k.rec); out = new Float32Array(T); let at = 0, first = true; while (at < T) { for (let i = 0; i < m && at + i < T; i++) out[at + i] += one[i] * (first || i >= X ? 1 : Math.sin(Math.PI / 2 * i / X)) * (i < m - X ? 1 : Math.cos(Math.PI / 2 * (i - m + X) / X)); at += m - X; first = false; } }
    const fi = Math.max(1, S(k.fadeIn ?? 0.003)), fo = Math.max(1, S(k.fadeOut ?? 0.15)), n2 = out.length; for (let i = 0; i < fi && i < n2; i++) out[i] *= Math.sin(Math.PI / 2 * i / fi); for (let i = 0; i < fo && i < n2; i++) out[n2 - 1 - i] *= Math.sin(Math.PI / 2 * i / fo);
    if (k.level !== undefined) level(out, k.level); if (k.gainAt) { for (let i = 0; i < n2; i++) out[i] *= k.gainAt(t0 + i / SR); if (k.level !== undefined) level(out, k.level); }
    return { ...k, name: k.name || k.rec + ' ' + n, buf: out, db: k.gain || 0, t0 };
  });
}
