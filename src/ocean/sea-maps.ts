import { uniform } from 'three/tsl';
import { Vector2 } from 'three/webgpu';
import { SHORE } from '../scene/terrain';
import { SHORE_LAYERS, type ShoreWaves } from './shore';
import { ExternalTexture, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RepeatWrapping, RGBAFormat, type WebGPURenderer } from 'three/webgpu';
import { FoamMaps, type FoamRules } from './foam-maps';
import { GRID, LAYER_SIZE, LAYERS } from './spectrum';
import { transformCode } from './transform';
import { WakeMaps, type WakeRules } from './wake-maps';

const LEVELS = Math.log2(GRID);
const SPECTRUM_BYTES = LAYERS * GRID * GRID * 16;

/** Moves every wave to this moment and packs height, sideways movement, slopes and squeeze into two complex maps. */
const EVOLVE = /* wgsl */`
struct Now { size: vec4f, time: f32, storm: f32, swell: f32, speed: f32 };
@group(0) @binding(0) var<uniform> now: Now;
@group(0) @binding(1) var<storage, read> spectrum: array<vec4f>;
@group(0) @binding(2) var<storage, read_write> a: array<vec4f>;
@group(0) @binding(3) var<storage, read_write> b: array<vec4f>;
fn times(p: vec2f, q: vec2f) -> vec2f { return vec2f(p.x * q.x - p.y * q.y, p.x * q.y + p.y * q.x); }
fn both(n: u32) -> vec2f { let s = spectrum[n]; return s.xy * now.storm + s.zw * now.swell; }
@compute @workgroup_size(8, 8, 1) fn main(@builtin(global_invocation_id) id: vec3u) {
  let start = id.z * ${GRID * GRID}u;
  let n = start + id.y * ${GRID}u + id.x;
  let m = start + ((${GRID}u - id.y) % ${GRID}u) * ${GRID}u + (${GRID}u - id.x) % ${GRID}u;
  let whole = vec2f(select(vec2i(id.xy), vec2i(id.xy) - ${GRID}, id.xy >= vec2u(${GRID / 2}u)));
  let k = whole * 6.283185307 / now.size[id.z];
  let size = max(length(k), 1e-6);
  let turn = sqrt(9.81 * size) * now.speed * now.time;
  let e = vec2f(cos(turn), -sin(turn));
  let other = both(m);
  let h = times(both(n), e) + times(vec2f(other.x, -other.y), vec2f(e.x, -e.y));
  let ih = vec2f(-h.y, h.x);
  let u = k / size;
  let dx = ih * u.x; let dz = ih * u.y;
  let sx = ih * k.x; let sz = ih * k.y;
  let xx = -h * k.x * u.x; let zz = -h * k.y * u.y; let xz = -h * k.x * u.y;
  a[n] = vec4f(h + vec2f(-dx.y, dx.x), dz + vec2f(-sx.y, sx.x));
  b[n] = vec4f(sz + vec2f(-xx.y, xx.x), zz + vec2f(-xz.y, xz.x));
}`;

const WRITE = /* wgsl */`
@group(0) @binding(0) var<storage, read> a: array<vec4f>;
@group(0) @binding(1) var<storage, read> b: array<vec4f>;
@group(0) @binding(2) var place: texture_storage_2d_array<rgba16float, write>;
@group(0) @binding(3) var slope: texture_storage_2d_array<rgba16float, write>;
@group(0) @binding(4) var squeeze: texture_storage_2d_array<rgba16float, write>;
@compute @workgroup_size(8, 8, 1) fn main(@builtin(global_invocation_id) id: vec3u) {
  let n = id.z * ${GRID * GRID}u + id.y * ${GRID}u + id.x;
  let p = a[n]; let q = b[n];
  let s = vec2f(p.w, q.x);
  textureStore(place, id.xy, id.z, vec4f(p.y, p.x, p.z, 0.0));
  // The third number is steepness squared. Its average in the smaller copies tells how rough the unseen ripples are.
  textureStore(slope, id.xy, id.z, vec4f(s, dot(s, s), 0.0));
  textureStore(squeeze, id.xy, id.z, vec4f(q.y, q.z, q.w, 0.0));
}`;

/** Halves the maps, for far water. */
const SHRINK = /* wgsl */`
@group(0) @binding(0) var from0: texture_2d_array<f32>;
@group(0) @binding(1) var from1: texture_2d_array<f32>;
@group(0) @binding(2) var from2: texture_2d_array<f32>;
@group(0) @binding(3) var to0: texture_storage_2d_array<rgba16float, write>;
@group(0) @binding(4) var to1: texture_storage_2d_array<rgba16float, write>;
@group(0) @binding(5) var to2: texture_storage_2d_array<rgba16float, write>;
@compute @workgroup_size(4, 4, 1) fn main(@builtin(global_invocation_id) id: vec3u) {
  let p = vec2i(id.xy) * 2; let layer = i32(id.z);
  var x = vec4f(0); var y = x; var z = x;
  for (var i = 0; i < 4; i++) {
    let q = p + vec2i(i & 1, i >> 1);
    x += textureLoad(from0, q, layer, 0); y += textureLoad(from1, q, layer, 0); z += textureLoad(from2, q, layer, 0);
  }
  textureStore(to0, id.xy, id.z, x * 0.25); textureStore(to1, id.xy, id.z, y * 0.25); textureStore(to2, id.xy, id.z, z * 0.25);
}`;

/**
 * The FFT sea on the graphics card. Four square wave layers of 256 x 256 dots, remade every frame.
 * Written straight in WGSL because the work groups share memory. three.js then reads the finished maps.
 */
export class SeaMaps {
  /** Sideways x, height, sideways z. */
  readonly place: ExternalTexture;
  /** The same one frame ago, so the picture knows how each piece of water moved. */
  readonly placeBefore: ExternalTexture;
  /** Slope x, slope z, steepness squared. */
  readonly slope: ExternalTexture;
  /** How much the surface is squeezed: xx, zz, xz. */
  readonly squeeze: ExternalTexture;
  /** Fresh foam, old foam and the squeeze it came from. Layer 0 is the sharp map, layer 1 the wide one. */
  readonly foam: ExternalTexture;
  /** Lace, soft patches, fine bubbles. */
  readonly pattern: ExternalTexture;
  /** Water pushed about by the boat: extra height, its slopes, and new foam. */
  readonly wake: ExternalTexture;
  /** What the coast does to the waves, see shore.ts. */
  readonly shore: ExternalTexture;
  /** Way the storm waves run. */
  readonly run = uniform(new Vector2(1, 0));
  /** Time on the graphics card, milliseconds. -1 until known. */
  gpuMs = -1;

  private readonly device: GPUDevice;
  private readonly textures: GPUTexture[];
  private readonly before: GPUTexture;
  private readonly spectrum: GPUBuffer;
  private readonly now: GPUBuffer;
  private readonly values = new Float32Array(8);
  private readonly passes: { pipeline: GPUComputePipeline; group: GPUBindGroup; x: number; y: number; z: number }[] = [];
  private readonly timer: { set: GPUQuerySet; resolve: GPUBuffer; read: GPUBuffer } | null;
  private timing = false;
  private readonly shoreMap: GPUTexture;
  private readonly foamMaps: FoamMaps;
  private readonly wakeMaps: WakeMaps;

  constructor(renderer: WebGPURenderer) {
    const device = this.device = (renderer.backend as unknown as { device: GPUDevice }).device;
    const usage = GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_SRC;
    this.textures = ['place', 'slope', 'squeeze'].map((label) => device.createTexture({ label: `sea ${label}`, size: [GRID, GRID, LAYERS], format: 'rgba16float', mipLevelCount: LEVELS, usage }));
    [this.place, this.slope, this.squeeze] = this.textures.map(share) as [ExternalTexture, ExternalTexture, ExternalTexture];

    this.before = device.createTexture({ label: 'sea place before', size: [GRID, GRID, LAYERS], format: 'rgba16float', mipLevelCount: LEVELS, usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
    this.placeBefore = share(this.before);

    const { STORAGE, UNIFORM, COPY_DST, COPY_SRC, QUERY_RESOLVE, MAP_READ } = GPUBufferUsage;
    this.spectrum = device.createBuffer({ label: 'sea spectrum', size: SPECTRUM_BYTES, usage: STORAGE | COPY_DST });
    this.now = device.createBuffer({ label: 'sea now', size: 32, usage: UNIFORM | COPY_DST });
    const a = device.createBuffer({ label: 'sea a', size: SPECTRUM_BYTES, usage: STORAGE });
    const b = device.createBuffer({ label: 'sea b', size: SPECTRUM_BYTES, usage: STORAGE });
    const views = (level: number) => this.textures.map((texture) => texture.createView({ dimension: '2d-array', baseMipLevel: level, mipLevelCount: 1 }));
    const eighth = GRID / 8;
    this.add(EVOLVE, [this.now, this.spectrum, a, b], eighth, eighth, LAYERS);
    const transform = transformCode(['a', 'b']);
    this.add(transform, [a, b], GRID, LAYERS, 1, { down: 0 });
    this.add(transform, [a, b], GRID, LAYERS, 1, { down: 1 });
    this.add(WRITE, [a, b, ...views(0)], eighth, eighth, LAYERS);
    for (let level = 1; level < LEVELS; level++) {
      const groups = Math.ceil((GRID >> level) / 4);
      this.add(SHRINK, [...views(level - 1), ...views(level)], groups, groups, LAYERS);
    }
    this.wakeMaps = new WakeMaps(device, this.textures[0]);
    this.wake = share(this.wakeMaps.texture);
    this.shoreMap = device.createTexture({ label: 'shore', size: [SHORE.wide, SHORE.tall, SHORE_LAYERS], format: 'rgba16float', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
    this.shore = share(this.shoreMap);
    this.foamMaps = new FoamMaps(device, this.textures[2], this.wakeMaps.texture, this.shoreMap);
    this.foam = share(this.foamMaps.texture);
    this.pattern = share(this.foamMaps.pattern);
    this.timer = device.features.has('timestamp-query') ? {
      set: device.createQuerySet({ type: 'timestamp', count: 2 }),
      resolve: device.createBuffer({ size: 16, usage: QUERY_RESOLVE | COPY_SRC }),
      read: device.createBuffer({ size: 16, usage: COPY_DST | MAP_READ }),
    } : null;
  }

  setSpectrum(spectrum: Float32Array, speed: number): void {
    this.device.queue.writeBuffer(this.spectrum, 0, spectrum as Float32Array<ArrayBuffer>);
    this.values.set(LAYER_SIZE, 0);
    this.values[7] = speed;
  }

  setShore(shore: ShoreWaves): void {
    this.run.value.set(shore.dirX, shore.dirZ);
    this.foamMaps.setRun(shore.dirX, shore.dirZ);
    this.device.queue.writeTexture({ texture: this.shoreMap }, shore.half() as Uint16Array<ArrayBuffer>, { bytesPerRow: SHORE.wide * 8, rowsPerImage: SHORE.tall }, [SHORE.wide, SHORE.tall, SHORE_LAYERS]);
  }

  /** Makes the sea for one moment. Heights are the significant heights of the storm waves and the swell, metres. */
  update(time: number, storm: number, swell: number, foam: FoamRules, wake: WakeRules): void {
    this.wakeMaps.prepare(wake);
    this.foamMaps.prepare(foam, wake);
    const { device, values, timer } = this;
    values[4] = time;
    values[5] = storm;
    values[6] = swell;
    device.queue.writeBuffer(this.now, 0, values);
    const measure = timer !== null && !this.timing;
    const encoder = device.createCommandEncoder({ label: 'sea' });
    for (let level = 0; level < LEVELS; level++) encoder.copyTextureToTexture({ texture: this.textures[0], mipLevel: level }, { texture: this.before, mipLevel: level }, [GRID >> level, GRID >> level, LAYERS]);
    const pass = encoder.beginComputePass(measure ? { timestampWrites: { querySet: timer.set, beginningOfPassWriteIndex: 0, endOfPassWriteIndex: 1 } } : undefined);
    for (const { pipeline, group, x, y, z } of this.passes) {
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, group);
      pass.dispatchWorkgroups(x, y, z);
    }
    this.wakeMaps.encode(pass);
    this.foamMaps.encode(pass);
    pass.end();
    this.foamMaps.keep(encoder);
    if (measure) {
      encoder.resolveQuerySet(timer.set, 0, 2, timer.resolve, 0);
      encoder.copyBufferToBuffer(timer.resolve, 0, timer.read, 0, 16);
    }
    device.queue.submit([encoder.finish()]);
    if (measure) void this.readTimer(timer.read);
  }

  /** Forgets all foam and the wake. */
  clearFoam(): void {
    this.foamMaps.clear();
    this.wakeMaps.clear();
  }

  private async readTimer(buffer: GPUBuffer): Promise<void> {
    this.timing = true;
    try {
      await buffer.mapAsync(GPUMapMode.READ);
      const [from, to] = new BigUint64Array(buffer.getMappedRange());
      this.gpuMs = Number(to - from) / 1e6;
      buffer.unmap();
    } finally {
      this.timing = false;
    }
  }

  private add(code: string, resources: readonly (GPUBuffer | GPUTextureView)[], x: number, y: number, z: number, constants?: Record<string, number>): void {
    const { device } = this;
    const pipeline = device.createComputePipeline({ layout: 'auto', compute: { module: device.createShaderModule({ code }), entryPoint: 'main', constants } });
    const group = device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: resources.map((resource, binding) => ({ binding, resource: resource instanceof GPUBuffer ? { buffer: resource } : resource })),
    });
    this.passes.push({ pipeline, group, x, y, z });
  }
}

/** Lets three.js read a texture that we made ourselves. */
function share(source: GPUTexture): ExternalTexture {
  const texture = new ExternalTexture(source);
  (texture as { isArrayTexture: boolean }).isArrayTexture = true;
  texture.type = HalfFloatType;
  texture.format = RGBAFormat;
  texture.colorSpace = NoColorSpace;
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.anisotropy = 8;
  texture.generateMipmaps = false;
  texture.flipY = false;
  return texture;
}
