// Lists every cut used by options A and B, for the credits and the size guess: work/cuts.json
import fs from 'node:fs'; const h = import.meta.dirname;
const { load } = await import('./storm.js'); load(JSON.parse(fs.readFileSync(h + '/../../sitting4-shared.json')));
const { plan } = await import('./real.js'); const o = {};
for (const g of ['sea', 'break', 'hull', 'cliff', 'wind', 'rain', 'boat', 'light', 'birds', 'thunder']) for (const k of 'ab') { const l = plan(g, k, g === 'thunder' ? 2 : true), seen = new Map(), live = []; for (const s of l) if (s.rec) { const q = `${s.rec}:${s.from}:${s.to}`; seen.set(q, { rec: s.rec, name: s.name || g, from: s.from, to: s.to }); } else live.push(s.name); o[`${g}-${k}`] = { cuts: [...seen.values()], live }; }
fs.writeFileSync(h + '/../work/cuts.json', JSON.stringify(o, null, 1)); for (const k in o) console.log(k, o[k].cuts.length, Math.round(o[k].cuts.reduce((p, c) => p + c.to - c.from, 0)) + ' s', [...new Set(o[k].cuts.map(c => c.rec))].join(' '), '| live:', o[k].live.join(', '));
