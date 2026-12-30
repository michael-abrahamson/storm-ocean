import { Matrix4 } from 'three/webgpu';
import { HALF_TABLE, HALF_WIDTHS } from '../boat/shape';
import { GRID, LAYER_SIZE, LAYERS, SIDEWAYS } from './spectrum';
import { transformCode } from './transform';

/** Side of the square of water that feels the boat, metres. Must be a whole number. */
export const WAKE_SIZE = 90;
const DOT = WAKE_SIZE / GRID;
const LEVELS = 5;
/** Water pushed aside deep down lifts the surface less, and only as a long smooth hump. This is the usual depth, metres. */
const PUSH_DEPTH = 1.7;
/** Simple wave theory makes the waves of a hull this full about twice too high. */
const REAL_SHARE = 0.55;
/** Outer strip where waves of the boat die out, so they never come back in on the other side. */
const SHORE = 11;

export interface WakeRules {
  /** Middle of the square and the place of the boat, both on the calm sea: where the water there belongs. */
  x: number; z: number; boatX: number; boatZ: number;
  /** From the world to the boat's own space. */
  readonly toBoat: Matrix4;
  delta: number; chop: number;
  /** Speed of the boat through the water, m/s. */
  speed: number;
  /** Push of the propeller, 0 to about 1. */
  wash: number;
  /** The slider. 0 switches everything off. */
  strength: number;
}

const HEAD = /* wgsl */`
struct Rules { toBoat: mat4x4f, middle: vec2f, before: vec2f, boat: vec2f, dt: f32, chop: f32, speed: f32, wash: f32, fresh: f32, seed: f32 };
@group(0) @binding(0) var<uniform> rules: Rules;
const DOT = ${DOT};
const SIZE = ${WAKE_SIZE}.0;
fn cell(id: vec2u, middle: vec2f) -> vec2f { let p = (vec2f(id) + 0.5) * DOT; return round((middle - p) / SIZE) * SIZE + p; }
`;

/**
 * Finds how deep the hull now sits in each piece of water. Where it sits deeper than a moment ago, water is pushed up;
 * where it has left, water falls in. So every wave comes from what the hull really does, also when she nods or lands.
 */
const PUSH = /* wgsl */`${HEAD}
@group(0) @binding(1) var wrap: sampler;
@group(0) @binding(2) var place: texture_2d_array<f32>;
@group(0) @binding(3) var<storage, read> wide: array<f32>;
@group(0) @binding(4) var<storage, read_write> state: array<vec4f>;
@group(0) @binding(5) var<storage, read_write> a: array<vec4f>;
@group(0) @binding(6) var<storage, read_write> mark: array<vec4f>;
const LAYER = array<vec2f, ${LAYERS}>(${LAYER_SIZE.map((size, i) => `vec2f(${size}, ${SIDEWAYS[i].toFixed(2)})`).join(', ')});
fn halfWidth(x: f32, y: f32) -> f32 {
  let u = clamp((x - ${HALF_TABLE.x0}) / ${HALF_TABLE.dx}, 0.0, ${HALF_TABLE.nx - 1.001}); let v = clamp((y - ${HALF_TABLE.y0}) / ${HALF_TABLE.dy}, 0.0, ${HALF_TABLE.ny - 1.001});
  let n = u32(v) * ${HALF_TABLE.nx}u + u32(u); let f = fract(vec2f(u, v));
  return mix(mix(wide[n], wide[n + 1u], f.x), mix(wide[n + ${HALF_TABLE.nx}u], wide[n + ${HALF_TABLE.nx + 1}u], f.x), f.y);
}
fn chance(p: vec2u, s: u32) -> f32 { var h = p.x * 374761393u + p.y * 668265263u + s * 2147483647u; h = (h ^ (h >> 13u)) * 1274126177u; return f32((h ^ (h >> 16u)) & 65535u) / 65535.0; }
@compute @workgroup_size(8, 8, 1) fn main(@builtin(global_invocation_id) id: vec3u) {
  let n = id.y * ${GRID}u + id.x;
  let here = cell(id.xy, rules.middle);
  var s = state[n];
  if (rules.fresh > 0.5 || any(abs(here - cell(id.xy, rules.before)) > vec2f(DOT))) { s = vec4f(0); }
  var deep = 0.0; var m = vec4f(0);
  if (distance(here, rules.boat) < 19.0) {
    var w = vec3f(here.x, 0.0, here.y);
    for (var i = 0u; i < ${LAYERS}u; i++) {
      let side = LAYER[i].y * rules.chop;
      w += textureSampleLevel(place, wrap, here / LAYER[i].x + ${0.5 / GRID}, i, max(0.0, log2(DOT * ${GRID}.0 / LAYER[i].x))).xyz * vec3f(side, 1.0, side);
    }
    let b = (rules.toBoat * vec4f(w, 1.0)).xyz;
    for (var j = 0; j < 16; j++) {
      let y = -3.0 + f32(j) * 0.4;
      deep += 0.4 * clamp((halfWidth(b.x, y) - abs(b.z)) / ${DOT} + 0.5, 0.0, 1.0) * clamp((b.y - y) / 0.4 + 0.5, 0.0, 1.0);
    }
    // Foam where water rubs along the steel, most of it at the bow, and churned water behind the propeller.
    let out = abs(b.z) - halfWidth(b.x, b.y);
    let ends = smoothstep(-12.7, -12.2, b.x) * smoothstep(12.6, 12.0, b.x);
    let rub = smoothstep(1.5, 0.1, out) * smoothstep(-1.2, -0.2, out) * ends * clamp(rules.speed / 4.5, 0.0, 1.3) * mix(0.3, 0.95, smoothstep(2.0, 9.0, b.x));
    let churn = smoothstep(-10.4, -11.6, b.x) * smoothstep(-15.5, -13.0, b.x) * smoothstep(2.6, 0.9, abs(b.z)) * rules.wash;
    // Each piece of water takes more or less foam, or the trail would be one white carpet.
    let patchy = 0.25 + 0.55 * chance(id.xy / 5u, 3u) + 0.45 * chance(id.xy / 2u, 5u);
    m = vec4f(deep, rub * patchy, churn * patchy, ends);
  }
  let first = rules.fresh > 0.5;
  var more = select(deep - mark[n].x, 0.0, first);
  more += m.z * (chance(id.xy, u32(rules.seed) + 7u) - 0.5) * 2.4 * rules.dt;
  mark[n] = m;
  a[n] = vec4f(s.x, s.y, more, 0.0);
}`;

/** Moves every wave of the boat on by one step, each at its own true speed for deep water, and adds the push. */
const MOVE = /* wgsl */`${HEAD}
@group(0) @binding(1) var<storage, read> a: array<vec4f>;
@group(0) @binding(2) var<storage, read_write> b: array<vec4f>;
fn turned(i: u32) -> u32 { return (${GRID}u - i) % ${GRID}u; }
@compute @workgroup_size(8, 8, 1) fn main(@builtin(global_invocation_id) id: vec3u) {
  let n = id.y * ${GRID}u + id.x;
  let m = turned(id.y) * ${GRID}u + turned(id.x);
  let whole = vec2f(select(vec2i(id.xy), vec2i(id.xy) - ${GRID}, id.xy >= vec2u(${GRID / 2}u)));
  let k = whole * ${(Math.PI * 2) / WAKE_SIZE};
  let size = max(length(k), 1e-5);
  // The way in ran the same transform as the way out, so place m holds this wave.
  let p = a[m]; let q = vec4f(a[n].x, -a[n].y, a[n].z, -a[n].w);
  let up = 0.5 * (p.xy + q.xy);
  let d = 0.5 * (p.xy - q.xy); let drive = vec2f(d.y, -d.x);
  let push = p.zw * (1.0 - exp(-size * ${PUSH_DEPTH})) / (size * ${PUSH_DEPTH}) * exp(-size * size * 0.012) * ${REAL_SHARE};
  let start = up + push;
  let turn = sqrt(9.81 * size); let c = cos(turn * rules.dt); let s = sin(turn * rules.dt);
  let fade = exp(-(0.02 + 0.012 * size * size) * rules.dt) * ${1 / (GRID * GRID)};
  let h = (start * c + drive * (size / turn) * s) * fade;
  let f = (drive * c - start * (9.81 / turn) * s) * fade;
  let sx = vec2f(-h.y, h.x) * k.x; let sz = vec2f(-h.y, h.x) * k.y;
  let edge = any(abs(whole) > vec2f(${GRID / 2 - 0.5}));
  b[n] = select(vec4f(h + vec2f(-f.y, f.x), sx + vec2f(-sz.y, sz.x)), vec4f(0), edge);
}`;

const WRITE = /* wgsl */`${HEAD}
@group(0) @binding(1) var<storage, read> b: array<vec4f>;
@group(0) @binding(2) var<storage, read> mark: array<vec4f>;
@group(0) @binding(3) var<storage, read_write> state: array<vec4f>;
@group(0) @binding(4) var next: texture_storage_2d_array<rgba16float, write>;
@compute @workgroup_size(8, 8, 1) fn main(@builtin(global_invocation_id) id: vec3u) {
  let n = id.y * ${GRID}u + id.x;
  let off = abs(cell(id.xy, rules.middle) - rules.middle);
  let shore = smoothstep(${WAKE_SIZE / 2 - SHORE}.0, ${WAKE_SIZE / 2 - 1}.0, max(off.x, off.y));
  let v = b[n]; let m = mark[n];
  let keep = exp(-rules.dt * 9.0 * shore);
  state[n] = vec4f(v.xy * keep, 0.0, 0.0);
  // A wave of the boat that gets too steep breaks. Water piled against the bow is white too.
  let steep = length(v.zw);
  let breaks = clamp((steep - 0.3) * 2.4, 0.0, 0.8) * smoothstep(0.05, 0.3, v.x) + clamp((v.x - 0.4) * 1.1, 0.0, 0.7) * m.w;
  textureStore(next, id.xy, 0, vec4f(v.x, v.zw, clamp(max(breaks, max(m.y, m.z)), 0.0, 1.0)) * (1.0 - smoothstep(0.8, 1.0, shore)));
}`;

const SHRINK = /* wgsl */`
@group(0) @binding(0) var big: texture_2d_array<f32>;
@group(0) @binding(1) var small: texture_storage_2d_array<rgba16float, write>;
@compute @workgroup_size(8, 8, 1) fn main(@builtin(global_invocation_id) id: vec3u) {
  let p = vec2i(id.xy) * 2;
  textureStore(small, id.xy, 0, 0.25 * (textureLoad(big, p, 0, 0) + textureLoad(big, p + vec2i(1, 0), 0, 0) + textureLoad(big, p + vec2i(0, 1), 0, 0) + textureLoad(big, p + 1, 0, 0)));
}`;

/** Bow wave, wake and propeller wash: a square of water round the boat that remembers what the hull did to it. */
export class WakeMaps {
  /** Extra height, slope x, slope z, new foam. */
  readonly texture: GPUTexture;
  private readonly rules: GPUBuffer;
  private readonly values = new Float32Array(28);
  private readonly passes: { pipeline: GPUComputePipeline; group: GPUBindGroup; x: number; y: number }[] = [];
  private fresh = true;

  constructor(private readonly device: GPUDevice, place: GPUTexture) {
    const { STORAGE, UNIFORM, COPY_DST } = GPUBufferUsage;
    const list = (label: string) => ({ buffer: device.createBuffer({ label: `wake ${label}`, size: GRID * GRID * 16, usage: STORAGE }) });
    this.rules = device.createBuffer({ label: 'wake rules', size: 112, usage: UNIFORM | COPY_DST });
    const table = device.createBuffer({ label: 'hull widths', size: HALF_WIDTHS.byteLength, usage: STORAGE | COPY_DST });
    device.queue.writeBuffer(table, 0, HALF_WIDTHS);
    this.texture = device.createTexture({ label: 'wake', size: [GRID, GRID, 1], format: 'rgba16float', mipLevelCount: LEVELS, usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_SRC });
    const level = (n: number) => this.texture.createView({ dimension: '2d-array', baseMipLevel: n, mipLevelCount: 1 });
    const wrap = device.createSampler({ addressModeU: 'repeat', addressModeV: 'repeat', magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear' });
    const [state, a, b, mark] = ['state', 'a', 'b', 'mark'].map(list);
    const rules = { buffer: this.rules };
    const eighth = GRID / 8;
    const transform = transformCode(['a']);
    this.add(PUSH, [rules, wrap, place.createView({ dimension: '2d-array' }), { buffer: table }, state, a, mark], eighth, eighth);
    for (const down of [0, 1]) this.add(transform, [a], GRID, 1, { down });
    this.add(MOVE, [rules, a, b], eighth, eighth);
    for (const down of [0, 1]) this.add(transform, [b], GRID, 1, { down });
    this.add(WRITE, [rules, b, mark, state, level(0)], eighth, eighth);
    for (let n = 1; n < LEVELS; n++) this.add(SHRINK, [level(n - 1), level(n)], (GRID >> n) / 8, (GRID >> n) / 8);
  }

  clear(): void {
    this.fresh = true;
  }

  /** Call once before the work is sent to the card. */
  prepare(now: WakeRules): void {
    const { values } = this;
    // A jump of the boat is not a wave.
    if (Math.hypot(now.x - values[16], now.z - values[17]) > 12 || now.strength <= 0) this.fresh = true;
    now.toBoat.toArray(values, 0);
    values[18] = this.fresh ? now.x : values[16];
    values[19] = this.fresh ? now.z : values[17];
    values[16] = now.x;
    values[17] = now.z;
    values[20] = now.boatX;
    values[21] = now.boatZ;
    values[22] = Math.min(now.delta, 0.1);
    values[23] = now.chop;
    values[24] = now.speed;
    values[25] = now.delta > 0 ? now.wash : 0;
    values[26] = this.fresh ? 1 : 0;
    values[27] = (values[27] + 1) % 4096;
    this.fresh = false;
    this.device.queue.writeBuffer(this.rules, 0, values);
  }

  encode(pass: GPUComputePassEncoder): void {
    for (const { pipeline, group, x, y } of this.passes) {
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, group);
      pass.dispatchWorkgroups(x, y);
    }
  }

  private add(code: string, resources: readonly GPUBindingResource[], x: number, y: number, constants?: Record<string, number>): void {
    const { device } = this;
    const pipeline = device.createComputePipeline({ layout: 'auto', compute: { module: device.createShaderModule({ code }), entryPoint: 'main', constants } });
    const group = device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: resources.map((resource, binding) => ({ binding, resource })) });
    this.passes.push({ pipeline, group, x, y });
  }
}
