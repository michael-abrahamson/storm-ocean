import { abs, cameraPosition, cameraViewMatrix, dFdx, dFdy, float, Fn, frontFacing, fwidth, If, int, mix, modelViewMatrix, mx_noise_float, mx_noise_vec3, normalGeometry, normalMap, positionGeometry, positionWorld, select, shadow, smoothstep, texture, uniform, uv, vec2, vec3, vec4 } from 'three/tsl';
import { Color, type DirectionalLight, DoubleSide, MeshBasicNodeMaterial, type Node, Vector3 } from 'three/webgpu';
import { crossFadeMask, levelTint } from '../core/lod';
import { movedPlace, partOf, ridesTheBoat } from './boat-moves';
import type { BoatPictures } from './boat-pictures';
import { beamStrength, forLamps, forSignals, moonGap, night, skyColour } from './night';

type Vec3 = Node<'vec3'>;
type Num = Node<'float'>;

/** Same numbers as in tools/boat-model.mjs. */
const KIND = { paint: 0, hull: 1, deck: 2, steel: 3, rubber: 4, rope: 5, plain: 6 } as const;
/** Layer of the close-up surfaces, real width in metres and mean colour, per kind of material. */
const PLATE = { layer: 0, size: 2.5, mean: [0.024, 0.05, 0.076] };
const RUST = { layer: 1, size: 1.6 };
const TREAD = { layer: 2, size: 0.45, mean: [0.156, 0.16, 0.175] };
const RUBBER = { layer: 3, size: 0.5, mean: [0.025, 0.026, 0.032] };
/** The baked lamp picture was made with white lamps of 150 watts. This brings it to the units of night.ts. */
export const BAKED_LAMPS = 1;
const LAMP_RANGE = 4;
/** The nets lie in this top strip of the paint sheet. About half of their strands are in the shade of others. */
const NET_STRIP = 0.071;
const NET_LIGHT = 0.5;
/** Warm light inside the wheelhouse at the brightest place. */
const CABIN_LIGHT = 0.16;
/** Lamp light that lit rain and spray throw back on everything outside. */
const LAMP_HAZE = 0.0035;
/** Usual brightness of the white walls under the deck lamps. */
const WALL_LIGHT = 0.16;

/** How the paint looks now. Set from the sliders and the weather. */
export const look = {
  /** The chosen hull colour, for paint of middle brightness, and 1 when it is not the usual blue. */
  hull: uniform(new Vector3(1, 1, 1)),
  repainted: uniform(0),
  rust: uniform(1),
  chips: uniform(1),
  salt: uniform(0.6),
  wet: uniform(0.9),
  /** 1 just after a wave came over, then back to 0. */
  soaked: uniform(0),
  rain: uniform(0.5),
  cabin: uniform(1),
  time: uniform(0),
};

const DEFAULT_HULL = new Color('#2c5673');
const colour = new Color();
const brightness = ({ r, g, b }: Color) => r * 0.2 + g * 0.6 + b * 0.2;

export function setHullColour(chosen: string): void {
  colour.set(chosen);
  look.repainted.value = colour.equals(DEFAULT_HULL) ? 0 : 1;
  look.hull.value.set(colour.r, colour.g, colour.b).divideScalar(brightness(DEFAULT_HULL));
}

/** Shine of one light on a rough surface, for a light whose strength is the brightness of a white surface facing it. */
export function shineOf(normal: Vec3, toEye: Vec3, way: Vec3, rough: Num, mirror: Vec3): Vec3 {
  const a = rough.mul(rough).max(0.004).toVar();
  const middle = way.add(toEye).normalize().toVar();
  const nl = normal.dot(way).max(0).toVar();
  const nv = normal.dot(toEye).max(0.05);
  const nh = normal.dot(middle).max(0);
  const a2 = a.mul(a).toVar();
  const spread = nh.mul(nh).mul(a2.sub(1)).add(1);
  const share = a2.div(spread.mul(spread));
  const k = a.mul(0.5);
  const hidden = nl.mul(k.oneMinus()).add(k).mul(nv.mul(k.oneMinus()).add(k)).mul(4);
  const edge = middle.dot(toEye).max(0).oneMinus().pow(5);
  return mirror.add(mirror.oneMinus().mul(edge)).mul(share).mul(nl).div(hidden).min(vec3(60)) as unknown as Vec3;
}

const hash2 = (p: Node<'vec2'>) => p.dot(vec2(127.1, 311.7)).sin().mul(43758.5453).fract();

/** Round drops on a surface, one try per square. Gives the lean of the water at this place and 1 inside a drop. */
export function drops(place: Node<'vec2'>, size: number, share: Num): Vec3 {
  const at = place.div(size).toVar();
  const square = at.floor().toVar();
  const r = vec3(hash2(square as unknown as Node<'vec2'>), hash2(square.add(17.3) as unknown as Node<'vec2'>), hash2(square.add(41.7) as unknown as Node<'vec2'>)).toVar();
  const from = at.fract().sub(0.5).sub(r.xy.sub(0.5).mul(0.5)).div(r.z.mul(0.2).add(0.1)).toVar();
  const far = from.dot(from);
  const inside = smoothstep(1, 0.75, far).mul(select(r.x.add(r.y).fract().lessThan(share), float(1), float(0)));
  return vec3(from.mul(inside), inside) as unknown as Vec3;
}

/** Draws only the depth of the boat. Drawn first, so hidden parts of the boat are never painted. */
export function boatDepth(): MeshBasicNodeMaterial {
  const material = new MeshBasicNodeMaterial({ side: DoubleSide, colorWrite: false, polygonOffset: true, polygonOffsetFactor: 0.5, polygonOffsetUnits: 2 });
  material.positionNode = movedPlace();
  material.maskNode = crossFadeMask();
  material.fog = false;
  return material;
}

/** Painted steel with chips, rust, salt and running water, and every other solid thing on the trawler. */
export function boatPaint(pictures: BoatPictures, sun: DirectionalLight): MeshBasicNodeMaterial {
  const material = new MeshBasicNodeMaterial({ side: DoubleSide, depthWrite: false });
  const { kind, open } = partOf();
  material.positionNode = movedPlace();
  ridesTheBoat(material);
  material.maskNode = crossFadeMask();

  material.colorNode = Fn(() => {
    const place = positionGeometry.toVar();
    const up = normalGeometry.normalize().toVar();
    const side = abs(up).toVar();
    const isX = side.x.greaterThan(side.y).and(side.x.greaterThanEqual(side.z)).toVar();
    const isY = side.y.greaterThanEqual(side.x).and(side.y.greaterThanEqual(side.z)).toVar();
    const across = (v: Vec3) => select(isY, v.xz, select(isX, v.zy, v.xy));
    const flat = across(place as unknown as Vec3).toVar();
    const flatX = across(dFdx(place) as unknown as Vec3).toVar();
    const flatY = across(dFdy(place) as unknown as Vec3).toVar();
    const near = (map: BoatPictures['colours'], layer: Num | number, size: Num | number) =>
      texture(map, flat.div(size)).depth(typeof layer === 'number' ? int(layer) : layer.toInt()).grad(flatX.div(size) as never, flatY.div(size) as never);

    const paint = texture(pictures.paint, uv()).rgb.toVar();
    const wear = texture(pictures.wear, uv()).rgb.toVar();
    const base = texture(pictures.surface, uv()).rgb.toVar();
    const is = (k: number) => kind.sub(k).abs().lessThan(0.5);
    const painted = kind.lessThan(3.5).toVar();
    const isDeck = is(KIND.deck).toVar();
    const isRubber = is(KIND.rubber).toVar();
    const isRope = is(KIND.rope).toVar();
    const floor = isDeck.and(up.y.greaterThan(0.7)).toVar();

    // The real surface close up. The sheet gives the large marks, this gives what a hand would feel.
    const layer = select(floor, float(TREAD.layer), select(isRubber, float(RUBBER.layer), float(PLATE.layer))).toVar();
    const size = select(floor, float(TREAD.size), select(isRubber, float(RUBBER.size), float(PLATE.size))).toVar();
    const mean = select(floor, vec3(...(TREAD.mean as [number, number, number])), select(isRubber, vec3(...(RUBBER.mean as [number, number, number])), vec3(...(PLATE.mean as [number, number, number])))).toVar();
    const fine = near(pictures.colours, layer as unknown as Num, size as unknown as Num).rgb.div(mean).toVar();
    const fineShape = near(pictures.shapes, layer as unknown as Num, size as unknown as Num).rgb.toVar();
    const rusty = near(pictures.colours, RUST.layer, RUST.size).rgb.toVar();
    const rustyShape = near(pictures.shapes, RUST.layer, RUST.size).rgb.toVar();
    const grain = rusty.g.div(0.045).toVar();
    const hasGrain = painted.or(isRubber).toVar();
    const body = paint.mul(mix(vec3(1), vec3(fine.dot(vec3(0.33))).clamp(0.3, 2), select(hasGrain, float(0.55), float(0)))).toVar();
    const blue = smoothstep(0.004, 0.03, paint.b.sub(paint.r)).mul(select(is(KIND.hull), float(1), float(0)));
    body.assign(mix(body, look.hull.mul(body.dot(vec3(0.2, 0.6, 0.2))), blue.mul(look.repainted)));

    // Chips: bright edge of primer first, then rust below. The noise makes the edge sharp at any distance.
    const field = wear.r.mul(0.5).sub(0.25).add(grain.sub(0.9).clamp(-0.6, 0.9).mul(0.034)).add(look.chips.sub(1).mul(0.045)).toVar();
    const hasPaint = select(painted, float(1), float(0)).toVar();
    const some = look.chips.min(1).mul(hasPaint).toVar();
    const edges = wear.b.mul(smoothstep(1.0, 1.35, grain.add(look.chips.sub(1).mul(0.5)))).mul(some).toVar();
    const primer = smoothstep(-0.05, -0.036, field).mul(some).mul(0.75).toVar();
    const bare = smoothstep(0.008, 0.02, field).mul(some).max(edges).toVar();
    const run = wear.g.mul(look.rust).mul(hasPaint).toVar();
    const thick = smoothstep(0.62, 0.85, run.add(grain.sub(1).mul(0.2))).toVar();
    const stain = smoothstep(-0.1, 0.04, field).mul(0.3).mul(look.rust.min(1)).mul(some);

    body.assign(mix(body, mix(vec3(0.085, 0.04, 0.03), body.mul(0.4), 0.4), primer));
    const runColour = mix(vec3(0.3, 0.115, 0.032), vec3(0.16, 0.052, 0.018), grain.mul(0.5).clamp());
    body.assign(mix(body, runColour, run.mul(1.05).min(0.92)));
    body.assign(mix(body, vec3(0.34, 0.17, 0.075), stain));
    // The old pale paint left on the rust takes the colour of this boat's own paint.
    const pale = smoothstep(0.62, 0.85, rusty.b.div(rusty.r.max(0.01)));
    const rust = mix(rusty.mul(vec3(1.05, 0.9, 0.7)), body.mul(1.1), pale).toVar();
    const metalUnder = mix(vec3(0.09, 0.04, 0.03), rust, look.rust.min(1));
    const rusted = bare.max(thick).toVar();
    body.assign(mix(body, metalUnder, rusted));

    // Water. Walls carry running films, flat places hold puddles.
    const sky = base.r.max(0.001).pow(night.corners).mul(open).toVar();
    const wet = look.wet.mul(open).mul(smoothstep(0, 0.35, sky).mul(0.5).add(0.5)).add(look.soaked.mul(open).mul(0.4)).clamp().toVar();
    const flow = look.time.mul(look.soaked.mul(1.6).add(look.rain.mul(0.5)).add(0.12));
    const streak = mx_noise_float(vec3(place.x.mul(8), place.y.mul(0.9).add(flow), place.z.mul(8))).toVar();
    const patch = mx_noise_float(place.mul(vec3(1.15, 0.8, 1.15))).toVar();
    const film = smoothstep(-0.2, 0.3, streak.mul(0.75).add(patch.mul(0.4)).add(look.soaked.mul(0.4))).mul(wet).toVar();
    const level = smoothstep(0.75, 0.93, up.y).toVar();
    const pool = smoothstep(-0.1, 0.1, patch.add(streak.mul(0.12)).add(look.soaked.mul(0.35)).add(look.rain.mul(0.06))).mul(level).mul(wet).mul(select(isRope, float(0), float(1))).toVar();

    // Salt dries pale. In rain most of it is washed away.
    const thin = mx_noise_float(vec3(place.x.mul(21), place.y.mul(1.7), place.z.mul(21)));
    const crust = smoothstep(0.02, 0.42, thin.mul(0.6).add(streak.mul(0.25)).add(grain.sub(0.9).mul(0.22))).mul(smoothstep(-0.2, 0.3, patch));
    const salt = crust.mul(look.salt).mul(open).mul(mix(float(1), 0.22, wet)).clamp(0, 0.85).toVar();
    body.assign(mix(body, vec3(0.6, 0.6, 0.57), salt));
    body.mulAssign(pool.mul(select(floor, float(0.38), float(0.2))).oneMinus());
    const drinks = rusted.max(select(isRope, float(1), float(0))).max(select(floor, float(0.5), float(0)));
    body.mulAssign(wet.mul(drinks.mul(0.42).add(0.16)).oneMinus());

    const metal = base.b.mul(rusted.oneMinus()).toVar();
    const dry = base.g.add(select(hasGrain, fineShape.b.sub(0.4).mul(0.35), float(0))).clamp(0.12, 1);
    const rough = mix(mix(dry, float(0.86), rusted), 0.8, salt).toVar();
    rough.assign(mix(rough, mix(float(0.34), 0.1, film), wet.mul(select(isRope, float(0.55), float(0.92)))));
    rough.assign(mix(rough, 0.075, pool));

    // Shape of the surface: baked dents and welds, then the close-up shape, then drops of water.
    const lean = vec2(0).toVar();
    lean.addAssign(fineShape.xy.sub(0.5).mul(2).mul(select(hasGrain, select(floor, float(0.9), float(0.55)), float(0))));
    lean.assign(mix(lean, rustyShape.xy.sub(0.5).mul(2.2), rusted));
    lean.mulAssign(mix(float(1), 0.12, pool).mul(mix(float(1), 0.6, film)));
    const dot = fwidth(flat).length().toVar();
    If(dot.lessThan(0.006).and(wet.greaterThan(0.2)), () => {
      const bead = drops(flat as unknown as Node<'vec2'>, 0.017, wet.mul(0.75) as unknown as Num);
      const shown = smoothstep(0.006, 0.002, dot).mul(film.oneMinus()).mul(pool.oneMinus()).mul(select(isRope, float(0), float(1)));
      lean.addAssign(bead.xy.mul(shown).mul(0.8));
      rough.assign(mix(rough, 0.07, bead.z.mul(shown)));
    });
    If(pool.greaterThan(0.01), () => {
      lean.addAssign(mx_noise_vec3(vec3(place.x.mul(9), place.z.mul(9), look.time.mul(3))).xy.mul(pool).mul(look.rain.mul(0.1).add(0.02)));
    });
    const offset = select(isY, vec3(lean.x, 0, lean.y), select(isX, vec3(0, lean.y, lean.x), vec3(lean.x, lean.y, 0)));

    const toView = (v: Vec3) => modelViewMatrix.mul(vec4(v, 0)).xyz;
    const toWorld = (v: Vec3) => vec4(v, 0).mul(cameraViewMatrix).xyz.normalize();
    const turnBack = select(frontFacing, float(1), float(-1));
    const plain = toView(up as unknown as Vec3).mul(turnBack).normalize().toVar();
    const shaped = mix((normalMap(texture(pictures.normal, uv())) as unknown as Vec3), plain, pool.mul(0.85));
    const bent = shaped.add(toView(offset as unknown as Vec3).mul(turnBack)).normalize();
    const flatNormal = toWorld(plain as unknown as Vec3).toVar() as unknown as Vec3;
    const normal = toWorld(bent as unknown as Vec3).toVar() as unknown as Vec3;
    return light({ pictures, sun, body: body.mul(levelTint()) as unknown as Vec3, rough: rough.clamp(0.04, 1) as unknown as Num, metal: metal as unknown as Num, sky: sky as unknown as Num, open, inside: base.r as unknown as Num, normal, flatNormal });
  })();
  return material;
}

/** How much of the lamp-lit white house and rails a wet spot mirrors, 0 to 1. The walls are taken as simple flat planes. */
function litWalls(place: Vec3, way: Vec3): Num {
  const seen = float(0).toVar();
  const wall = (reach: Num, low: number, high: number, wide: number, across: (at: Vec3) => Num) => {
    const at = place.add(way.mul(reach)).toVar() as unknown as Vec3;
    const inside = smoothstep(low - 0.05, low + 0.1, at.y).mul(smoothstep(high + 0.1, high - 0.1, at.y)).mul(smoothstep(wide + 0.1, wide - 0.1, across(at).abs()));
    seen.assign(seen.max(reach.greaterThan(0.05).select(inside, float(0))));
  };
  const back = way.x.min(-0.0001);
  wall(float(-1.2).sub(place.x).div(back) as unknown as Num, 1.4, 4, 3.7, (at) => at.z as unknown as Num);
  wall(float(-1.95).sub(place.x).div(back) as unknown as Num, 4, 6.9, 2.1, (at) => at.z as unknown as Num);
  const side = way.z.sign().mul(3.6).sub(place.z).div(way.z.abs().max(0.0001).mul(way.z.sign()));
  wall(side as unknown as Num, 1.4, 2.6, 6, (at) => at.x.sub(5) as unknown as Num);
  return seen as unknown as Num;
}

interface Surface { pictures: BoatPictures; sun: DirectionalLight; body: Vec3; rough: Num; metal: Num; sky: Num; open: Num; inside: Num; normal: Vec3; flatNormal: Vec3 }

/** All light that this piece of the boat sends to the eye. Use inside Fn. */
function light({ pictures, sun, body, rough, metal, sky, open, inside, normal, flatNormal }: Surface): Vec3 {
  const world = positionWorld.toVar() as unknown as Vec3;
  const toEye = cameraPosition.sub(world).normalize().toVar() as unknown as Vec3;
  const matt = body.mul(metal.oneMinus()).toVar();
  const mirror = mix(vec3(0.035), body, metal).toVar() as unknown as Vec3;

  const net = uv().y.lessThan(NET_STRIP).select(float(1), float(0)).toVar();

  // Moon or daylight, with the boat's own shadow, and the light of the whole sky where it can reach.
  const moonlight = night.sun.mul(moonGap(positionWorld as unknown as Vec3)).mul(mix(float(1), shadow(sun) as unknown as Num, night.shadowDark)).mul(open).toVar() as unknown as Vec3;
  const lit = moonlight.mul(normal.dot(night.sunWay).max(0)).toVar();
  const shine = moonlight.mul(shineOf(normal, toEye, night.sunWay as unknown as Vec3, rough, mirror)).toVar();
  lit.addAssign(night.sky.mul(normal.y.mul(0.35).add(0.65)).mul(mix(mix(inside, sky, open), 0.5, net)));

  // Deck lamps: the baked picture has the shadows and the light that bounces round the deck.
  const baked = texture(pictures.lamps, uv()).rgb.toVar();
  baked.assign(baked.mul(baked).mul(LAMP_RANGE * BAKED_LAMPS));
  const straight = float(0.0001).toVar();
  const bumped = float(0.0001).toVar();
  const lampShine = vec3(0).toVar();
  forLamps(world, (way, strength) => {
    straight.addAssign(strength.mul(flatNormal.dot(way).max(0)));
    bumped.addAssign(strength.mul(normal.dot(way).max(0)));
    lampShine.addAssign(shineOf(normal, toEye, way, rough, mirror).mul(strength));
  });
  // Thousands of net strands share a few small squares of the sheet, so their light cannot be baked.
  baked.assign(mix(baked, vec3(straight.mul(NET_LIGHT).div(night.lampPower.max(0.001))), net));
  const reached = baked.dot(vec3(0.33)).mul(night.lampPower).div(straight).toVar();
  const lamps = night.lampColour.mul(night.lampPower).toVar();
  lit.addAssign(lamps.mul(baked).mul(mix(float(1), bumped.div(straight).clamp(0.3, 1.8), reached.clamp())));
  lit.addAssign(lamps.mul(LAMP_HAZE).mul(look.rain.mul(0.7).add(0.3)).mul(sky));
  shine.addAssign(night.lampColour.mul(lampShine).mul(smoothstep(0.25, 0.75, reached)));

  forSignals(world, (way, colour) => {
    lit.addAssign(colour.mul(normal.dot(way).max(0)).mul(open));
    shine.addAssign(colour.mul(shineOf(normal, toEye, way, rough, mirror)).mul(open));
  });
  const beam = beamStrength(world).mul(open).toVar();
  If(beam.greaterThan(0.0005), () => {
    const way = night.tower.sub(world).normalize().toVar() as unknown as Vec3;
    const colour = night.beamColour.mul(beam).toVar();
    lit.addAssign(colour.mul(normal.dot(way).max(0)));
    shine.addAssign(colour.mul(shineOf(normal, toEye, way, rough, mirror)));
  });
  const cabin = texture(pictures.cabin, uv()).r;
  lit.addAssign(night.lampColour.mul(cabin.mul(cabin).mul(look.cabin).mul(CABIN_LIGHT)));

  // Wet steel mirrors the sky. Below the horizon it sees the dark sea.
  const back = toEye.negate().reflect(normal).toVar();
  const above = smoothstep(-0.25, 0.15, back.y).mul(0.9).add(0.1);
  const glance = normal.dot(toEye).max(0).oneMinus().pow(5).mul(rough.oneMinus().mul(rough.oneMinus()));
  const share = mirror.add(mirror.oneMinus().mul(glance)).toVar();
  const walls = litWalls(positionGeometry as unknown as Vec3, night.toBoat.mul(vec4(back, 0)).xyz as unknown as Vec3).mul(open).mul(smoothstep(0.45, 0.1, rough)).mul(smoothstep(0.6, 0.85, normalGeometry.y)).toVar();
  shine.addAssign(mix(skyColour(vec3(back.x, back.y.abs(), back.z) as unknown as Vec3).mul(above).mul(sky), lamps.mul(WALL_LIGHT), walls).mul(share));
  return matt.mul(lit).add(shine) as unknown as Vec3;
}
