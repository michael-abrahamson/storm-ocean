/** Noise that repeats without a seam. Made once, on the graphics card. */
const NOISE = /* wgsl */`
fn pcg(v0: vec3u) -> vec3u { var v = v0 * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> vec3u(16u); v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return v; }
fn h3(p: vec3i, per: i32, seed: u32) -> vec3f { let q = ((p % per) + per) % per; return vec3f(pcg(vec3u(q) + vec3u(seed * 71u, seed * 13u, seed * 37u))) / 4294967295.0; }
fn cells(x: vec3f, per: i32, seed: u32) -> f32 {
  let p = x * f32(per); let i = vec3i(floor(p)); let f = fract(p); var d = 9.0;
  for (var n = 0; n < 27; n++) { let o = vec3i(n % 3, (n / 3) % 3, n / 9) - 1; let r = vec3f(o) + h3(i + o, per, seed) - f; d = min(d, dot(r, r)); }
  return 1.0 - clamp(sqrt(d), 0.0, 1.0);
}
fn grad(p: vec3i, per: i32, seed: u32, f: vec3f) -> f32 { return dot(h3(p, per, seed) * 2.0 - 1.0, f); }
fn soft(x: vec3f, per: i32, seed: u32) -> f32 {
  let p = x * f32(per); let i = vec3i(floor(p)); let f = fract(p); let u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  let a = mix(grad(i, per, seed, f), grad(i + vec3i(1, 0, 0), per, seed, f - vec3f(1, 0, 0)), u.x);
  let b = mix(grad(i + vec3i(0, 1, 0), per, seed, f - vec3f(0, 1, 0)), grad(i + vec3i(1, 1, 0), per, seed, f - vec3f(1, 1, 0)), u.x);
  let c = mix(grad(i + vec3i(0, 0, 1), per, seed, f - vec3f(0, 0, 1)), grad(i + vec3i(1, 0, 1), per, seed, f - vec3f(1, 0, 1)), u.x);
  let d = mix(grad(i + vec3i(0, 1, 1), per, seed, f - vec3f(0, 1, 1)), grad(i + vec3i(1, 1, 1), per, seed, f - vec3f(1, 1, 1)), u.x);
  return mix(mix(a, b, u.y), mix(c, d, u.y), u.z);
}
fn softs(x: vec3f, per: i32, oct: i32, seed: u32) -> f32 { var s = 0.0; var a = 1.0; var n = 0.0; var p = per; for (var k = 0; k < oct; k++) { s += a * soft(x, p, seed + u32(k)); n += a; a *= 0.5; p *= 2; } return s / n; }
fn cellses(x: vec3f, per: i32, seed: u32) -> f32 { return cells(x, per, seed) * 0.625 + cells(x, per * 2, seed + 1u) * 0.25 + cells(x, per * 4, seed + 2u) * 0.125; }
`;

export const NOISE_3D = NOISE + /* wgsl */`
@group(0) @binding(0) var o: texture_storage_3d<rgba8unorm, write>;
@compute @workgroup_size(4, 4, 4) fn shapes(@builtin(global_invocation_id) id: vec3u) {
  let x = (vec3f(id) + 0.5) / vec3f(textureDimensions(o));
  let p = clamp(softs(x, 4, 5, 1u) * 1.1 + 0.5, 0.0, 1.0); let w = cellses(x, 4, 11u); let pw = w + p * (1.0 - w);
  let f = cellses(x, 8, 21u) - 1.0; let s = clamp((pw - f) / (1.0 - f), 0.0, 1.0);
  textureStore(o, id, vec4f(clamp((s - 0.45) / 0.5, 0.0, 1.0), clamp(softs(x, 4, 4, 41u) + 0.5, 0.0, 1.0), clamp(softs(x, 4, 4, 51u) + 0.5, 0.0, 1.0), 1.0));
}
@compute @workgroup_size(4, 4, 4) fn edges(@builtin(global_invocation_id) id: vec3u) {
  let x = (vec3f(id) + 0.5) / vec3f(textureDimensions(o));
  textureStore(o, id, vec4f(cellses(x, 4, 61u), cellses(x, 8, 71u), clamp(softs(x, 4, 4, 81u) + 0.5, 0.0, 1.0), 1.0));
}`;

export const NOISE_2D = NOISE + /* wgsl */`
@group(0) @binding(0) var o: texture_storage_2d<rgba8unorm, write>;
@compute @workgroup_size(8, 8) fn cover(@builtin(global_invocation_id) id: vec3u) {
  let x = vec3f((vec2f(id.xy) + 0.5) / vec2f(textureDimensions(o)), 0.37);
  textureStore(o, id.xy, vec4f(clamp(softs(x, 5, 5, 101u) * 1.6 + 0.5, 0.0, 1.0), clamp(softs(x, 7, 4, 111u) * 1.5 + 0.5, 0.0, 1.0), 0.0, 1.0));
}
@compute @workgroup_size(8, 8) fn high(@builtin(global_invocation_id) id: vec3u) {
  var x = vec3f((vec2f(id.xy) + 0.5) / vec2f(textureDimensions(o)), 0.71);
  x += vec3f(softs(x, 10, 4, 131u), softs(x, 10, 4, 141u), 0.0) * 0.02;
  let puffs = cells(vec3f(x.xy, 0.5 / 40.0), 40, 151u) * 0.6 + cells(vec3f(x.xy, 0.5 / 90.0), 90, 161u) * 0.4;
  let d = clamp((puffs * 0.55 + (softs(x, 24, 5, 171u) + 0.5) * 0.9 + (softs(x, 3, 5, 181u) * 1.7 + 0.5) * 0.95 - 1.12) * 1.35, 0.0, 1.0);
  textureStore(o, id.xy, vec4f(d, 0.0, 0.0, 1.0));
}`;

export const HALVE_3D = /* wgsl */`
@group(0) @binding(0) var s: texture_3d<f32>;
@group(0) @binding(1) var o: texture_storage_3d<rgba8unorm, write>;
@compute @workgroup_size(4, 4, 4) fn main(@builtin(global_invocation_id) id: vec3u) {
  let p = vec3i(id) * 2; var a = vec4f(0);
  for (var i = 0; i < 8; i++) { a += textureLoad(s, p + vec3i(i & 1, (i >> 1) & 1, i >> 2), 0); }
  textureStore(o, id, a / 8.0);
}`;
/** Halves a picture. `kind` is how the picture is stored. */
export const halve = (kind: string) => /* wgsl */`
@group(0) @binding(0) var s: texture_2d<f32>;
@group(0) @binding(1) var o: texture_storage_2d<${kind}, write>;
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let p = vec2i(id.xy) * 2;
  textureStore(o, id.xy, (textureLoad(s, p, 0) + textureLoad(s, p + vec2i(1, 0), 0) + textureLoad(s, p + vec2i(0, 1), 0) + textureLoad(s, p + vec2i(1, 1), 0)) * 0.25);
}`;

/** Metres of sea before the moonlight map repeats. */
export const SHADE_TILE = 24_000;

/** Numbers that describe the sky at one moment, in the order of the list in clouds.ts. */
const FIELD = /* wgsl */`
struct Sky {
  eye: vec4f,      // place, halo
  moon: vec4f,     // way, light at the rims
  shape: vec4f,    // base, thickness, scale, thickness of the cloud itself per metre
  look: vec4f,     // cover, ragged, steps, 1 for flat sheets
  scroll: vec4f,   // moved x, z, change of shape, shelf
  high: vec4f,     // moved x, z of the thin high cloud, moon gap x, z
  squall: vec4f,   // way it runs x, z, place of its front, length
  extra: vec4f,    // strength of the squall, strike x, y, z
  gap: vec4f,      // how far the moon gap opens, share of the new picture, dither, side of the squall
  before: vec4f,   // how far clouds moved past you since the last picture x, y, z, 0
};
@group(0) @binding(0) var<uniform> S: Sky;
@group(0) @binding(1) var<uniform> slice: vec4u;
@group(0) @binding(2) var wrap: sampler;
@group(0) @binding(3) var shapes: texture_3d<f32>;
@group(0) @binding(4) var edges: texture_3d<f32>;
@group(0) @binding(5) var covers: texture_2d<f32>;
@group(0) @binding(6) var highs: texture_2d<f32>;
@group(0) @binding(7) var o: texture_storage_2d<rgba16float, write>;
@group(0) @binding(8) var last: texture_2d<f32>;
const PI = 3.14159265; const EARTH = 6371000.0; const TILE = 36000.0;
fn pcg2(p: vec2u) -> u32 { var v = p * 1664525u + 1013904223u; v.x += v.y * 1664525u; v.y += v.x * 1664525u; v ^= v >> vec2u(16u); v.x += v.y * 1664525u; return v.x ^ (v.x >> 16u); }
fn sat(x: f32) -> f32 { return clamp(x, 0.0, 1.0); }
fn hg(c: f32, g: f32) -> f32 { return (1.0 - g * g) / (4.0 * PI * pow(max(1.0 + g * g - 2.0 * g * c, 1e-5), 1.5)); }
fn hit(alt: f32, sy: f32, ch: f32) -> f32 { let a = ch * ch / (2.0 * EARTH); let H = alt - S.eye.y; return 2.0 * H / (sy + sqrt(max(sy * sy + 4.0 * a * H, 0.0))); }

// The one cloud field. The sky, the moonlight on the sea and everything mirrored read this.
fn density(at: vec2f, alt: f32, lod: f32, full: bool) -> f32 {
  let ahead = dot(at, S.squall.xy) - S.squall.z;
  var inside = smoothstep(200.0, -300.0, ahead) * smoothstep(-S.squall.w - 1100.0, -S.squall.w - 200.0, ahead) * S.extra.x;
  let beside = smoothstep(-700.0, 700.0, at.y * S.squall.x - at.x * S.squall.y - S.gap.w); inside *= beside;
  let shelf = beside * exp(-pow((ahead + 60.0) / 420.0, 2.0)) * S.scroll.w * S.extra.x;
  let h = (alt + shelf * 260.0 - S.shape.x) / S.shape.y;
  if (h <= 0.0 || h >= 1.0) { return 0.0; }
  let size = S.shape.z;
  let q = (at - S.scroll.xy) / size - vec2f(0.7071) * h * 420.0;
  let w = textureSampleLevel(covers, wrap, q / TILE, 0.0);
  // The storm plan opens and closes the clouds round the line from you to the moon.
  let m = normalize(S.moon.xz + vec2f(1e-5)); let to = at - S.high.zw;
  let hole = exp(-pow(dot(to, vec2f(-m.y, m.x)) / 1500.0, 2.0) - pow(dot(to, m) / 3600.0, 2.0));
  let cov = sat(mix(mix(0.17, 0.66, S.look.x) + (w.r - 0.5) * 1.5 - S.gap.x * hole, 1.0, inside));
  let top = mix(0.38, 1.0, max(sat(w.g * 1.25 - 0.1), inside));
  let body = smoothstep(0.0, 0.16, h) * (1.0 - smoothstep(top * 0.45, top, h));
  let ev = S.scroll.z; let y = alt / size;
  let s = textureSampleLevel(shapes, wrap, vec3f(q.x + ev * 0.5, y * 1.25 - ev, q.y - ev * 0.35) / 3600.0, lod);
  let least = max(cov, 0.30); var d = sat((s.r * body - (1.0 - cov)) / least);
  if (d <= 0.0 || !full) { return d * (0.55 + 0.45 * h); }
  let c = (s.gb - 0.5) * 620.0 * (1.0 - h * 0.4);
  let t = textureSampleLevel(edges, wrap, vec3f(q.x + c.x, y - ev * 1.7, q.y + c.y) / 1125.0, lod);
  let n = sat((t.r * 0.5 + t.g * 0.5 - 0.27) * 2.3);
  var e = mix(n, 1.0 - n, sat(h * 3.5));
  if (d < 0.45 && lod < 1.5) { let f = textureSampleLevel(edges, wrap, vec3f(q.x + c.y, y - ev * 2.5, q.y + c.x) / 240.0, lod); e = sat(e + (f.r - 0.48) * 0.9); }
  d = sat((s.r * body - (1.0 - cov) - e * 0.73 * S.look.y) / least * 1.9);
  return d * (0.55 + 0.45 * h);
}
fn phase(c: f32, k: f32) -> f32 { let rim = S.moon.w / 0.7; return 0.09 * rim * min(hg(c, 0.955 * k), 9.0) + 0.6 * rim * hg(c, 0.76 * k) + 0.17 * hg(c, 0.20 * k); }
// Light that has bounced once, twice and three times inside the cloud.
fn light(tau: f32, c: f32) -> f32 { var L = 0.0; var a = 1.0; var b = 1.0; var k = 1.0; for (var i = 0; i < 3; i++) { L += a * exp(-tau * b) * phase(c, k); a *= 0.28; b *= 0.26; k *= 0.6; } return L; }
`;

/**
 * The whole sky as one picture. Red: share of moonlight. Green: share of the dark sky's own light. Blue: share of lightning.
 * Alpha: how much you see through to the stars and the moon.
 */
export const SKY = FIELD + /* wgsl */`
fn behind(d: vec3f) -> vec2f {
  let c = dot(d, S.moon.xyz);
  return vec2f(S.eye.w * (hg(c, 0.72) * 0.045 + hg(c, 0.93) * 0.02), 0.72 + 2.0 * exp(-max(d.y, 0.0) * 6.0));
}
var<private> middle: f32;
fn march(d: vec3f, back: vec2f, shift: f32) -> vec4f {
  middle = 4000.0; var way = 0.0; var sum = vec3f(0); var T = 1.0; let ch = length(d.xz); let y = max(d.y, 0.0);
  let begin = hit(S.shape.x - 260.0 * S.scroll.w * S.extra.x, y, ch); let upto = min(hit(S.shape.x + S.shape.y, y, ch), begin + 15000.0);
  if (begin > 60000.0) { return vec4f(0.0, 0.0, 0.0, 1.0); }
  let sheets = S.look.w > 0.5;
  let N = select(ceil(mix(S.look.z * 1.35, S.look.z, sat(y * 4.0))), 4.0, sheets); let dt = (upto - begin) / N; let toMoon = dot(d, S.moon.xyz);
  let lod = clamp(log2(max(begin * 0.003, dt * 0.15) / 28.0), 0.0, 3.0);
  for (var i = 0.0; i < N; i += 1.0) {
    let s = begin + (i + select(shift, 0.5, sheets)) * dt; let alt = S.eye.y + y * s + s * s * ch * ch / (2.0 * EARTH); let p = S.eye.xz + d.xz * s;
    if (density(p, alt, lod, false) <= 0.0) { continue; }
    let dn = density(p, alt, lod, true); if (dn <= 0.0) { continue; }
    var tau = 0.0; var l = 0.0; var ds = 45.0;
    for (var j = 0; j < 6; j++) { let ll = l + ds * 0.5; tau += density(p + S.moon.xz * ll, alt + S.moon.y * ll, lod + f32(j) * 0.4, j < 3) * select(0.7, 1.0, j < 3) * ds; l += ds; ds *= 1.75; }
    let h = sat((alt - S.shape.x) / S.shape.y);
    let clear = exp(-s / 30000.0);
    let strike = distance(vec3f(p.x, alt, p.y), S.extra.yzw);
    let flash = exp(-strike / 2600.0) / (1.0 + pow(strike / 900.0, 2.0));
    let part = vec3f(mix(back, vec2f(PI * light(tau * S.shape.w, toMoon), 0.13 + 0.5 * h), clear), flash);
    let a = exp(-dn * S.shape.w * dt);
    sum += T * part * (1.0 - a); way += T * (1.0 - a) * s; T *= a;
    if (T < 0.01) { T = 0.0; break; }
  }
  if (T < 0.98) { middle = way / (1.0 - T); }
  return vec4f(sum, T);
}
fn thin(d: vec3f) -> vec2f { // thin high cloud: light and see-through
  let ch = length(d.xz); let s = hit(5200.0, max(d.y, 0.02), ch); let q = (S.eye.xz + d.xz * s - S.high.xy) / 18000.0;
  let m = normalize(S.moon.xz + vec2f(1e-5)); let lod = clamp(log2(s * 0.003 / 17.0), 0.0, 6.0);
  let a = textureSampleLevel(highs, wrap, q, lod).r;
  let b = textureSampleLevel(highs, wrap, q + m * 0.0045, lod).r + textureSampleLevel(highs, wrap, q + m * 0.012, lod).r;
  let T = exp(-a * a * 1.5 * min(1.0 / max(d.y, 0.1), 4.0) * 0.42);
  return vec2f(PI * 0.62 * light(a * 0.7 + b * 1.1, dot(d, S.moon.xyz)) * exp(-s / 45000.0), T);
}
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id0: vec3u, @builtin(local_invocation_id) local: vec3u, @builtin(workgroup_id) group: vec3u) {
  // Rows are dealt out over the frames like cards, so every frame has the same work.
  let id = vec2u(id0.x, (group.y * slice.y + slice.x) * 8u + local.y);
  let n = vec2f(textureDimensions(o)); if (id.y >= u32(n.y)) { return; }
  let uv = (vec2f(id) + 0.5) / n; let a = (uv.x - 0.5) * 2.0 * PI; let e = uv.y * uv.y * PI * 0.5;
  let d = vec3f(sin(a) * cos(e), sin(e), cos(a) * cos(e));
  let back = behind(d); let hs = thin(d);
  let far = vec3f(mix(vec2f(hs.x, 0.6 * back.y), back, hs.y), 0.0);
  let shift = fract(f32(pcg2(id)) / 4294967296.0 + S.gap.z);
  let m = march(d, back, shift);
  var now = vec4f(m.rgb + m.a * far, m.a * hs.y);
  if (S.gap.y < 1.0) {
    // The same piece of cloud in the last picture. Each picture starts its steps in another place, and together they are smooth.
    let q = normalize(d * middle - S.before.xyz);
    let at = vec2f(atan2(q.x, q.z) / (2.0 * PI) + 0.5, sqrt(asin(clamp(q.y, 0.0, 1.0)) / (PI * 0.5)));
    let y = clamp(at.y, 0.5 / n.y, 1.0 - 0.5 / n.y);
    now = mix(textureSampleLevel(last, wrap, vec2f(at.x, y), 0.0), now, S.gap.y);
  }
  textureStore(o, id, now);
}`;

/** The share of moonlight that gets through the clouds to each place on the sea. */
export const SHADE = FIELD + /* wgsl */`
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id0: vec3u, @builtin(local_invocation_id) local: vec3u, @builtin(workgroup_id) group: vec3u) {
  let id = vec2u(id0.x, (group.y * slice.y + slice.x) * 8u + local.y);
  let n = vec2f(textureDimensions(o)); if (id.y >= u32(n.y)) { return; }
  // The map repeats. Each dot stands for the copy of its place that is nearest to you.
  let first = (vec2f(id) + 0.5) / n * ${SHADE_TILE}.0; let at = first + ${SHADE_TILE}.0 * round((S.eye.xz - first) / ${SHADE_TILE}.0);
  let m = S.moon.xyz; let up = max(m.y, 0.05); var deep = 0.0;
  for (var i = 0; i < 14; i++) { let a = S.shape.x + S.shape.y * (f32(i) + 0.5) / 14.0; deep += density(at + m.xz * a / up, a, 0.5, true); }
  deep *= S.shape.y / 14.0 / up * S.shape.w;
  let q = (at + m.xz * 5200.0 / up - S.high.xy) / 18000.0; let hh = textureSampleLevel(highs, wrap, q, 1.0).r;
  // Thick cloud spreads the light out, but a little still gets through.
  textureStore(o, id, vec4f((0.94 * exp(-deep) + 0.06 * exp(-deep * 0.12)) * exp(-hh * hh * 1.6), 0.0, 0.0, 1.0));
}`;
