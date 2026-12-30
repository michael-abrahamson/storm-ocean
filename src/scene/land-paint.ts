import { abs, attribute, cameraPosition, dFdx, dFdy, float, Fn, If, int, mix, normalWorld, positionWorld, select, smoothstep, texture, uniform, uv, vec2, vec3, vec4 } from 'three/tsl';
import { DataTexture, FloatType, LinearFilter, MeshBasicNodeMaterial, type Node, RGBAFormat } from 'three/webgpu';
import { crossFadeMask, levelTint } from '../core/lod';
import type { SeaMaps } from '../ocean/sea-maps';
import { shineOf } from './boat-paint';
import { COAST_LENGTH, type CoastData, PIECE_LENGTH } from './coast';
import { beamStrength, forLamps, moonGap, night, skyColour } from './night';

type Vec2 = Node<'vec2'>;
type Vec3 = Node<'vec3'>;
type Num = Node<'float'>;

const LAYER = { rock: 0, beds: 1, turf: 2, plaster: 3 } as const;
/** Mean colour of each picture, from tools/land-pictures.py, as light. */
const MEAN = { rock: [0.0155, 0.0117, 0.0086], beds: [0.293, 0.264, 0.226], turf: [0.168, 0.12, 0.0196], plaster: [0.406, 0.366, 0.35] } as const;
/** Slope of the beds on the cliff: about 65 degrees. */
const DIP = [0.42, 0.91] as const;

/** Sliders and weather that the land follows. */
export const land = {
  time: uniform(0),
  rain: uniform(0),
  size: uniform(2.4),
  bright: uniform(1),
  wetTo: uniform(25),
  weedTo: uniform(4),
  grass: uniform(1),
  relief: uniform(0.25),
  runoff: uniform(6),
};

/** Last wave that hit each stretch of rock: when, and how high the water went. */
export const RUNS = 512;
export const runs = new DataTexture(new Float32Array(RUNS * 4).fill(-1000), RUNS, 1, RGBAFormat, FloatType);
runs.minFilter = runs.magFilter = LinearFilter;
runs.needsUpdate = true;

interface Stone { body: Vec3; rough: Num; normal: Vec3; open: Num; /** How much of the sky's light the surface mirrors. */ wet: Num }

/** All light that a piece of land or tower sends to the eye. Use inside Fn. */
export function lightStone({ body, rough, normal, open, wet }: Stone): Vec3 {
  const world = positionWorld.toVar() as unknown as Vec3;
  const toEye = cameraPosition.sub(world).normalize().toVar() as unknown as Vec3;
  const mirror = vec3(0.03) as unknown as Vec3;
  const lit = night.sky.mul(normal.y.mul(0.35).add(0.65)).mul(open).toVar();
  const shine = vec3(0).toVar();
  const add = (way: Vec3, colour: Vec3) => {
    lit.addAssign(colour.mul(normal.dot(way).max(0)));
    shine.addAssign(colour.mul(shineOf(normal, toEye, way, rough, mirror)));
  };
  add(night.sunWay as unknown as Vec3, night.sun.mul(moonGap(world)).mul(open.mul(0.5).add(0.5)) as unknown as Vec3);
  forLamps(world, (way, strength) => add(way, night.lampColour.mul(strength) as unknown as Vec3));
  const beam = beamStrength(world).toVar();
  If(beam.greaterThan(0.00005), () => add(night.tower.sub(world).normalize().toVar() as unknown as Vec3, night.beamColour.mul(beam).mul(open.mul(0.6).add(0.4)) as unknown as Vec3));
  const back = toEye.negate().reflect(normal).toVar();
  const share = float(0.03).add(normal.dot(toEye).max(0).oneMinus().pow(5).mul(0.6)).mul(wet).mul(rough.oneMinus());
  shine.addAssign(skyColour(vec3(back.x, back.y.abs(), back.z) as unknown as Vec3).mul(share).mul(open).mul(smoothstep(-0.3, 0.2, back.y)));
  return body.mul(lit).add(shine) as unknown as Vec3;
}

/** Reads a surface from three sides at once, so it never stretches. Beds are turned to the slope of the real cliff. */
function threeSides(data: CoastData, normal: Vec3) {
  const place = positionWorld.toVar();
  const side = abs(normal).pow(4).toVar();
  side.divAssign(side.x.add(side.y).add(side.z));
  const [c, s] = DIP;
  const turn = (v: Node<'vec2'>) => vec2(v.x.mul(c).add(v.y.mul(s)), v.y.mul(c).sub(v.x.mul(s)));
  const views = [
    { share: side.x, at: turn(place.zy), dx: turn(dFdx(place).zy), dy: turn(dFdy(place).zy), back: (v: Vec2) => vec3(0, v.x.mul(s).add(v.y.mul(c)), v.x.mul(c).sub(v.y.mul(s))) },
    { share: side.y, at: place.xz, dx: dFdx(place).xz, dy: dFdy(place).xz, back: (v: Vec2) => vec3(v.x, 0, v.y.negate()) },
    { share: side.z, at: turn(place.xy), dx: turn(dFdx(place).xy), dy: turn(dFdy(place).xy), back: (v: Vec2) => vec3(v.x.mul(c).sub(v.y.mul(s)), v.x.mul(s).add(v.y.mul(c)), 0) },
  ].map((view) => ({ ...view, at: view.at.toVar(), dx: view.dx.toVar(), dy: view.dy.toVar() }));
  /** Colour against its mean, and the lean and height of the surface. */
  return (layer: Num, size: Num) => {
    const colour = vec3(0).toVar();
    const lean = vec3(0).toVar();
    const height = float(0).toVar();
    for (const { share, at, dx, dy, back } of views) If(share.greaterThan(0.06), () => {
      const read = (map: CoastData['colours']) => texture(map, at.div(size)).depth(layer.toInt()).grad(dx.div(size) as never, dy.div(size) as never);
      colour.addAssign(read(data.colours).rgb.mul(share));
      const shape = read(data.shapesOfSurface).toVar();
      lean.addAssign(back(shape.xy.sub(0.5).mul(2) as unknown as Vec2).mul(share));
      height.addAssign(shape.z.mul(share));
    });
    return { colour, lean, height };
  };
}

/** `finished` rock reads its large shapes and marks from the pictures of the coast. The far plain land and the reef use their own shape. */
export function landPaint(data: CoastData, maps: SeaMaps, finished: boolean): MeshBasicNodeMaterial {
  const material = new MeshBasicNodeMaterial();
  material.maskNode = crossFadeMask();
  const piece = uniform(0).onObjectUpdate(({ object }: { object: unknown }) => (object as { userData: { piece?: number } }).userData.piece ?? 0);
  const pattern = (at: Vec2) => texture(maps.pattern, at).depth(int(0));
  material.colorNode = Fn(() => {
    const place = positionWorld.toVar();
    const away = place.distance(cameraPosition).toVar();
    // Near the seam between two pieces the picture must not blend with its far side.
    const at = vec2(uv().x.mul(639 / 640).add(0.5 / 640), uv().y.oneMinus());
    const normal = (finished ? texture(data.normal, at).depth(piece.toInt()).xyz.mul(2).sub(1).normalize() : normalWorld).toVar() as unknown as Vec3;
    const marks = (finished ? texture(data.marks, at).depth(piece.toInt()).xyz : vec3(0.5, 0.5, smoothstep(0.62, 0.8, normalWorld.y).mul(smoothstep(6, 14, place.y)))).toVar();
    const along = (finished ? piece.add(uv().x).mul(PIECE_LENGTH) : place.x.add(place.z)).toVar();
    const height = place.y;
    const wall = vec2(along, height);

    const big = pattern(wall.div(97) as unknown as Vec2).y.toVar();
    const middle = pattern(wall.div(29).add(0.31) as unknown as Vec2).y.toVar();
    const fine = pattern(wall.div(6.3).add(0.7) as unknown as Vec2).toVar();
    // Water always runs down the same lines, so stains and wet films are long and upright.
    const streaks = pattern(vec2(along.div(11), height.div(120)) as unknown as Vec2).y.toVar();
    const threads = pattern(vec2(along.div(4.1).add(0.2), height.div(46).add(land.time.mul(0.012))) as unknown as Vec2).y.toVar();

    const tint = marks.x.sub(0.5).mul(4).toVar();
    const hollow = marks.y.sub(0.5).mul(2).toVar();
    const turf = marks.z.mul(land.grass.min(1)).toVar();
    const slope = smoothstep(0.45, 0.75, normal.y.add(fine.y.sub(0.5).mul(0.5))).mul(smoothstep(30, 48, height.add(big.sub(0.5).mul(50)))).mul(land.grass.min(1));
    turf.assign(turf.max(slope));

    const near = threeSides(data, normal);
    const rock = near(float(LAYER.rock) as unknown as Num, land.size as unknown as Num);
    const beds = near(float(LAYER.beds) as unknown as Num, land.size.mul(3.3) as unknown as Num);
    const dark = rock.colour.div(vec3(...MEAN.rock)).mul(vec3(0.155, 0.142, 0.122));
    const pale = beds.colour.div(vec3(...MEAN.beds)).mul(vec3(0.2, 0.185, 0.155));
    const which = smoothstep(-0.9, 0.9, tint.add(big.sub(0.5).mul(3))).mul(0.75);
    const body = mix(dark, pale, which).mul(smoothstep(-1.8, 1.6, tint).mul(0.8).add(0.42)).mul(land.bright).toVar();
    // Rust red and grey lichen, as on the cliffs of Mizen Head.
    body.assign(mix(body, body.mul(vec3(1.45, 0.82, 0.45)), smoothstep(0.5, 0.68, big).mul(smoothstep(0.42, 0.62, middle)).mul(0.7)));
    body.assign(mix(body, vec3(0.3, 0.31, 0.27), smoothstep(0.58, 0.7, fine.y).mul(smoothstep(14, 32, height)).mul(0.4)));
    body.assign(mix(body, body.mul(vec3(0.42, 0.37, 0.31)), smoothstep(0.52, 0.72, streaks).mul(0.6)));
    const uneven = middle.sub(0.5).mul(9).toVar();
    const lichen = smoothstep(10.5, 7.5, height.add(uneven)).mul(0.86);
    body.assign(mix(body, body.mul(vec3(0.14, 0.14, 0.15)), lichen));
    const weed = smoothstep(land.weedTo.add(0.7), land.weedTo.sub(0.4), height.add(uneven.mul(0.45))).mul(smoothstep(0.3, 0.5, fine.y.add(fine.x.mul(0.2)))).toVar();
    body.assign(mix(body, mix(vec3(0.012, 0.009, 0.004), vec3(0.075, 0.05, 0.016), fine.z), weed));

    const grassLean = vec3(0).toVar();
    If(turf.greaterThan(0.01), () => {
      // Two sizes over each other, fading far away, so the picture never shows its repeat.
      const tuft = near(float(LAYER.turf) as unknown as Num, float(3.4) as unknown as Num);
      const wide = near(float(LAYER.turf) as unknown as Num, float(8.9) as unknown as Num);
      const blades = mix(tuft.colour.mul(wide.colour).dot(vec3(0.3, 0.6, 0.1)).sqrt().div(0.118), 1, smoothstep(60, 320, away));
      const patches = pattern(place.xz.div(71) as unknown as Vec2).y.mul(0.55).add(pattern(place.xz.div(13).add(0.4) as unknown as Vec2).y.mul(0.45));
      const dry = smoothstep(0.38, 0.62, patches);
      body.assign(mix(body, mix(vec3(0.05, 0.062, 0.02), vec3(0.12, 0.108, 0.045), dry).mul(blades.clamp(0.25, 2.2)), turf));
      grassLean.assign(tuft.lean);
    });

    // Wet up to the splash line, and wherever rain runs down.
    const splash = smoothstep(land.wetTo.add(5), land.wetTo.sub(7), height.add(uneven.mul(0.8))).toVar();
    const wet = splash.max(land.rain.mul(0.55).add(0.25).mul(smoothstep(0.35, 0.6, streaks.add(hollow.mul(0.15))))).mul(turf.mul(0.7).oneMinus()).clamp().toVar();
    const film = smoothstep(0.42, 0.62, threads.add(hollow.mul(0.12))).mul(wet).toVar();
    body.mulAssign(wet.mul(0.55).oneMinus());
    const rough = mix(mix(float(0.88), 0.42, wet), 0.16, film.max(weed.mul(0.6))).toVar();
    rough.assign(mix(rough, 0.9, turf));

    // The broken surface: slopes of the close-up pictures. Water fills the finest cracks.
    const lean = mix(rock.lean, beds.lean, which).mul(land.relief.mul(4)).mul(smoothstep(500, 120, away)).mul(film.mul(0.5).oneMinus());
    const bent = normal.add(mix(lean, grassLean.mul(0.8), turf)).normalize().toVar() as unknown as Vec3;
    const open = hollow.max(0).mul(0.75).oneMinus().mul(mix(mix(rock.height, beds.height, which).mul(0.5).add(0.6), 1, turf)).clamp(0.1, 1).pow(night.corners).toVar();

    // White water that pours back after a wave has hit.
    const white = float(0).toVar();
    if (finished) If(height.lessThan(75), () => {
      const hit = texture(runs, vec2(along.div(COAST_LENGTH), 0.5)).level(int(0)).toVar();
      const age = land.time.sub(hit.x).toVar();
      If(age.greaterThan(0).and(age.lessThan(land.runoff.mul(3))), () => {
        // Water falls from ledge to ledge: broken curtains, not one smooth sheet. Every part drains in its own time.
        const slide = land.time.mul(0.11);
        const curtain = pattern(vec2(along.div(19).add(height.div(47)), height.div(31).add(slide)) as unknown as Vec2).toVar();
        const thread = pattern(vec2(along.div(5.7).add(middle.mul(0.12)), height.div(17).add(slide.mul(1.7))) as unknown as Vec2).toVar();
        const torn = curtain.y.mul(0.5).add(thread.y.mul(0.4)).add(fine.x.mul(0.22)).add(normal.y.mul(0.3)).add(hollow.mul(0.14)).toVar();
        const left = age.div(land.runoff).mul(mix(0.6, 1.7, big)).negate().exp().toVar();
        // The top runs dry first.
        const level = hit.y.mul(mix(float(0.3), 1, left)).mul(mix(0.55, 1.25, middle)).toVar();
        const share = smoothstep(level, level.mul(0.6), height).mul(left).mul(smoothstep(0, 0.35, age)).toVar();
        const need = share.mul(0.72).oneMinus().toVar();
        white.assign(smoothstep(need, need.add(0.26), torn.add(0.13)).mul(0.85));
      });
    });
    body.assign(mix(body, vec3(0.5), white));
    rough.assign(mix(rough, 0.7, white));
    return lightStone({ body: body.mul(levelTint()) as unknown as Vec3, rough: rough as unknown as Num, normal: bent, open: open as unknown as Num, wet: wet as unknown as Num });
  })();
  return material;
}

/** Kinds of surface on the lighthouse, as tools/grey-models.mjs writes them. */
const TOWER = { plaster: 0, metal: 1, stone: 2, prism: 3, brass: 4, lamp: 5 } as const;

/** Glow of the lens: by itself, and extra when a beam points at you. */
export const lensGlow = uniform(1);
export const lanternLight = uniform(0.2);

/** Weathered painted plaster, railings, slates, and the glass lens with its lamp. */
export function towerPaint(data: CoastData, maps: SeaMaps): MeshBasicNodeMaterial {
  const material = new MeshBasicNodeMaterial();
  material.maskNode = crossFadeMask();
  const paint = attribute<'vec4'>('_part', 'vec4');
  material.colorNode = Fn(() => {
    const place = positionWorld.toVar();
    const normal = normalWorld.toVar() as unknown as Vec3;
    const kind = paint.w.mul(255).toVar();
    const is = (k: number) => kind.sub(k).abs().lessThan(0.5);
    const from = place.sub(night.tower).toVar();
    const up = from.y.add(17.4).toVar();
    // Round the tower and up, in metres.
    const round = vec2(from.z.atan(from.x).mul(3), up).toVar();
    const pattern = (at: Vec2) => texture(maps.pattern, at).depth(int(0));
    const streaks = pattern(vec2(round.x.div(5), round.y.div(60)) as unknown as Vec2).y.toVar();
    const patch = pattern(round.div(13).add(0.4) as unknown as Vec2).y.toVar();
    const body = paint.rgb.mul(paint.rgb).toVar();
    const rough = float(0.55).toVar();
    const bent = normal.toVar();
    const wet = land.rain.mul(0.5).add(0.35).toVar();
    If(is(TOWER.plaster), () => {
      const near = threeSides(data, normal);
      const wall = near(float(LAYER.plaster) as unknown as Num, float(2.2) as unknown as Num);
      body.mulAssign(wall.colour.div(vec3(...MEAN.plaster)).mul(0.5).add(0.5));
      // Rain carries rust and dirt down from the gallery. Green grows at the damp foot.
      const dirt = smoothstep(0.5, 0.72, streaks).mul(smoothstep(1, 11, up).mul(0.6).add(0.4)).mul(0.6);
      body.assign(mix(body, body.mul(vec3(0.55, 0.47, 0.36)), dirt));
      body.assign(mix(body, vec3(0.12, 0.14, 0.07), smoothstep(3.2, 0.2, up.add(patch.sub(0.5).mul(4))).mul(0.55)));
      body.assign(mix(body, body.mul(0.62), smoothstep(0.6, 0.72, patch).mul(0.5)));
      bent.addAssign(wall.lean.mul(0.55));
      rough.assign(mix(float(0.8), 0.32, wet.mul(smoothstep(0.38, 0.58, streaks))));
      body.mulAssign(wet.mul(0.25).oneMinus());
    });
    If(is(TOWER.stone), () => {
      const near = threeSides(data, normal);
      const stone = near(float(LAYER.beds) as unknown as Num, float(1.7) as unknown as Num);
      body.mulAssign(stone.colour.div(vec3(...MEAN.beds)));
      bent.addAssign(stone.lean.mul(0.6));
      rough.assign(0.5);
    });
    If(is(TOWER.metal), () => { rough.assign(mix(float(0.5), 0.22, wet)); });
    const out = vec3(0).toVar();
    out.assign(lightStone({ body: body.mul(levelTint()) as unknown as Vec3, rough: rough as unknown as Num, normal: bent.normalize().toVar() as unknown as Vec3, open: float(1) as unknown as Num, wet: wet as unknown as Num }));
    // The lamp lights its own lantern room, the gallery and the underside of the roof.
    const inside = from.length().max(0.6);
    const own = normal.dot(from.negate().div(inside)).mul(0.5).add(0.5).div(inside.mul(inside)).mul(smoothstep(-6.5, -2.4, from.y));
    out.addAssign(night.beamColour.mul(body).mul(own).mul(lanternLight).mul(6).mul(night.day.oneMinus()));

    If(kind.greaterThan(TOWER.prism - 0.5), () => {
      // Each ring of glass bends the lamp's light. Seen along a beam, the whole panel is as bright as the lamp.
      const toEye = cameraPosition.sub(place).normalize().toVar();
      const edge = normal.dot(toEye).abs().oneMinus().toVar();
      const beam = beamFacing().toVar();
      const rings = edge.pow(2).mul(1.6).add(0.12).add(normal.y.abs().mul(0.5));
      const lit = night.beamColour.mul(rings.mul(1.4).add(beam.mul(90))).mul(lensGlow).mul(night.day.oneMinus());
      out.assign(select(is(TOWER.lamp), night.beamColour.mul(14).mul(lensGlow).mul(night.day.oneMinus()).add(0.1), select(is(TOWER.brass), out.mul(1.5), vec3(0.03, 0.04, 0.038).add(lit))));
    });
    return out;
  })();
  return material;
}

/** 1 when a beam points straight at the camera, 0 when it does not. */
export function beamFacing(): Num {
  const to = cameraPosition.sub(night.tower);
  const { x: turn, y: step, z: count } = night.beam;
  const whole = float(Math.PI * 2);
  const angle = to.z.atan(to.x).add(turn).mod(whole).toVar();
  const nearest = angle.div(step).round().clamp(0, count.sub(1));
  const off = angle.sub(nearest.mul(step)).abs().min(whole.sub(angle)).div(night.beamHalf);
  return off.mul(off).mul(-1.4).exp() as unknown as Num;
}

/** Clean lantern panes: only a faint mirror and running rain. */
export function towerGlass(): MeshBasicNodeMaterial {
  const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  material.maskNode = crossFadeMask();
  material.colorNode = Fn(() => {
    const toEye = cameraPosition.sub(positionWorld).normalize();
    const normal = vec4(normalWorld, 0).xyz.toVar();
    const edge = normal.dot(toEye).abs().oneMinus().pow(4);
    const back = toEye.negate().reflect(normal);
    return vec4(skyColour(vec3(back.x, back.y.abs(), back.z) as unknown as Vec3).add(night.beamColour.mul(lanternLight).mul(0.06).mul(night.day.oneMinus())), edge.mul(0.7).add(0.1));
  })();
  return material;
}
