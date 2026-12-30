import { bool, cameraPosition, float, Fn, fract, hash, If, int, mix, positionWorld, sin, smoothstep, texture, uniform, vec2, vec3, vec4 } from 'three/tsl';
import { Color, type MeshBasicNodeMaterial, type Node, Vector2, Vector3 } from 'three/webgpu';
import { besideHull, STEM, STERN } from '../boat/shape';
import { RAD } from '../core/math';
import { reportsMotion } from '../image/motion';
import type { Weather } from '../core/weather';
import { beamStrength, forLamps, forSignals, moonOnWater, night, skyColour } from '../scene/night';
import { gustAt, inSquall } from '../scene/gust-map';
import { settings } from '../settings/store';
import { FOAM_WIDER } from './foam-maps';
import { inLayer, type SeaSurface } from './surface';
import { levelTintFor } from './tint';
import type { Waves } from './waves';

type Vec3 = Node<'vec3'>;
type Num = Node<'float'>;

/** Storm water is less clear than pure water. This much is lost on top of the slider values, per metre. */
const CLOUDY = new Vector3(0.02, 0.02, 0.1);
/** Crests are full of tiny life and bubbles, so the light through them is green, not blue. */
const CREST_GREEN = vec3(0, 0.02, 0.13);
/** Light thrown back by the water itself, per metre. */
const SCATTER = 0.00032;
/** Slider colour that leaves the water as it is. */
const BODY = new Color('#071412');
const RIPPLES_TO = 45;
const RINGS_TO = 60;
/** Glitter changes from frame to frame, so the smoothed picture may remember only a few frames of it. */
const GLITTERS = 0.1;
/** The sea stops this far inside the outer plates, metres, so no gap shows. */
const IN_THE_PLATES = 0.035;
/** Sea that stands higher than the rail leans in over it, this much for every metre, so you never look in under it. */
const LEANS_IN = 2.2;

/** The night surface of the sea: mirror, glitter, dark green body, glowing crests and foam. */
export class Water {
  private readonly u = {
    showLevels: uniform(0),
    mirror: uniform(0.02),
    scatter: uniform(new Vector3()),
    rough: uniform(0.08),
    absorb: uniform(new Vector3()),
    glow: uniform(0.35),
    ripples: uniform(1),
    gusts: uniform(1),
    /** How much the wind changes in a gust. */
    gustiness: uniform(0.2),
    wind: uniform(new Vector2(1, 0)),
    time: uniform(0),
    rings: uniform(0),
    foamShift: uniform(new Vector2()),
    foamMiddle: uniform(new Vector2()),
    foamSize: uniform(500),
    foamAmount: uniform(1),
    foamWhite: uniform(0.6),
    foamThick: uniform(0.25),
    lace: uniform(2.4),
    streaks: uniform(0.8),
    streakGap: uniform(18),
    /** Part of a far sea covered by old foam, where none is remembered. */
    farFoam: uniform(0.1),
    rub: uniform(0),
  };

  private readonly body = new Color();

  constructor(private readonly sea: SeaSurface, mirror: Node<'vec4'>) {
    this.dress(sea.mesh.material, mirror);
    reportsMotion(sea.mesh.material, sea.before as unknown as Vec3, GLITTERS);
  }

  update(time: number, weather: Weather, waves: Waves, eye: Vector3): void {
    const { u } = this;
    u.showLevels.value = settings.bool('quality.showLodColours') ? 1 : 0;
    u.mirror.value = settings.num('sea.reflection');
    this.body.set(settings.str('sea.bodyColour'));
    u.scatter.value.set(this.body.r / BODY.r, this.body.g / BODY.g, this.body.b / BODY.b).multiplyScalar(SCATTER);
    u.rough.value = settings.num('sea.roughness');
    u.absorb.value.set(settings.num('sea.absorbRed'), settings.num('sea.absorbGreen'), settings.num('sea.absorbBlue')).add(CLOUDY);
    u.glow.value = settings.num('sea.crestGlow');
    u.ripples.value = settings.num('sea.rippleStrength');
    u.gusts.value = settings.num('sea.gustRipples');
    u.gustiness.value = Math.min(1, weather.gustRange / Math.max(weather.meanWind, 1) / 0.3);
    // Foam lines follow the steady wind, not each gust.
    const from = settings.num('storm.windDirection') * RAD;
    u.wind.value.set(-Math.sin(from), Math.cos(from));
    u.time.value = time % 1000;
    u.rings.value = settings.num('rain.rings') * weather.rain * 1.4;
    u.foamShift.value.set(waves.foam.shiftX, waves.foam.shiftZ);
    u.foamMiddle.value.set(eye.x, eye.z);
    u.foamSize.value = waves.foam.size;
    u.foamAmount.value = settings.num('foam.amount');
    u.foamWhite.value = settings.num('foam.brightness');
    u.foamThick.value = settings.num('foam.thickness');
    u.lace.value = settings.num('foam.laceSize');
    u.streaks.value = settings.num('foam.streaks') * Math.min(1, weather.meanWind / 18);
    u.streakGap.value = settings.num('foam.streakSpacing');
    const { wake } = waves;
    this.sea.wakeMiddle.value.set(wake.x, wake.z);
    this.sea.wakeHeight.value = wake.strength;
    u.rub.value = Math.min(1, wake.strength) * Math.min(0.9, 0.35 + wake.speed * 0.14);
    u.farFoam.value = Math.min(0.5, 0.012 * weather.waveHeight);
  }

  private dress(material: MeshBasicNodeMaterial, mirror: Node<'vec4'>): void {
    const { u, sea } = this;
    // No sea inside the boat. What comes over the rail is drawn by the deck water.
    material.maskNode = Fn(() => {
      const shown = bool(true).toVar();
      If(positionWorld.distance(night.boat).lessThan(16), () => {
        const at = night.toBoat.mul(vec4(positionWorld, 1)).xyz.toVar() as unknown as Vec3;
        const beside = besideHull(at).toVar();
        const line = beside.y.max(0).mul(-LEANS_IN).sub(IN_THE_PLATES);
        shown.assign(at.x.lessThan(STERN).or(at.x.greaterThan(STEM)).or(beside.x.greaterThan(line)));
      });
      return shown;
    })();
    material.colorNode = Fn(() => {
      const place = positionWorld.toVar();
      const away = place.distance(cameraPosition).toVar();
      const toEye = cameraPosition.sub(place).div(away).toVar() as unknown as Vec3;
      const small = this.ripples(away as unknown as Num);
      const { normal, fold, unseen } = sea.shape(toEye, small.slope);
      const colour = vec3(0).toVar();
      If(night.day.greaterThan(0.5), () => {
        // Plain grey, so only the shape shows.
        const sun = normal.dot(vec3(-0.75, 0.42, 0.5).normalize()).max(0);
        colour.assign(mix(mix(vec3(0.11, 0.135, 0.135), levelTintFor(sea.level), u.showLevels), vec3(0.5), smoothstep(0.35, 0.05, fold)).mul(sun.mul(1.08).add(0.17)));
      }).Else(() => {
        colour.assign(this.nightColour(place as unknown as Vec3, away as unknown as Num, toEye, normal as unknown as Vec3, fold as unknown as Num, unseen.add(small.gust) as unknown as Num, mirror));
      });
      return vec4(colour, 1);
    })();
  }

  /** Ripples and rain rings close to you, and dark gust patches out to the far sea. */
  private ripples(away: Num): { slope: Node<'vec2'>; gust: Num } {
    const { u, sea } = this;
    const { calm, maps } = sea;
    const slope = vec2(0).toVar();
    // The same gusts that push the boat roughen the water on their way. A squall roughens all of it.
    const squall = inSquall(calm as unknown as Node<'vec2'>).toVar();
    const gust = smoothstep(-0.05, 0.75, gustAt(calm as unknown as Node<'vec2'>)).mul(u.gustiness.mul(0.6).add(0.55)).add(squall.mul(0.7)).mul(u.gusts).toVar();
    If(away.lessThan(RIPPLES_TO), () => {
      const fade = smoothstep(RIPPLES_TO, RIPPLES_TO * 0.2, away);
      const drift = u.wind.mul(u.time.mul(0.45));
      const one = texture(maps.slope, inLayer(calm.sub(drift).mul(5.3) as unknown as Node<'vec2'>, 3)).depth(int(3)).xy;
      const two = texture(maps.slope, inLayer(calm.sub(drift.mul(0.6)).yx.mul(11.7) as unknown as Node<'vec2'>, 3)).depth(int(3)).yx;
      slope.addAssign(one.mul(0.28).add(two.mul(0.18)).mul(fade).mul(u.ripples).mul(gust.mul(0.8).add(0.7)));
    });
    If(u.rings.greaterThan(0.01).and(away.lessThan(RINGS_TO)), () => {
      for (const [size, start] of [[0.31, 0], [0.43, 17]] as const) {
        const cell = calm.div(size).add(start);
        const id = cell.floor();
        const seed = hash(id.x.add(4096).mul(97).add(id.y.add(4096).mul(8191)));
        const age = fract(u.time.mul(1.4).add(seed.mul(7))).toVar();
        const turn = hash(seed.mul(9999).add(u.time.mul(1.4).add(seed.mul(7)).floor()));
        const from = fract(cell).sub(vec2(turn.mul(0.4).add(0.3), fract(turn.mul(37)).mul(0.4).add(0.3))).toVar();
        const far = from.length().max(0.001);
        const ring = far.sub(age.mul(0.3));
        const wave = sin(ring.mul(70)).mul(ring.mul(ring).mul(-900).exp()).mul(age.oneMinus());
        slope.addAssign(from.div(far).mul(wave).mul(0.9).mul(u.rings.min(1)).mul(turn.lessThan(u.rings).select(1, 0)).mul(smoothstep(RINGS_TO, RINGS_TO * 0.4, away)));
      }
    });
    // Heavy rain beats the water rough and dull, also where the rings are too small to see.
    return { slope: slope as unknown as Node<'vec2'>, gust: gust.mul(0.035).add(u.rings.min(1).mul(0.012)) as unknown as Num };
  }

  private nightColour(place: Vec3, away: Num, toEye: Vec3, normal: Vec3, fold: Num, unseen: Num, mirrored: Node<'vec4'>): Vec3 {
    const { u } = this;
    const facing = normal.dot(toEye).max(0.03).toVar();
    // Beckmann glitter: this is the share of tiny mirrors that send a light straight to your eye.
    const spread = unseen.add(u.rough.mul(u.rough)).clamp(0.0004, 0.4).toVar();
    const fresnel = (c: Num) => u.mirror.add(u.mirror.oneMinus().mul(c.clamp().oneMinus().pow(5)));
    // At a low angle, waves stand in front of each other. This is how much they hide.
    const hidden = (c: Num, wide: Num) => {
      const a = c.div(wide.mul(c.mul(c).oneMinus().max(0.0001)).sqrt()).min(1.6).toVar();
      return a.mul(a).mul(0.396).sub(a.mul(1.259)).add(1).div(a.mul(3.535).add(a.mul(a).mul(2.181)));
    };
    const glitter = (way: Vec3, soft: Num): Num => {
      const middle = way.add(toEye).normalize().toVar();
      const level = normal.dot(middle).max(0.001);
      const square = level.mul(level).toVar();
      const wide = spread.add(soft);
      const share = square.oneMinus().div(square).div(wide).negate().exp().div(wide.mul(square).mul(square));
      const lit = normal.dot(way).max(0).toVar();
      const seen = hidden(facing as unknown as Num, wide as unknown as Num).add(hidden(lit.max(0.02) as unknown as Num, wide as unknown as Num)).add(1);
      return share.mul(fresnel(middle.dot(toEye) as unknown as Num)).mul(smoothstep(0, 0.06, lit)).div(facing.mul(4).mul(seen)).toVar() as unknown as Num;
    };

    const foam = this.foam(away, fold, this.rub(place));
    const thickness = foam.fresh.mul(u.foamThick).mul(4);
    const foamFace = normal.add(vec3(foam.bump.x, 0, foam.bump.y).mul(thickness.add(0.15))).normalize().toVar() as unknown as Vec3;

    const shine = vec3(0).toVar();
    const onWater = night.sky.toVar();
    const onFoam = night.sky.mul(foamFace.y.mul(0.4).add(0.6)).toVar();
    const through = vec3(0).toVar();
    // Thin water at the top of a wave lets light through. A tight fold means a thin crest.
    const thin = smoothstep(0.95, 0.45, fold).mul(smoothstep(-1, 4, place.y)).toVar();
    const add = (way: Vec3, light: Vec3, soft: Num) => {
      const lit = normal.dot(way).max(0);
      shine.addAssign(light.mul(glitter(way, soft)).min(vec3(40)));
      onWater.addAssign(light.mul(lit));
      onFoam.addAssign(light.mul(foamFace.dot(way).mul(0.8).add(0.2).max(0)));
      const behind = toEye.dot(way).negate().mul(0.5).add(0.5).pow(4);
      through.addAssign(light.mul(behind));
    };
    // Moonlight comes down through the gaps in the clouds, in patches that cross the sea.
    add(night.moonWay as unknown as Vec3, night.moon.mul(moonOnWater(place)) as unknown as Vec3, float(0) as unknown as Num);
    forLamps(place, (way, strength) => add(way, night.lampColour.mul(strength) as unknown as Vec3, float(0.004) as unknown as Num), true);
    forSignals(place, (way, light) => add(way, light, float(0.004) as unknown as Num));
    const beam = beamStrength(place).toVar();
    If(beam.greaterThan(0.0005), () => add(night.tower.sub(place).normalize().toVar() as unknown as Vec3, night.beamColour.mul(beam) as unknown as Vec3, float(0.002) as unknown as Num));

    const back = toEye.negate().reflect(normal).toVar();
    back.y.assign(back.y.abs().add(spread.sqrt().mul(0.3)));
    // The rougher the water, the softer the sky in it.
    const above = skyColour(back.normalize() as unknown as Vec3, spread.sqrt().mul(120).log2().clamp(1, 6) as unknown as Num);
    const seen = mix(above, mirrored.xyz, mirrored.w);
    // Rough water mirrors less at a low angle, because its waves hide each other.
    const share = u.mirror.add(u.mirror.oneMinus().mul(facing.oneMinus().pow(5)).div(spread.sqrt().mul(5).add(1))).toVar();
    const body = onWater.mul(u.scatter.div(u.absorb));
    const crest = through.mul(u.absorb.add(CREST_GREEN).mul(mix(float(9), 2.2, thin)).negate().exp()).mul(thin).mul(u.glow).mul(0.28);
    const water = seen.mul(share).add(shine).add(body.add(crest).mul(share.oneMinus()));
    // Air bubbles under and round the foam turn the water a paler grey green.
    const milky = onFoam.mul(vec3(0.05, 0.085, 0.075)).mul(foam.under);
    return mix(water.add(milky), onFoam.mul(u.foamWhite).mul(foam.grain), foam.cover) as unknown as Vec3;
  }

  /** White line where the sea rubs along the hull. */
  private rub(place: Vec3): Num {
    const rub = float(0).toVar();
    If(this.u.rub.greaterThan(0).and(place.distance(night.boat).lessThan(16)), () => {
      const at = night.toBoat.mul(vec4(place, 1)).xyz.toVar() as unknown as Vec3;
      const inLength = smoothstep(STERN - 0.4, STERN, at.x).mul(smoothstep(STEM + 0.3, STEM, at.x));
      rub.assign(smoothstep(0.55, 0.05, besideHull(at).x).mul(inLength).mul(smoothstep(-12, 9, at.x).mul(0.5).add(0.5)).mul(this.u.rub));
    });
    return rub as unknown as Num;
  }

  /** Foam at this piece of water: how much is covered, how fresh it is, and how bumpy. */
  private foam(away: Num, fold: Num, rub: Num) {
    const { u, sea } = this;
    const at = sea.calm.sub(u.foamShift).toVar();
    const wideSize = u.foamSize.mul(FOAM_WIDER);
    const middle = sea.calm.sub(u.foamMiddle).abs().toVar();
    const out = middle.x.max(middle.y).toVar();
    const sharp = texture(sea.maps.foam, at.div(u.foamSize)).depth(int(0)).xy;
    const wide = texture(sea.maps.foam, at.div(wideSize)).depth(int(1)).xy;
    const known = mix(sharp, wide, smoothstep(u.foamSize.mul(0.38), u.foamSize.mul(0.48), out));
    const guess = vec2(0, u.farFoam);
    const foam = mix(known, guess, smoothstep(wideSize.mul(0.38), wideSize.mul(0.48), out)).mul(u.foamAmount).toVar();
    // The map is too coarse for the thin white line along the steel.
    foam.x.assign(foam.x.max(rub));

    const along = vec2(at.dot(u.wind), at.dot(vec2(u.wind.y.negate(), u.wind.x))).toVar();
    const pattern = (uv: Node<'vec2'>) => texture(sea.maps.pattern, uv).depth(int(0)).xyz;
    const tile = u.lace.mul(3.75).toVar();
    const pulled = vec2(along.x.mul(mix(float(0.8), 0.4, u.streaks)), along.y).toVar();
    const near = pattern(pulled.div(tile) as unknown as Node<'vec2'>).toVar();
    const large = pattern(pulled.div(tile.mul(4.3)).add(0.37) as unknown as Node<'vec2'>).toVar();
    const fine = pattern(at.div(tile.mul(0.23)) as unknown as Node<'vec2'>).toVar();
    // Long lines along the wind, where the wind gathers old foam.
    const lines = pattern(vec2(along.x.div(u.streakGap.mul(48)), along.y.div(u.streakGap.mul(5))) as unknown as Node<'vec2'>).y;
    const gather = mix(float(1), smoothstep(0.38, 0.66, lines).mul(1.7).add(0.12), u.streaks);

    // Fresh foam is thick and torn at its edge. Old foam thins from patches to lace to nothing.
    const torn = near.y.sub(0.5).mul(0.7).add(fine.y.sub(0.5).mul(0.5)).add(large.y.sub(0.5).mul(0.6)).add(near.x.sub(0.35).mul(0.5)).add(fine.x.sub(0.35).mul(0.25));
    const fresh = smoothstep(0.42, 0.85, foam.x.add(torn).add(smoothstep(0.6, 0.3, fold).mul(0.25))).mul(smoothstep(0.02, 0.2, foam.x)).toVar();
    const oldAmount = foam.y.mul(gather).clamp().toVar();
    const web = near.x.mul(0.62).add(large.x.mul(0.22)).add(fine.x.mul(0.2)).add(large.y.sub(0.5).mul(0.6)).add(near.y.sub(0.5).mul(0.35)).toVar();
    const open = mix(float(0.72), 0.12, oldAmount.sqrt()).toVar();
    const lace = smoothstep(open, open.add(0.34), web).mul(smoothstep(0.01, 0.25, oldAmount)).mul(oldAmount.mul(0.5).add(0.45));
    // From far away the pattern is smaller than a dot, so only its average is left.
    const average = oldAmount.mul(oldAmount).mul(0.55);
    const cover = fresh.max(mix(lace, average, smoothstep(250, 900, away))).clamp().mul(0.95).toVar();
    const bump = vec2(near.y.sub(0.5).add(fine.y.sub(0.5)), near.z.sub(0.3).add(fine.y.sub(0.5).mul(0.8))).mul(1.4);
    return { cover: cover as unknown as Num, fresh: fresh as unknown as Num, bump: bump as unknown as Node<'vec2'>, grain: near.x.mul(0.3).add(fine.x.mul(0.3)).add(near.y.mul(0.5)).add(0.5) as unknown as Num, under: foam.x.mul(0.8).add(oldAmount.mul(0.35)).clamp() as unknown as Num };
  }
}
