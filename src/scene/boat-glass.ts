import { cameraPosition, float, Fn, fwidth, If, mix, mx_noise_float, normalGeometry, positionGeometry, positionWorld, smoothstep, uniform, vec2, vec3, vec4, modelWorldMatrix } from 'three/tsl';
import { DoubleSide, MeshBasicNodeMaterial, type Node } from 'three/webgpu';
import { crossFadeMask } from '../core/lod';
import { moves, WIPER_SWEEP, WIPERS } from './boat-moves';
import { drops, look, shineOf } from './boat-paint';
import { beamStrength, forLamps, moonGap, night, skyColour } from './night';

type Vec3 = Node<'vec3'>;
type Num = Node<'float'>;

/** How far from its joint a wiper blade cleans, metres. */
const WIPED = [0.1, 0.53] as const;
/** Heavy rain covers clean glass with drops again in about this many seconds. */
const REFILL = 2.6;

export const glassDrops = uniform(1);

/** Wheelhouse windows: see-through, a little dirty, with rain drops, running water and the arc the wiper keeps clear. */
export function boatGlass(): MeshBasicNodeMaterial {
  const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: DoubleSide });
  material.maskNode = crossFadeMask();
  const whole = Fn(() => {
    const place = positionGeometry.toVar();
    const face = normalGeometry.normalize().toVar();
    // Along the window and up the window, in metres.
    const along = vec3(face.z.negate(), 0, face.x).normalize().toVar();
    const flat = vec2(place.dot(along), place.y).toVar();

    // Seconds since the wiper last passed this spot. Windows without a wiper stay wet.
    const age = float(REFILL * 4).toVar();
    for (const { pivot } of WIPERS) {
      const arm = place.sub(vec3(...(pivot as [number, number, number]))).toVar();
      const far = arm.length().toVar();
      const angle = arm.dot(along).atan(arm.y.negate()).div(WIPER_SWEEP).abs().toVar();
      If(far.greaterThan(WIPED[0]).and(far.lessThan(WIPED[1])).and(angle.lessThan(0.98)).and(moves.wiper.greaterThan(0)), () => {
        const passes = angle.acos();
        const turn = moves.time.mul(moves.wiper).toVar();
        const since = turn.sub(passes).mod(Math.PI * 2).min(turn.add(passes).mod(Math.PI * 2)).min(turn.sub(passes).add(Math.PI).mod(Math.PI * 2));
        age.assign(age.min(since.div(moves.wiper)));
      });
    }
    const wet = glassDrops.mul(look.rain.mul(0.75).add(look.soaked.mul(0.6)).add(0.2)).toVar();
    const cover = age.div(REFILL).min(1).mul(wet).clamp(0, 1).toVar();
    const near = smoothstep(0.012, 0.004, fwidth(flat).length()).toVar();
    const small = drops(flat as unknown as Node<'vec2'>, 0.011, cover as unknown as Num).toVar();
    const large = drops(flat.add(0.31) as unknown as Node<'vec2'>, 0.03, cover.mul(0.7) as unknown as Num).toVar();
    // Trails of water that run down and wander a little.
    const wander = mx_noise_float(vec3(flat.x.mul(3), flat.y.mul(2.2), 1)).mul(0.035);
    const lane = vec2(flat.x.add(wander).div(0.055), flat.y.div(0.5).add(look.time.mul(0.55).mul(look.rain.add(look.soaked).add(0.2)))).toVar();
    const run = drops(vec2(lane.x, lane.y.add(lane.x.floor().mul(0.37))) as unknown as Node<'vec2'>, 1, cover.mul(0.8) as unknown as Num).toVar();
    const water = small.z.max(large.z).max(run.z).mul(near).toVar();
    const lean = small.xy.add(large.xy).add(vec2(run.x, run.y.mul(0.2))).mul(near).mul(0.7).toVar();

    const outside = (modelWorldMatrix.mul(vec4(face, 0)) as unknown as Node<'vec4'>).xyz.normalize().toVar();
    const world = positionWorld.toVar() as unknown as Vec3;
    const toEye = cameraPosition.sub(world).normalize().toVar() as unknown as Vec3;
    const towards = outside.dot(toEye).lessThan(0).select(outside.negate(), outside);
    const shift = (modelWorldMatrix.mul(vec4(along.mul(lean.x).add(vec3(0, lean.y, 0)), 0)) as unknown as Node<'vec4'>).xyz;
    const normal = towards.add(shift).normalize().toVar() as unknown as Vec3;

    const mirror = vec3(0.04) as unknown as Vec3;
    const rough = mix(float(0.14), 0.09, water) as unknown as Num;
    const facing = normal.dot(toEye).max(0.02);
    const share = facing.oneMinus().pow(5).mul(0.96).add(0.04).toVar();
    const back = toEye.negate().reflect(normal).toVar();
    const seen = skyColour(vec3(back.x, back.y.abs(), back.z) as unknown as Vec3).mul(smoothstep(-0.25, 0.15, back.y).mul(0.85).add(0.15));
    const shine = seen.mul(share).add(night.sun.mul(moonGap(world)).mul(shineOf(normal, toEye, night.sunWay as unknown as Vec3, rough, mirror))).toVar();
    const lit = night.sky.toVar();
    forLamps(world, (way, strength) => {
      shine.addAssign(night.lampColour.mul(strength).mul(shineOf(normal, toEye, way, rough, mirror)));
      lit.addAssign(night.lampColour.mul(strength).mul(normal.dot(way).max(0)));
    }, true);
    const beam = beamStrength(world).toVar();
    const way = night.tower.sub(world).normalize().toVar() as unknown as Vec3;
    shine.addAssign(night.beamColour.mul(beam).mul(shineOf(normal, toEye, way, rough, mirror)));
    lit.addAssign(night.beamColour.mul(beam).mul(normal.dot(way).max(0)));
    // Dry salt round the edge of the wiped arc, and light caught inside the drops.
    const dirt = smoothstep(-0.1, 0.5, mx_noise_float(vec3(flat.x.mul(5), flat.y.mul(3), 4))).mul(0.05).mul(cover.mul(0.6).add(0.4)).add(0.015);
    const solid = share.max(water.mul(0.22)).add(dirt).clamp(0.02, 0.9).toVar();
    const light = shine.add(lit.mul(dirt.add(water.mul(0.03)))).add(night.lampColour.mul(look.cabin).mul(water).mul(0.0018));
    return vec4(light.div(solid), solid);
  })().toVar();
  material.colorNode = whole.xyz;
  material.opacityNode = whole.w;
  return material;
}
