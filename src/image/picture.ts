import { acesFilmicToneMapping, agxToneMapping, float, Fn, fract, If, instancedArray, int, interleavedGradientNoise, ivec2, log2, Loop, max, min, mix, mrt, neutralToneMapping, output, perspectiveDepthToViewZ, screenCoordinate, smoothstep, texture, textureLoad, uniform, uv, vec2, vec3, vec4, workingToColorSpace } from 'three/tsl';
import { AdditiveBlending, BlendMode, Color, HalfFloatType, LinearFilter, LinearSRGBColorSpace, MaterialBlending, Matrix4, type Node, NodeMaterial, NearestFilter, NoToneMapping, type PerspectiveCamera, QuadMesh, RenderTarget, type Scene, SRGBColorSpace, type Texture, Vector2, type WebGPURenderer } from 'three/webgpu';
import { lensDrops } from './lens-drops';
import { settings } from '../settings/store';
import { AIR_REACH } from '../scene/beams';
import { solidDepth } from './depth';
import { viewBefore } from './motion';

type Vec2 = Node<'vec2'>;
type Vec3 = Node<'vec3'>;
type Vec4 = Node<'vec4'>;
type Num = Node<'float'>;

/** Share of the new frame in the smoothed picture. The rest is remembered. */
const NEW = 0.09;
/** Every frame looks at a slightly different place inside each dot. After this many frames it starts again. */
const LOOKS = 16;
/** Only things brighter than this glow: lamp glass, the lighthouse lens and the moon. */
const GLOWS = 2.2;
const GLOW_LEVELS = 5;
const GLOW_MOST = 25;
/** Middle brightness of the approved pictures. A darker or brighter view makes the eye adjust. */
const USUAL = 0.0042;
/** The eye makes up for only part of a change, so night stays night. */
const EYE = 0.5;
const METER = { wide: 32, tall: 18 } as const;
const BLUR_STEPS = 8;
const SHARPEN = 0.5;
/** Seconds in which most of the water on the camera dries. */
const LENS_DRIES = 4;
const SOFT_LOOKS = 6;
const CURVES = ['agx', 'aces', 'neutral'];

const BRIGHTNESS = vec3(0.2126, 0.7152, 0.0722);
const light = (colour: Vec3) => colour.dot(BRIGHTNESS) as unknown as Num;

/**
 * Turns the drawn scene into the picture on the screen, in this order: smooth edges from past frames, motion blur, the layer
 * of flying drops, a small glow, the eye that adjusts slowly, the tone curve and grain. Light keeps its full range until the end.
 */
export class Picture {
  /** Set when the view jumps, so nothing is remembered from the old view. */
  cut = true;
  private readonly scene: RenderTarget;
  private readonly drops = new RenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false });
  /** Lit mist, drawn smaller. */
  private readonly air = new RenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false, minFilter: NearestFilter, magFilter: NearestFilter });
  /** The scene with the lit mist in it. */
  private readonly joined = createTarget();
  private past = createTarget();
  private now = createTarget();
  private readonly glows = Array.from({ length: GLOW_LEVELS }, createTarget);
  private readonly outputs = mrt({ output, motion: vec4(0) }).setBlendMode('motion', new BlendMode(MaterialBlending));
  private readonly size = new Vector2(1, 1);
  private readonly straight = new Matrix4();
  private readonly view = new Matrix4();
  private readonly shift = new Matrix4();
  private readonly clearColour = new Color();
  private look = 0;
  private started = false;

  private readonly u = {
    /** From this frame's view to the flat picture of the last one. */
    toBefore: uniform(new Matrix4()),
    /** Half the height and width of the view, one metre away. */
    wide: uniform(new Vector2()),
    jitter: uniform(new Vector2()),
    size: uniform(new Vector2(1, 1)),
    airSize: uniform(new Vector2(1, 1)),
    keep: uniform(0),
    /** 1 when edges are smoothed, 0 to see the plain drawing. */
    smooth: uniform(1),
    rate: uniform(1),
    range: uniform(1),
    exposure: uniform(1),
    glow: uniform(0),
    contrast: uniform(1),
    colour: uniform(1),
    grain: uniform(0),
    blur: uniform(0),
    curve: uniform(0, 'int'),
    seed: uniform(0),
    /** Drops on the camera: how wet the glass is, and their clock. */
    lens: uniform(0),
    lensTime: uniform(0),
  };
  private readonly near = uniform(0.1);
  private readonly far = uniform(1000);
  private readonly pastPicture;
  private readonly nowPicture;
  private readonly glowFrom;
  private readonly glowDot = uniform(new Vector2());
  private readonly eye = instancedArray(1, 'float');
  private readonly meter;
  private readonly join: QuadMesh;
  private readonly resolve: QuadMesh;
  private readonly bright: QuadMesh;
  private readonly shrink: QuadMesh;
  private readonly grow: QuadMesh;
  private readonly finish: QuadMesh;

  constructor(private readonly renderer: WebGPURenderer) {
    renderer.toneMapping = NoToneMapping;
    renderer.outputColorSpace = LinearSRGBColorSpace;
    this.scene = new RenderTarget(1, 1, { count: 2, type: HalfFloatType, depthTexture: solidDepth });
    const [picture, motion] = this.scene.textures;
    picture.name = 'output';
    motion.name = 'motion';
    this.pastPicture = texture(this.past.texture);
    this.nowPicture = texture(this.now.texture);
    this.glowFrom = texture(this.glows[0].texture);
    this.meter = this.createMeter();
    this.resolve = quad('smooth', this.createResolve(this.joined.texture, motion));
    this.join = quad('mist', this.createJoin(picture));
    this.bright = quad('glow start', this.createShrink(this.nowPicture, true));
    this.shrink = quad('glow smaller', this.createShrink(this.glowFrom, false));
    this.grow = quad('glow larger', this.createGrow());
    (this.grow.material as NodeMaterial).blending = AdditiveBlending;
    (this.grow.material as NodeMaterial).transparent = true;
    this.finish = quad('finish', this.createFinish(motion));
  }

  /** Builds all shaders while the loading screen shows. */
  async prepare(scene: Scene, air: Scene, drops: Scene, camera: PerspectiveCamera): Promise<void> {
    const { renderer } = this;
    this.fit();
    renderer.setRenderTarget(this.scene);
    renderer.setMRT(this.outputs);
    await renderer.compileAsync(scene, camera);
    renderer.setMRT(null);
    renderer.setRenderTarget(this.air);
    await renderer.compileAsync(air, camera);
    renderer.setRenderTarget(this.drops);
    await renderer.compileAsync(drops, camera);
    renderer.setRenderTarget(null);
  }

  /** Rain wets the glass of the camera at once. It dries slowly. */
  wetLens(rain: number, delta: number): void {
    const { lens, lensTime } = this.u;
    lens.value = Math.max(rain, lens.value * Math.exp(-delta / LENS_DRIES) - delta * 0.01);
    if (lens.value < 0.01) lens.value = 0;
    lensTime.value = (lensTime.value + delta) % 1000;
  }

  /** Forgets everything seen so far, so the eye gets used to the next picture at once. */
  forget(): void {
    this.u.lens.value = this.u.lensTime.value = 0;
    this.started = false;
    this.cut = true;
  }

  /** Draws the scene, then the lit mist and the drops, then the finished picture on the screen. */
  render(scene: Scene, air: Scene, drops: Scene, camera: PerspectiveCamera, exposure: number, delta: number): void {
    const { renderer, u } = this;
    this.fit();
    this.straight.copy(camera.projectionMatrix);
    this.view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    if (this.cut || !this.started) viewBefore.value.copy(this.view);
    u.toBefore.value.multiplyMatrices(viewBefore.value, camera.matrixWorld);
    u.wide.value.set(1 / this.straight.elements[0], 1 / this.straight.elements[5]);
    this.near.value = camera.near;
    this.far.value = camera.far;
    this.read(exposure, delta);

    this.move(camera);
    renderer.getClearColor(this.clearColour);
    renderer.setRenderTarget(this.scene);
    renderer.setMRT(this.outputs);
    renderer.render(scene, camera);
    renderer.setMRT(null);
    renderer.setRenderTarget(this.air);
    renderer.render(air, camera);
    this.draw(this.join, this.joined);
    camera.projectionMatrix.copy(this.straight);
    camera.projectionMatrixInverse.copy(this.straight).invert();

    [this.past, this.now] = [this.now, this.past];
    this.pastPicture.value = this.past.texture;
    this.nowPicture.value = this.now.texture;
    this.draw(this.resolve, this.now);
    renderer.compute(this.meter);

    renderer.setRenderTarget(this.drops);
    renderer.render(drops, camera);
    if (u.glow.value > 0) this.drawGlow();
    this.draw(this.finish, null);
    viewBefore.value.copy(this.view);
    this.cut = false;
    this.started = true;
  }

  private read(exposure: number, delta: number): void {
    const { u } = this;
    u.exposure.value = exposure;
    u.smooth.value = settings.str('quality.antialias') === 'off' ? 0 : 1;
    u.keep.value = !this.cut && this.started ? 1 : 0;
    // A freshly started storm has eyes that are used to the dark.
    u.rate.value = this.started ? 1 - Math.exp(-delta / Math.max(0.1, settings.num('image.adaptSpeed'))) : 1;
    u.range.value = settings.num('image.adaptRange');
    u.glow.value = settings.num('image.bloom');
    u.contrast.value = settings.num('image.contrast');
    u.colour.value = settings.num('image.saturation');
    u.grain.value = settings.num('image.grain');
    u.blur.value = settings.num('image.motionBlur');
    u.curve.value = CURVES.indexOf(settings.str('image.toneCurve'));
    u.seed.value = (u.seed.value + 1) % 1024;
  }

  /** Moves the view by less than one dot. */
  private move(camera: PerspectiveCamera): void {
    const { jitter, smooth } = this.u;
    if (smooth.value === 0) {
      jitter.value.set(0, 0);
      return;
    }
    this.look = (this.look % LOOKS) + 1;
    jitter.value.set(halton(this.look, 2) - 0.5, halton(this.look, 3) - 0.5);
    this.shift.makeTranslation((-2 * jitter.value.x) / this.size.x, (2 * jitter.value.y) / this.size.y, 0);
    camera.projectionMatrix.premultiply(this.shift);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  }

  private fit(): void {
    const { size } = this;
    const { x, y } = size;
    this.renderer.getDrawingBufferSize(size);
    const part = settings.num('quality.beamScale');
    const wide = Math.ceil(size.x * part);
    if (size.x === x && size.y === y && this.air.width === wide) return;
    this.air.setSize(wide, Math.ceil(size.y * part));
    this.u.airSize.value.set(this.air.width, this.air.height);
    for (const target of [this.scene, this.joined, this.drops, this.past, this.now]) target.setSize(size.x, size.y);
    this.glows.forEach((target, i) => target.setSize(Math.max(1, size.x >> (i + 1)), Math.max(1, size.y >> (i + 1))));
    this.u.size.value.copy(size);
    this.cut = true;
  }

  private draw(pass: QuadMesh, target: RenderTarget | null): void {
    this.renderer.setRenderTarget(target);
    pass.render(this.renderer);
  }

  private drawGlow(): void {
    const { renderer, glows } = this;
    this.draw(this.bright, glows[0]);
    for (let i = 1; i < GLOW_LEVELS; i++) {
      this.from(glows[i - 1]);
      this.draw(this.shrink, glows[i]);
    }
    renderer.autoClear = false;
    for (let i = GLOW_LEVELS - 1; i > 0; i--) {
      this.from(glows[i]);
      this.draw(this.grow, glows[i - 1]);
    }
    renderer.autoClear = true;
  }

  private from(target: RenderTarget): void {
    this.glowFrom.value = target.texture;
    this.glowDot.value.set(1 / target.width, 1 / target.height);
  }

  /** Where a dot was in the last frame if it did not move by itself. Built from metres, because raw depth is too coarse far away. */
  private before(seen: Vec2, depth: Num): Vec4 {
    const far = perspectiveDepthToViewZ(depth, this.near, this.far).negate();
    return this.u.toBefore.mul(vec4(vec3(seen.mul(this.u.wide), -1).mul(far), 1)) as unknown as Vec4;
  }

  /**
   * Adds the lit mist to the scene. The small picture is grainy, because every dot of it looks at other places in the mist.
   * Nine dots together have no grain left. Only dots about as far away count, so the mist does not leak over edges.
   */
  private createJoin(picture: Texture): Vec4 {
    const { u } = this;
    return Fn(() => {
      const dot = ivec2(uv().mul(u.size)).toVar();
      const deep = perspectiveDepthToViewZ(textureLoad(solidDepth, dot).x, this.near, this.far).negate().min(AIR_REACH).toVar();
      const here = uv().mul(u.airSize).toVar();
      const middle = here.floor().toVar();
      const sum = vec4(0).toVar();
      for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) {
        const at = middle.add(vec2(x, y)).clamp(vec2(0), u.airSize.sub(1)).toVar();
        const mist = textureLoad(this.air.texture, ivec2(at)).toVar();
        const off = middle.add(vec2(x + 0.5, y + 0.5)).sub(here).toVar();
        const same = mist.w.sub(deep).abs().div(deep.mul(0.05).add(0.1)).negate().exp().add(1e-4);
        sum.addAssign(vec4(mist.xyz, 1).mul(same.mul(off.dot(off).mul(-0.45).exp())));
      }
      return vec4(textureLoad(picture, dot).xyz.add(sum.xyz.div(sum.w)), 1);
    })() as unknown as Vec4;
  }

  /** The smoothed picture: this frame, and where it still fits, the frames before it. */
  private createResolve(picture: Texture, motion: Texture): Vec4 {
    const { u } = this;
    // Very bright dots are pressed together while mixing, or one lamp would flicker over its neighbours.
    const press = (c: Vec3) => c.div(max(max(c.x, c.y), c.z).mul(4).add(1)) as unknown as Vec3;
    const release = (c: Vec3) => c.div(max(max(c.x, c.y), c.z).mul(4).oneMinus().max(0.001)) as unknown as Vec3;
    return Fn(() => {
      const last = ivec2(u.size).sub(1).toVar();
      const here = uv().mul(u.size).toVar();
      const dot = ivec2(here).toVar();
      const sum = vec4(0).toVar();
      const mean = vec3(0).toVar();
      const square = vec3(0).toVar();
      const depth = float(2).toVar();
      const nearest = dot.toVar();
      for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) {
        const at = ivec2(vec2(dot.add(ivec2(x, y))).clamp(vec2(0), vec2(last))).toVar();
        const c = press(textureLoad(picture, at).xyz.max(0).min(500) as unknown as Vec3).toVar();
        const off = vec2(at).add(0.5).add(u.jitter).sub(here).toVar();
        sum.addAssign(vec4(c, 1).mul(off.dot(off).mul(-2.3).exp()));
        mean.addAssign(c);
        square.addAssign(c.mul(c));
        const z = textureLoad(solidDepth, at).x.toVar();
        If(z.lessThan(depth), () => { depth.assign(z); nearest.assign(at); });
      }
      const fresh = sum.xyz.div(sum.w).toVar();
      mean.divAssign(9);
      const spread = square.div(9).sub(mean.mul(mean)).max(0).sqrt().toVar();

      const flat = vec2(nearest).add(0.5).add(u.jitter).div(u.size).toVar();
      const seen = vec2(flat.x.mul(2).sub(1), flat.y.mul(-2).add(1)).toVar();
      const then = this.before(seen as unknown as Vec2, depth as unknown as Num).toVar();
      const went = seen.sub(then.xy.div(then.w)).sub(textureLoad(motion, nearest).xy).toVar();
      const old = uv().sub(went.mul(vec2(0.5, -0.5))).toVar();
      const inside = old.x.min(old.y).greaterThan(0).and(old.x.max(old.y).lessThan(1)).and(then.w.greaterThan(0));

      const pastColour = press(sharpRead(this.pastPicture as never, old as unknown as Vec2, u.size as unknown as Vec2).max(0) as unknown as Vec3).toVar();
      // What was there before must still fit between its new neighbours.
      const room = spread.mul(1.15).add(1e-5).toVar();
      const over = pastColour.sub(mean).toVar();
      const most = max(max(over.x.abs().div(room.x), over.y.abs().div(room.y)), over.z.abs().div(room.z));
      pastColour.assign(mean.add(over.div(most.max(1))));
      const share = mix(float(1), float(NEW).add(textureLoad(motion, nearest).z).add(went.mul(u.size).length().mul(0.0015)).min(0.4), u.keep.mul(inside.select(float(1), float(0))));
      const smoothed = release(mix(pastColour, fresh, share) as unknown as Vec3);
      return vec4(mix(textureLoad(picture, dot).xyz, smoothed, u.smooth), 1);
    })() as unknown as Vec4;
  }

  /** Looks at a grid of dots and slowly moves the eye towards what it sees. */
  private createMeter() {
    const { u, eye } = this;
    return Fn(() => {
      const sum = float(0).toVar();
      Loop({ start: int(0), end: int(METER.wide * METER.tall), type: 'int', condition: '<' }, ({ i }) => {
        const at = vec2(float(i.mod(METER.wide)).add(0.5).div(METER.wide), float(i.div(METER.wide)).add(0.5).div(METER.tall));
        const c = textureLoad(this.nowPicture, ivec2(at.mul(u.size))).xyz;
        // Lamps and beams count no more than a bright wave, so a passing beam does not make the picture pulse.
        sum.addAssign(log2(light(c as unknown as Vec3).clamp(0.0004, 0.06)));
      });
      const wanted = float(Math.log2(USUAL)).sub(sum.div(METER.wide * METER.tall)).mul(EYE).clamp(u.range.negate(), u.range);
      const now = eye.element(0);
      now.assign(mix(now, wanted, u.rate).clamp(u.range.negate(), u.range));
    })().compute(1);
  }

  private createShrink(from: typeof this.nowPicture, first: boolean): Vec4 {
    return Fn(() => {
      const step = first ? vec2(1).div(this.u.size) : this.glowDot;
      const read = (x: number, y: number) => from.sample(uv().add(vec2(x, y).mul(step))).xyz;
      const c = read(-1, -1).add(read(1, -1)).add(read(-1, 1)).add(read(1, 1)).div(4).toVar();
      if (!first) return vec4(c, 1);
      const strength = max(max(c.x, c.y), c.z).toVar();
      return vec4(c.mul(smoothstep(GLOWS, GLOWS * 2, strength)).mul(min(float(1), float(GLOW_MOST).div(strength.max(0.001)))), 1);
    })() as unknown as Vec4;
  }

  private createGrow(): Vec4 {
    return Fn(() => {
      const c = vec3(0).toVar();
      for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) c.addAssign(this.glowFrom.sample(uv().add(vec2(x, y).mul(this.glowDot))).xyz.mul((x === 0 ? 2 : 1) * (y === 0 ? 2 : 1)));
      return vec4(c.div(16), 1);
    })() as unknown as Vec4;
  }

  private createFinish(motion: Texture): Vec4 {
    const { u } = this;
    return Fn(() => {
      const at = uv().toVar();
      const drop = vec4(0).toVar();
      If(u.lens.greaterThan(0), () => {
        const tall = u.size.x.div(u.size.y);
        drop.assign(lensDrops(vec2(at.x.mul(tall), at.y.oneMinus()) as unknown as Vec2, u.lens as unknown as Num, u.lensTime as unknown as Num));
        at.assign(at.add(vec2(drop.x.div(tall), drop.y.negate())).clamp(0.002, 0.998));
      });
      const colour = this.nowPicture.sample(at).xyz.toVar();
      // Mixing frames softens a little. This brings it back, without going past the neighbours.
      const dots = vec2(1).div(u.size).toVar();
      const beside = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([x, y]) => this.nowPicture.sample(at.add(vec2(x, y).mul(dots))).xyz.toVar() as unknown as Vec3);
      const around = beside[0].add(beside[1]).add(beside[2]).add(beside[3]).div(4);
      const low = beside.reduce((a, b) => a.min(b) as unknown as Vec3, colour as unknown as Vec3);
      const high = beside.reduce((a, b) => a.max(b) as unknown as Vec3, colour as unknown as Vec3);
      colour.assign(colour.add(colour.sub(around).mul(u.smooth.mul(SHARPEN))).clamp(low, high));
      If(u.blur.greaterThan(0), () => {
        const dot = ivec2(at.mul(u.size)).toVar();
        const seen = vec2(at.x.mul(2).sub(1), at.y.mul(-2).add(1)).toVar();
        const then = this.before(seen as unknown as Vec2, textureLoad(solidDepth, dot).x as unknown as Num).toVar();
        const way = seen.sub(then.xy.div(then.w)).sub(textureLoad(motion, dot).xy).mul(vec2(0.5, -0.5)).mul(u.blur).toVar();
        way.mulAssign(min(float(1), float(0.04).div(way.length().max(1e-5))));
        const noise = interleavedGradientNoise(screenCoordinate.xy).sub(0.5);
        for (let i = 0; i < BLUR_STEPS; i++) colour.addAssign(this.nowPicture.sample(at.add(way.mul(noise.add(i + 0.5).div(BLUR_STEPS).sub(0.5)))).xyz);
        colour.divAssign(BLUR_STEPS + 1);
      });
      const drops = texture(this.drops.texture, at).toVar();
      colour.assign(colour.mul(drops.w.oneMinus()).add(drops.xyz));
      // A drop so close to the lens is never sharp, and its rim sends light past the camera.
      If(drop.z.greaterThan(0.01), () => {
        const soft = colour.toVar();
        for (let i = 0; i < SOFT_LOOKS; i++) {
          const turn = (i / SOFT_LOOKS) * Math.PI * 2;
          const near = at.add(vec2(Math.cos(turn), Math.sin(turn)).mul(i % 2 ? 0.012 : 0.006)).toVar();
          const flying = texture(this.drops.texture, near).toVar();
          soft.addAssign(this.nowPicture.sample(near).xyz.mul(flying.w.oneMinus()).add(flying.xyz));
        }
        colour.assign(mix(colour, soft.div(SOFT_LOOKS + 1), drop.z).mul(drop.w.mul(-0.45).add(1.25)));
      });
      If(u.glow.greaterThan(0), () => { colour.addAssign(texture(this.glows[0].texture, at).xyz.mul(u.glow).mul(0.2)); });

      const exposure = u.exposure.mul(this.eye.toReadOnly().element(0).exp2()).toVar();
      colour.assign(mix(vec3(light(colour as unknown as Vec3)), colour, u.colour).max(0));
      // Contrast turns round a middle grey, so the whole picture does not get brighter or darker.
      const middle = float(0.09).div(exposure);
      colour.assign(colour.div(middle).pow(vec3(u.contrast)).mul(middle));
      const shown = vec3(0).toVar();
      const curve = (map: typeof agxToneMapping) => (map as unknown as (c: Vec3, e: Num) => Vec3)(colour as unknown as Vec3, exposure as unknown as Num);
      If(u.curve.equal(int(0)), () => { shown.assign(curve(agxToneMapping)); })
        .ElseIf(u.curve.equal(int(1)), () => { shown.assign(curve(acesFilmicToneMapping)); })
        .Else(() => { shown.assign(curve(neutralToneMapping)); });
      const screen = workingToColorSpace(vec4(shown.clamp(), 1) as never, SRGBColorSpace) as unknown as Vec4;
      const seed = vec2(u.seed.mul(5.588), u.seed.mul(3.127)).toVar();
      const noise = (n: number) => interleavedNoise(screenCoordinate.xy.add(seed.mul(n)) as unknown as Vec2);
      const grain = noise(1).add(noise(1.7)).sub(1).toVar();
      // Film shows most grain in the middle tones. The last part is half a step of the screen, which hides bands in dark sky.
      const strength = u.grain.mul(0.16).mul(smoothstep(-0.05, 0.25, light(shown as unknown as Vec3))).add(1 / 255);
      return vec4(screen.xyz.add(grain.mul(strength)), 1);
    })() as unknown as Vec4;
  }
}

const interleavedNoise = (at: Vec2) => fract(fract(at.dot(vec2(0.06711056, 0.00583715))).mul(52.9829189)) as unknown as Num;

/** Reads between dots with a curve that keeps edges sharp. Plain reading would blur a little more every frame. */
function sharpRead(picture: { sample(at: Vec2): Vec4 }, at: Vec2, size: Vec2): Vec3 {
  const place = at.mul(size).toVar();
  const middle = place.sub(0.5).floor().add(0.5).toVar();
  const f = place.sub(middle).toVar();
  const w0 = f.mul(f.mul(f.mul(-0.5).add(1)).sub(0.5)).toVar();
  const w1 = f.mul(f).mul(f.mul(1.5).sub(2.5)).add(1).toVar();
  const w2 = f.mul(f.mul(f.mul(-1.5).add(2)).add(0.5)).toVar();
  const w3 = f.mul(f).mul(f.mul(0.5).sub(0.5)).toVar();
  const w12 = w1.add(w2).toVar();
  const a = middle.sub(1).div(size).toVar();
  const b = middle.add(w2.div(w12)).div(size).toVar();
  const c = middle.add(2).div(size).toVar();
  const read = (x: Num, y: Num, w: Num) => vec4(picture.sample(vec2(x, y)).xyz, 1).mul(w);
  const sum = read(b.x as Num, a.y as Num, w12.x.mul(w0.y) as Num)
    .add(read(a.x as Num, b.y as Num, w0.x.mul(w12.y) as Num))
    .add(read(b.x as Num, b.y as Num, w12.x.mul(w12.y) as Num))
    .add(read(c.x as Num, b.y as Num, w3.x.mul(w12.y) as Num))
    .add(read(b.x as Num, c.y as Num, w12.x.mul(w3.y) as Num)).toVar();
  return sum.xyz.div(sum.w) as unknown as Vec3;
}

function createTarget(): RenderTarget {
  return new RenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter });
}

function quad(name: string, colour: Vec4): QuadMesh {
  const material = new NodeMaterial();
  material.name = name;
  material.fragmentNode = colour;
  return new QuadMesh(material);
}

/** Evenly spread numbers between 0 and 1. */
function halton(index: number, base: number): number {
  let result = 0;
  for (let i = index, f = 1 / base; i > 0; i = Math.floor(i / base), f /= base) result += (i % base) * f;
  return result;
}
