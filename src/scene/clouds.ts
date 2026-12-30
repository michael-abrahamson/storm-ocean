import { ExternalTexture, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RepeatWrapping, RGBAFormat, type Vector3, type WebGPURenderer } from 'three/webgpu';
import { SQUALL_SPEED, type Weather } from '../core/weather';
import { smoothNoise } from '../core/rng';
import { settings } from '../settings/store';
import { halve, HALVE_3D, NOISE_2D, NOISE_3D, SHADE, SHADE_TILE, SKY } from './cloud-code';
import { night, sky } from './night';

const PICTURES = 3;
const LEVELS = 9;
/** Share of each new sky picture. The rest comes from the ones before it, so grain disappears. */
const FRESH = 0.14;
const GOLDEN = 0.618034;
const SHADE_DOTS = 512;
const SHAPE_DOTS = 128;
const EDGE_DOTS = 64;
const COVER_DOTS = 512;
const HIGH_DOTS = 1024;
/** Width of the whole sky picture at "cloud size drawn" 1. A quarter of that gives a dot every 0.18 degrees. */
const FULL_WIDTH = 8192;
/** Light lost per metre in the thickest cloud. */
const THICKNESS = 0.06;
/** The noise repeats after this many metres, so places can be kept small. */
const TILE = 36_000;
const GAP = 0.62;
const GAP_CHANGE = 0.16;
const SCATTER_HALO = 0.4;
/** Clouds keep changing shape while they move, metres a second. */
const CHANGE = 3.2;

/**
 * The clouds. One field of real depth, read by two small programs: one draws the whole sky, the other finds how much moonlight
 * reaches each piece of sea. The sky is drawn a few rows a frame into a spare picture, then the last finished picture fades over
 * to it. So the picture never jumps, and everything that shows or mirrors the sky reads the same one.
 */
export class Clouds {
  /** Time on the graphics card, milliseconds. -1 until known. */
  readonly width: number;
  readonly height: number;
  private readonly device: GPUDevice;
  private readonly frames: number;
  private readonly picture: GPUTexture;
  private readonly shade: GPUTexture;
  private readonly now = [new Float32Array(40), new Float32Array(40)];
  private readonly numbers: GPUBuffer[];
  private readonly slices: GPUBuffer[] = [];
  private readonly drawSky: { pipeline: GPUComputePipeline; groups: GPUBindGroup[][] };
  private readonly drawShade: { pipeline: GPUComputePipeline; groups: GPUBindGroup[] };
  private readonly smaller: { pipeline: GPUComputePipeline; groups: GPUBindGroup[][] };
  private step = 0;
  /** Sky pictures since the last jump in time. */
  private pictures = 0;
  private moved = [0, 0, 0];
  /** The picture that is being drawn. The two others are shown. */
  private spare = 2;
  private movedX = 0;
  private movedZ = 0;
  private highX = 0;
  private highZ = 0;
  private changed = 0;
  private lastTime = NaN;
  private lastMinute = NaN;

  constructor(renderer: WebGPURenderer) {
    const device = this.device = (renderer.backend as unknown as { device: GPUDevice }).device;
    this.frames = Math.round(settings.num('clouds.updateFrames'));
    this.width = Math.round((FULL_WIDTH * settings.num('quality.cloudScale')) / 128) * 128;
    this.height = this.width / 4;
    const { STORAGE_BINDING, TEXTURE_BINDING } = GPUTextureUsage;
    const usage = STORAGE_BINDING | TEXTURE_BINDING;
    this.picture = device.createTexture({ label: 'sky', size: [this.width, this.height, PICTURES], format: 'rgba16float', mipLevelCount: LEVELS, usage });
    this.shade = device.createTexture({ label: 'moonlight on the sea', size: [SHADE_DOTS, SHADE_DOTS], format: 'rgba16float', usage });
    const noise = this.createNoise(usage);

    const { UNIFORM, COPY_DST } = GPUBufferUsage;
    this.numbers = [0, 1].map(() => device.createBuffer({ label: 'sky numbers', size: 160, usage: UNIFORM | COPY_DST }));
    for (let i = 0; i < this.frames; i++) {
      const buffer = device.createBuffer({ size: 16, usage: UNIFORM | COPY_DST });
      device.queue.writeBuffer(buffer, 0, new Uint32Array([i, this.frames, 0, 0]));
      this.slices.push(buffer);
    }
    const wrap = device.createSampler({ addressModeU: 'repeat', addressModeV: 'repeat', addressModeW: 'repeat', magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear' });
    const at = (binding: number, extra: Partial<GPUBindGroupLayoutEntry>): GPUBindGroupLayoutEntry => ({ binding, visibility: GPUShaderStage.COMPUTE, ...extra });
    const layout = device.createBindGroupLayout({ entries: [
      at(0, { buffer: {} }), at(1, { buffer: {} }), at(2, { sampler: {} }), at(3, { texture: { viewDimension: '3d' } }), at(4, { texture: { viewDimension: '3d' } }),
      at(5, { texture: {} }), at(6, { texture: {} }), at(7, { storageTexture: { format: 'rgba16float' } }), at(8, { texture: {} }),
    ] });
    const pipeline = (code: string) => device.createComputePipeline({ layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }), compute: { module: device.createShaderModule({ code }), entryPoint: 'main' } });
    const group = (numbers: GPUBuffer, slice: GPUBuffer, out: GPUTextureView, last: GPUTextureView) => device.createBindGroup({ layout, entries: [{ buffer: numbers }, { buffer: slice }, wrap, ...noise.map((texture) => texture.createView()), out, last].map((resource, binding) => ({ binding, resource })) });
    const level = (layer: number, n: number) => this.picture.createView({ dimension: '2d', baseArrayLayer: layer, arrayLayerCount: 1, baseMipLevel: n, mipLevelCount: 1 });
    const layers = Array.from({ length: PICTURES }, (_, layer) => layer);
    this.drawSky = { pipeline: pipeline(SKY), groups: layers.map((layer) => this.slices.map((slice) => group(this.numbers[0], slice, level(layer, 0), level((layer + 2) % PICTURES, 0)))) };
    this.drawShade = { pipeline: pipeline(SHADE), groups: this.slices.map((slice) => group(this.numbers[1], slice, this.shade.createView(), noise[2].createView())) };
    const half = device.createComputePipeline({ layout: 'auto', compute: { module: device.createShaderModule({ code: halve('rgba16float') }), entryPoint: 'main' } });
    this.smaller = { pipeline: half, groups: layers.map((layer) => Array.from({ length: LEVELS - 1 }, (_, n) => device.createBindGroup({ layout: half.getBindGroupLayout(0), entries: [{ binding: 0, resource: level(layer, n) }, { binding: 1, resource: level(layer, n + 1) }] }))) };
    sky.picture.value = share(this.picture, true);
    sky.shade.value = share(this.shade, false);
  }

  /** Moves the clouds and draws the next part. `eye` is where you look from. */
  update(time: number, delta: number, weather: Weather, eye: Vector3): void {
    const speed = settings.num('clouds.speed') * delta;
    this.movedX += weather.runX * speed;
    this.movedZ += weather.runZ * speed;
    this.highX += weather.runX * speed * 1.3;
    this.highZ += weather.runZ * speed * 1.3;
    this.changed += CHANGE * delta;
    // After a jump in time there is nothing to fade from, so the whole sky is drawn at once.
    const jumped = !(Math.abs(time - this.lastTime) < 1 && Math.abs(weather.minute - this.lastMinute) < 0.1);
    this.lastTime = time;
    this.lastMinute = weather.minute;
    if (jumped) {
      this.placeClouds(time);
      this.step = 0;
    }
    this.describe(this.now[1], time, weather, eye);
    const { queue } = this.device;
    queue.writeBuffer(this.numbers[1], 0, this.now[1] as Float32Array<ArrayBuffer>);
    if (this.step === 0) {
      const [last, now] = this.now;
      this.pictures = jumped ? 0 : this.pictures + 1;
      const moved = this.moved.map((value, i) => [this.movedX, 0, this.movedZ][i] - value - (now[i] - last[i]));
      this.moved = [this.movedX, 0, this.movedZ];
      now[33] = Math.max(FRESH, 1 / (this.pictures + 1));
      now[34] = (this.pictures * GOLDEN) % 1;
      now.set(moved, 36);
      last.set(now);
      queue.writeBuffer(this.numbers[0], 0, this.now[0] as Float32Array<ArrayBuffer>);
    }
    const encoder = this.device.createCommandEncoder({ label: 'clouds' });
    const pass = encoder.beginComputePass();
    do {
      this.drawPart(pass, this.step);
      this.step++;
    } while (jumped && this.step < this.frames);
    if (this.step >= this.frames) {
      this.shrink(pass, this.spare);
      this.step = 0;
      sky.before.value = jumped ? this.spare : sky.after.value;
      sky.after.value = this.spare;
      this.spare = [0, 1, 2].find((layer) => layer !== sky.before.value && layer !== sky.after.value)!;
    }
    sky.blend.value = this.step / this.frames;
    pass.end();
    queue.submit([encoder.finish()]);
  }

  /** The same storm always starts under the same clouds. */
  private placeClouds(time: number): void {
    const steps = settings.num('clouds.speed') * (time % 1440);
    this.movedX = steps * 0.866 + 5200;
    this.movedZ = steps * -0.5 + 900;
    this.highX = this.movedX * 1.3;
    this.highZ = this.movedZ * 1.3;
    this.changed = CHANGE * (time % 1440);
  }

  private describe(out: Float32Array, time: number, weather: Weather, eye: Vector3): void {
    const base = settings.num('clouds.base');
    const thick = settings.num('clouds.thickness');
    const size = settings.num('clouds.size') / 3.5;
    const way = night.moonWay.value;
    const round = TILE * size;
    const { squall, strike } = weather;
    // The line from you to the moon, in the middle of the clouds.
    const run = (base + thick * 0.35) / Math.max(way.y, 0.08);
    // The storm plan says how open it is round the moon. Below 1, clouds cross the moon now and then.
    const gap = weather.moon * (GAP + GAP_CHANGE * smoothNoise(22, time / 26));
    out.set([
      eye.x, eye.y, eye.z, settings.num('moon.halo') / SCATTER_HALO,
      way.x, way.y, way.z, settings.num('clouds.edgeLight'),
      base, thick, size, THICKNESS * settings.num('clouds.density'),
      weather.cloud, settings.num('clouds.ragged'), settings.num('clouds.steps'), settings.str('clouds.method') === 'sheets' ? 1 : 0,
      this.movedX % round, this.movedZ % round, this.changed, settings.num('clouds.shelf'),
      this.highX % 18_000, this.highZ % 18_000, eye.x + way.x * run, eye.z + way.z * run,
      weather.runX, weather.runZ, squall.front, squall.length,
      squall.power, strike.x, strike.y, strike.z,
      gap, 1, 0, squall.side, 0, 0, 0, 0,
    ]);
  }

  private drawPart(pass: GPUComputePassEncoder, step: number): void {
    const rows = Math.ceil(this.height / 8 / this.frames);
    pass.setPipeline(this.drawSky.pipeline);
    pass.setBindGroup(0, this.drawSky.groups[this.spare][step]);
    pass.dispatchWorkgroups(this.width / 8, rows);
    pass.setPipeline(this.drawShade.pipeline);
    pass.setBindGroup(0, this.drawShade.groups[step]);
    pass.dispatchWorkgroups(SHADE_DOTS / 8, Math.ceil(SHADE_DOTS / 8 / this.frames));
  }

  /** Smaller copies of a finished picture, for rough water and wet steel. */
  private shrink(pass: GPUComputePassEncoder, layer: number): void {
    pass.setPipeline(this.smaller.pipeline);
    this.smaller.groups[layer].forEach((group, n) => {
      pass.setBindGroup(0, group);
      pass.dispatchWorkgroups(Math.ceil((this.width >> (n + 1)) / 8), Math.ceil((this.height >> (n + 1)) / 8));
    });
  }

  private createNoise(usage: number): GPUTexture[] {
    const { device } = this;
    const solid = (size: number, levels: number) => device.createTexture({ size: [size, size, size], dimension: '3d', format: 'rgba8unorm', mipLevelCount: levels, usage });
    const flat = (size: number, levels: number) => device.createTexture({ size: [size, size], format: 'rgba8unorm', mipLevelCount: levels, usage });
    const all = [solid(SHAPE_DOTS, 5), solid(EDGE_DOTS, 4), flat(COVER_DOTS, 1), flat(HIGH_DOTS, 7)];
    const encoder = device.createCommandEncoder({ label: 'cloud noise' });
    const pass = encoder.beginComputePass();
    const run = (module: GPUShaderModule, entryPoint: string, views: GPUTextureView[], ...groups: [number, number, number?]) => {
      const pipeline = device.createComputePipeline({ layout: 'auto', compute: { module, entryPoint } });
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: views.map((resource, binding) => ({ binding, resource })) }));
      pass.dispatchWorkgroups(...groups);
    };
    const one = (texture: GPUTexture, n: number) => texture.createView({ baseMipLevel: n, mipLevelCount: 1 });
    const in3 = device.createShaderModule({ code: NOISE_3D });
    const in2 = device.createShaderModule({ code: NOISE_2D });
    run(in3, 'shapes', [one(all[0], 0)], SHAPE_DOTS / 4, SHAPE_DOTS / 4, SHAPE_DOTS / 4);
    run(in3, 'edges', [one(all[1], 0)], EDGE_DOTS / 4, EDGE_DOTS / 4, EDGE_DOTS / 4);
    run(in2, 'cover', [one(all[2], 0)], COVER_DOTS / 8, COVER_DOTS / 8);
    run(in2, 'high', [one(all[3], 0)], HIGH_DOTS / 8, HIGH_DOTS / 8);
    const half3 = device.createShaderModule({ code: HALVE_3D });
    const half2 = device.createShaderModule({ code: halve('rgba8unorm') });
    for (const texture of all) for (let n = 1; n < texture.mipLevelCount; n++) {
      const groups = Math.ceil((texture.width >> n) / (texture.dimension === '3d' ? 4 : 8));
      if (texture.dimension === '3d') run(half3, 'main', [one(texture, n - 1), one(texture, n)], groups, groups, groups);
      else run(half2, 'main', [one(texture, n - 1), one(texture, n)], groups, groups);
    }
    pass.end();
    device.queue.submit([encoder.finish()]);
    return all;
  }
}

function share(source: GPUTexture, list: boolean): ExternalTexture {
  const texture = new ExternalTexture(source);
  (texture as { isArrayTexture: boolean }).isArrayTexture = list;
  texture.type = HalfFloatType;
  texture.format = RGBAFormat;
  texture.colorSpace = NoColorSpace;
  texture.wrapS = RepeatWrapping;
  // The sky picture ends at the point over your head, the moonlight map repeats both ways.
  if (!list) texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = list ? LinearMipmapLinearFilter : LinearFilter;
  texture.generateMipmaps = false;
  texture.flipY = false;
  return texture;
}

export { SHADE_TILE, SQUALL_SPEED };
