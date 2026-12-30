import { SHORE } from '../scene/terrain';
import { BOAT_LAYERS } from './boat-sea';
import { GRID, LAYER_SIZE, LAYERS, SIDEWAYS } from './spectrum';
import { WAKE_SIZE, type WakeRules } from './wake-maps';

/** Dots along one side of each foam map. */
export const FOAM_GRID = 1024;
/** The wide map covers this many times more sea than the sharp one. */
export const FOAM_WIDER = 4;
const MAPS = 2;
const LEVELS = 6;
export const PATTERN_GRID = 1024;
const PATTERN_LEVELS = 9;

/**
 * Remembers foam. Each dot belongs to a piece of water, not to the screen, so foam rides up and down with the waves.
 * The maps wrap round: when you sail on, only a strip at the far edge is started afresh.
 */
const REMEMBER = /* wgsl */`
struct Rules { middle: vec2f, before: vec2f, shift: vec2f, size: f32, dt: f32, chop: f32, breakPoint: f32, life: f32, fresh: f32, wakeMiddle: vec2f, wakeOn: f32, churn: f32, run: vec2f, spare: vec2f };
@group(0) @binding(0) var<uniform> rules: Rules;
@group(0) @binding(1) var wrap: sampler;
@group(0) @binding(2) var squeeze: texture_2d_array<f32>;
@group(0) @binding(3) var old: texture_2d_array<f32>;
@group(0) @binding(4) var next: texture_storage_2d_array<rgba16float, write>;
@group(0) @binding(5) var wake: texture_2d_array<f32>;
@group(0) @binding(6) var shore: texture_2d_array<f32>;
@group(0) @binding(7) var clip: sampler;
const LAYER = array<vec2f, ${LAYERS}>(${LAYER_SIZE.map((size, i) => `vec2f(${size}, ${SIDEWAYS[i].toFixed(2)})`).join(', ')});
fn was(p: vec2i, map: u32) -> vec2f { return textureLoad(old, (p + ${FOAM_GRID}) % ${FOAM_GRID}, map, 0).xy; }
@compute @workgroup_size(8, 8, 1) fn main(@builtin(global_invocation_id) id: vec3u) {
  let size = rules.size * select(1.0, ${FOAM_WIDER}.0, id.z == 1u);
  let dot = size / ${FOAM_GRID}.0;
  let p = (vec2f(id.xy) + 0.5) * dot;
  let here = round((rules.middle - p) / size) * size + p;
  let there = round((rules.before - p) / size) * size + p;
  var s = vec3f(0);
  // Near the coast the big waves are shifted, taller, and come back from the rock.
  let coast = vec2f((here.x + rules.shift.x - ${SHORE.x.toFixed(1)}) / ${(SHORE.wide * SHORE.step).toFixed(1)}, (-(here.y + rules.shift.y) - ${SHORE.north.toFixed(1)}) / ${(SHORE.tall * SHORE.step).toFixed(1)});
  let onMap = all(coast > vec2f(0.002)) && all(coast < vec2f(0.998));
  var one = vec4f(0, 0, 0, 1); var two = vec4f(0, 0, 0, 999);
  if (onMap) { one = textureSampleLevel(shore, clip, coast, 0, 0.0); two = textureSampleLevel(shore, clip, coast, 1, 0.0); }
  for (var i = 0u; i < ${LAYERS}u; i++) {
    let level = max(0.0, log2(dot * ${GRID}.0 / LAYER[i].x));
    let big = select(0.0, 1.0, i < ${BOAT_LAYERS}u);
    s += textureSampleLevel(squeeze, wrap, (here + rules.shift + rules.run * one.x * big) / LAYER[i].x + ${0.5 / GRID}, i, level).xyz * LAYER[i].y * rules.chop * mix(1.0, one.w, big);
  }
  let fold = (1.0 + s.x) * (1.0 + s.y) - s.z * s.z;
  let q = vec2i(id.xy);
  var f = was(q, id.z);
  // Old foam creeps outwards a little.
  let round4 = (was(q + vec2i(1, 0), id.z).y + was(q - vec2i(1, 0), id.z).y + was(q + vec2i(0, 1), id.z).y + was(q - vec2i(0, 1), id.z).y) * 0.25;
  f.y = mix(f.y, round4, min(0.5, rules.dt * 0.05 / dot));
  if (rules.fresh > 0.5 || any(abs(here - there) > vec2f(dot))) { f = vec2f(0); }
  // The wide map has lost the smallest folds, so it breaks a little sooner to give the same white caps.
  let breaking = clamp((rules.breakPoint + select(0.0, 0.07, id.z == 1u) - fold) * 5.0, 0.0, 1.0);
  // Waves that stand up over the shallow floor break sooner, and the foot of the rock boils all the time.
  let shallow = 1.0 - smoothstep(20.0, 110.0, two.w);
  let breaks = clamp((rules.breakPoint + shallow * 0.16 - fold) * 5.0, 0.0, 1.0) * shallow;
  var boil = (1.0 - smoothstep(2.0, 17.0, two.w)) * rules.churn;
  boil = min(boil, 1.0);
  // The boat makes foam too: at the bow, along the sides and behind the propeller.
  var churned = 0.0;
  let sea = here + rules.shift;
  let off = abs(sea - rules.wakeMiddle);
  if (rules.wakeOn > 0.0 && max(off.x, off.y) < ${WAKE_SIZE / 2 - 1}.0) { churned = textureSampleLevel(wake, wrap, sea / ${WAKE_SIZE}, 0, select(0.0, 2.0, id.z == 1u)).w * min(rules.wakeOn, 1.5); }
  f.x = max(f.x * exp(-rules.dt / (rules.life * 0.18)), max(max(breaking, breaks), max(churned, boil)));
  f.y = min(1.0, max(f.y * exp(-rules.dt / (rules.life * 0.75)), f.x * 0.85));
  textureStore(next, id.xy, id.z, vec4f(f, fold, 1.0));
}`;

const SHRINK = /* wgsl */`
@group(0) @binding(0) var big: texture_2d_array<f32>;
@group(0) @binding(1) var small: texture_storage_2d_array<rgba16float, write>;
@compute @workgroup_size(8, 8, 1) fn main(@builtin(global_invocation_id) id: vec3u) {
  let p = vec2i(id.xy) * 2; let map = i32(id.z);
  textureStore(small, id.xy, id.z, 0.25 * (textureLoad(big, p, map, 0) + textureLoad(big, p + vec2i(1, 0), map, 0) + textureLoad(big, p + vec2i(0, 1), map, 0) + textureLoad(big, p + 1, map, 0)));
}`;

/** One picture of foam patterns that repeats without a seam: lace, soft patches, fine bubbles. Made once. */
const PATTERN = /* wgsl */`
@group(0) @binding(0) var out: texture_storage_2d_array<rgba16float, write>;
fn scramble(v0: vec3u) -> vec3u { var v = v0 * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> vec3u(16u); v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return v; }
fn spot(p: vec2i, cells: i32, seed: u32) -> vec2f { let q = ((p % cells) + cells) % cells; return vec2f(scramble(vec3u(vec2u(q), seed)).xy) / 4294967295.0; }
fn noise(x: vec2f, cells: i32, seed: u32) -> f32 {
  let p = x * f32(cells); let i = vec2i(floor(p)); let f = fract(p); let u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  let a = dot(spot(i, cells, seed) * 2.0 - 1.0, f); let b = dot(spot(i + vec2i(1, 0), cells, seed) * 2.0 - 1.0, f - vec2f(1, 0));
  let c = dot(spot(i + vec2i(0, 1), cells, seed) * 2.0 - 1.0, f - vec2f(0, 1)); let d = dot(spot(i + 1, cells, seed) * 2.0 - 1.0, f - 1.0);
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
fn cloudy(x: vec2f, cells: i32, steps: i32, seed: u32) -> f32 {
  var sum = 0.0; var size = 1.0; var c = cells;
  for (var i = 0; i < steps; i++) { sum += size * noise(x, c, seed + u32(i)); size *= 0.55; c *= 2; }
  return sum;
}
/** Thin walls between round holes, like bubbles that have drained. */
fn walls(x: vec2f, cells: i32, seed: u32) -> f32 {
  let p = x * f32(cells); let i = vec2i(floor(p)); let f = fract(p); var near = vec2f(9.0);
  for (var a = -2; a <= 2; a++) { for (var b = -2; b <= 2; b++) {
    let o = vec2i(a, b); let r = vec2f(o) + spot(i + o, cells, seed) - f; let q = length(r);
    if (q < near.x) { near = vec2f(q, near.x); } else if (q < near.y) { near.y = q; }
  } }
  return 1.0 - smoothstep(0.0, 0.42, near.y - near.x);
}
@compute @workgroup_size(8, 8, 1) fn main(@builtin(global_invocation_id) id: vec3u) {
  let x = (vec2f(id.xy) + 0.5) / ${PATTERN_GRID}.0;
  // The holes are pulled about by the water, so no straight walls are left.
  let pull = vec2f(cloudy(x, 5, 5, 11u), cloudy(x, 5, 5, 31u)) * 0.07;
  let large = walls(x + pull, 9, 1u); let middle = walls(x + pull * 0.8, 22, 2u); let small = walls(x + pull * 0.6, 58, 3u);
  let patchy = clamp(cloudy(x + pull * 0.5, 5, 7, 40u) * 0.95 + 0.5, 0.0, 1.0);
  let lace = clamp(large * 0.5 + middle * 0.35 * (0.4 + patchy) + small * 0.3 * patchy, 0.0, 1.0);
  textureStore(out, id.xy, id.z, vec4f(lace, patchy, clamp(middle * 0.45 + small * 0.6, 0.0, 1.0), 1.0));
}`;

export interface FoamRules { x: number; z: number; shiftX: number; shiftZ: number; delta: number; chop: number; breakPoint: number; life: number; size: number; /** How hard the sea boils at the rock, 0 to 1. */ churn: number }

interface Pass { pipeline: GPUComputePipeline; group: GPUBindGroup; groups: number; maps: number }

/** Two foam maps on the graphics card, a sharp one near you and a wide one, plus the foam pattern. */
export class FoamMaps {
  readonly texture: GPUTexture;
  readonly pattern: GPUTexture;
  private readonly memory: GPUTexture;
  private readonly rules: GPUBuffer;
  private readonly values = new Float32Array(20);
  private readonly passes: Pass[] = [];
  private fresh = true;
  private runX = 1;
  private runZ = 0;

  constructor(private readonly device: GPUDevice, squeeze: GPUTexture, wake: GPUTexture, shore: GPUTexture) {
    const { STORAGE_BINDING, TEXTURE_BINDING, COPY_SRC, COPY_DST } = GPUTextureUsage;
    const make = (label: string, size: number, layers: number, levels: number) => device.createTexture({
      label, size: [size, size, layers], format: 'rgba16float', mipLevelCount: levels, usage: STORAGE_BINDING | TEXTURE_BINDING | COPY_SRC | COPY_DST,
    });
    this.texture = make('foam', FOAM_GRID, MAPS, LEVELS);
    this.memory = make('foam before', FOAM_GRID, MAPS, 1);
    this.pattern = make('foam pattern', PATTERN_GRID, 1, PATTERN_LEVELS);
    this.rules = device.createBuffer({ label: 'foam rules', size: 80, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    const wrap = device.createSampler({ addressModeU: 'repeat', addressModeV: 'repeat', magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear' });
    const clip = device.createSampler({ magFilter: 'linear', minFilter: 'linear' });
    const level = (texture: GPUTexture, n: number) => texture.createView({ dimension: '2d-array', baseMipLevel: n, mipLevelCount: 1 });

    this.passes.push(this.create(REMEMBER, [{ buffer: this.rules }, wrap, squeeze.createView({ dimension: '2d-array' }), level(this.memory, 0), level(this.texture, 0), wake.createView({ dimension: '2d-array' }), shore.createView({ dimension: '2d-array' }), clip], FOAM_GRID / 8, MAPS));
    for (let n = 1; n < LEVELS; n++) this.passes.push(this.create(SHRINK, [level(this.texture, n - 1), level(this.texture, n)], (FOAM_GRID >> n) / 8, MAPS));

    const encoder = device.createCommandEncoder({ label: 'foam pattern' });
    const pass = encoder.beginComputePass();
    run(pass, this.create(PATTERN, [level(this.pattern, 0)], PATTERN_GRID / 8, 1));
    for (let n = 1; n < PATTERN_LEVELS; n++) run(pass, this.create(SHRINK, [level(this.pattern, n - 1), level(this.pattern, n)], Math.ceil((PATTERN_GRID >> n) / 8), 1));
    pass.end();
    device.queue.submit([encoder.finish()]);
  }

  /** Way the storm waves run. */
  setRun(x: number, z: number): void {
    this.runX = x;
    this.runZ = z;
  }

  /** Forgets all foam at the next step. */
  clear(): void {
    this.fresh = true;
  }

  /** Call once before the work is sent to the card. */
  prepare(now: FoamRules, wake: WakeRules): void {
    const { values } = this;
    if (values[6] !== now.size) this.fresh = true;
    const x = now.x - now.shiftX;
    const z = now.z - now.shiftZ;
    values.set([x, z, this.fresh ? x : values[0], this.fresh ? z : values[1], now.shiftX, now.shiftZ, now.size, now.delta, now.chop, now.breakPoint, now.life, this.fresh ? 1 : 0, wake.x, wake.z, wake.strength, now.churn, this.runX, this.runZ]);
    this.fresh = false;
    this.device.queue.writeBuffer(this.rules, 0, values);
  }

  encode(pass: GPUComputePassEncoder): void {
    for (const one of this.passes) run(pass, one);
  }

  /** Keeps this step for the next one. */
  keep(encoder: GPUCommandEncoder): void {
    encoder.copyTextureToTexture({ texture: this.texture }, { texture: this.memory }, [FOAM_GRID, FOAM_GRID, MAPS]);
  }

  private create(code: string, resources: readonly GPUBindingResource[], groups: number, maps: number): Pass {
    const { device } = this;
    const pipeline = device.createComputePipeline({ layout: 'auto', compute: { module: device.createShaderModule({ code }), entryPoint: 'main' } });
    const group = device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: resources.map((resource, binding) => ({ binding, resource })) });
    return { pipeline, group, groups, maps };
  }
}

function run(pass: GPUComputePassEncoder, { pipeline, group, groups, maps }: Pass): void {
  pass.setPipeline(pipeline);
  pass.setBindGroup(0, group);
  pass.dispatchWorkgroups(groups, groups, maps);
}
