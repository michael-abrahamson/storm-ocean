import { cameraPosition, float, Fn, If, int, interleavedGradientNoise, Loop, mix, positionGeometry, perspectiveDepthToViewZ, screenCoordinate, screenUV, smoothstep, texture, uniform, vec2, vec3, vec4, cameraNear, cameraFar, cameraProjectionMatrixInverse, cameraWorldMatrix } from 'three/tsl';
import { BufferAttribute, BufferGeometry, Mesh, NoBlending, type Node, NodeMaterial } from 'three/webgpu';
import { solidDepth } from '../image/depth';
import type { SeaMaps } from '../ocean/sea-maps';
import { boatShadow, lampsInAir, landShadow, night } from './night';

const MOST_BEAMS = 8;
/** Lit air further away than this does not count, metres. */
export const AIR_REACH = 3000;
/** Light that leaves the lens sideways, or meets more than one drop, next to the light of one beam. This makes the glow round the lamp. Guess. */
const LENS_HALO = 0.0007;
/** Share of the lamp light that the rain sends on. Set by eye next to the approved pictures. */
const LAMP_AIR = 0.25;

export const air = {
  /** Slider "beam seen in the air". */
  glow: uniform(1),
  steps: uniform(12, 'int'),
  rain: uniform(0),
  time: uniform(0),
  /** Moves the grain of the steps every frame, so that smoothing over time takes it away. */
  frame: uniform(0),
  /** How strongly drops send light straight on. */
  scatter: uniform(0.75),
  windX: uniform(0),
  windZ: uniform(0),
};

type Num = Node<'float'>;
type Vec3 = Node<'vec3'>;

/** Drops send most light on nearly straight ahead. `cos` is 1 when the light shines straight at the eye. */
const forward = (cos: Num): Num => {
  const g = air.scatter;
  return float(1).sub(g.mul(g)).mul(0.0796).div(g.mul(g).add(1).sub(cos.mul(g).mul(2)).pow(1.5)).mul(0.75).add(0.02) as unknown as Num;
};

/**
 * The lighthouse beams in the air, and the rain lit by the boat's lamps. You only see a beam because drops and mist send its light on to your eye. So for every dot of
 * the picture, the part of the view that lies inside each beam is cut out exactly, and the lit air in that part is added up.
 * It has its own small picture: light in the first three numbers, and in the last how far away the solid thing behind it is.
 */
export function createBeams(maps: SeaMaps): Mesh {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const material = new NodeMaterial();
  Object.assign(material, { depthWrite: false, depthTest: false, blending: NoBlending });
  const corner = vec4(positionGeometry.xy, 0.5, 1);
  material.vertexNode = corner;
  material.fragmentNode = Fn(() => {
    const sum = vec3(0).toVar();
    const eye = cameraPosition;
    const clip = vec4(screenUV.x.mul(2).sub(1), screenUV.y.oneMinus().mul(2).sub(1), 0.5, 1);
    const seen = cameraProjectionMatrixInverse.mul(clip).toVar();
    const ahead = seen.xyz.div(seen.w).normalize().toVar();
    const way = cameraWorldMatrix.mul(vec4(ahead, 0)).xyz.normalize().toVar();
    const deep = perspectiveDepthToViewZ(texture(solidDepth, screenUV).x, cameraNear, cameraFar).negate().min(AIR_REACH).toVar();
    const far = deep.div(ahead.z.negate()).min(AIR_REACH).toVar();
    const from = eye.sub(night.tower).toVar();
    // The place on this view closest to the lamp. Steps crowd together there, because the light does too.
    const closest = from.dot(way).negate().toVar();
    const miss = from.add(way.mul(closest)).length().max(0.4).toVar();
    const jitter = interleavedGradientNoise(screenCoordinate.xy.add(air.frame.mul(5.588238))).toVar();
    const top = night.beamTop.tan().toVar();
    const bottom = night.beamBottom.tan().toVar();
    const { x: turn, y: step, z: count, w: power } = night.beam;
    Loop({ start: int(0), end: int(MOST_BEAMS), type: 'int', condition: '<' }, ({ i }) => {
      If(float(i).lessThan(count), () => {
        const angle = float(i).mul(step).sub(turn).toVar();
        const along = vec2(angle.cos(), angle.sin()).toVar();
        const l0 = from.xz.dot(along).toVar();
        const l1 = way.xz.dot(along).toVar();
        const q0 = from.z.mul(along.x).sub(from.x.mul(along.y)).toVar();
        const q1 = way.z.mul(along.x).sub(way.x.mul(along.y)).toVar();
        const start = float(0).toVar();
        const end = far.toVar();
        // Keeps the part of the view where a + b s is above zero.
        const cut = (a: Node<'float'>, b: Node<'float'>) => {
          const at = a.negate().div(b.abs().max(1e-6).mul(b.greaterThanEqual(0).select(float(1), float(-1)))).toVar();
          If(b.greaterThanEqual(0), () => { start.assign(start.max(at)); }).Else(() => { end.assign(end.min(at)); });
        };
        const wide = night.beamHalf.mul(1.9);
        cut(l0.sub(0.5), l1);
        cut(l0.mul(wide).sub(q0), l1.mul(wide).sub(q1));
        cut(l0.mul(wide).add(q0), l1.mul(wide).add(q1));
        cut(l0.mul(top).sub(from.y), l1.mul(top).sub(way.y));
        cut(from.y.sub(l0.mul(bottom)), way.y.sub(l1.mul(bottom)));
        If(end.greaterThan(start), () => {
          const a = start.sub(closest).div(miss).atan().toVar();
          const b = end.sub(closest).div(miss).atan().toVar();
          const part = b.sub(a).div(float(air.steps)).toVar();
          Loop({ start: int(0), end: air.steps, type: 'int', condition: '<' }, ({ i: n }) => {
            const s = a.add(part.mul(float(n).add(jitter))).tan().mul(miss).add(closest).toVar();
            const p = from.add(way.mul(s)).toVar();
            const square = p.dot(p).max(0.3).toVar();
            const l = p.xz.dot(along).max(0.5).toVar();
            const off = p.z.mul(along.x).sub(p.x.mul(along.y)).div(l).div(night.beamHalf).toVar();
            const rise = p.y.div(l).toVar();
            const edge = smoothstep(bottom, bottom.add(0.06), rise).mul(smoothstep(top, top.sub(0.03), rise));
            const world = p.add(night.tower).toVar();
            // Mist lies on the sea. Wind drives thicker and thinner veils of rain through the beam.
            const drift = world.xz.sub(vec2(air.windX, air.windZ).mul(air.time)).toVar();
            const big = texture(maps.pattern, drift.div(210).add(world.y.mul(0.004))).depth(int(0)).level(int(0)).y;
            const small = texture(maps.pattern, drift.mul(0.0217).add(vec2(world.y.mul(0.021), world.y.mul(-0.017)))).depth(int(0)).level(int(0)).y;
            const veil = smoothstep(0.28, 0.72, big.mul(0.55).add(small.mul(0.45))).mul(1.5).add(0.3);
            const thick = night.haze.mul(world.y.max(0).div(-14).exp().mul(1.6).add(0.7)).add(air.rain.mul(0.0011)).mul(veil);
            // Drops send most light on nearly straight ahead, so a beam that points at you is far brighter.
            const cos = p.div(square.sqrt()).dot(way).negate().toVar();
            const phase = forward(cos as unknown as Num);
            const fades = night.haze.mul(square.sqrt().add(s.max(0))).mul(-0.6).exp();
            const light = off.mul(off).mul(-1.4).exp().mul(edge).mul(thick).mul(phase).mul(fades).toVar();
            light.mulAssign(landShadow(p));
            light.mulAssign(boatShadow(world));
            // The step is wide where the light is weak. This holds the fall of light with distance exactly.
            sum.addAssign(vec3(light.mul(part).mul(s.sub(closest).pow(2).add(miss.mul(miss))).div(miss).div(square)));
          });
        });
      });
    });
    // Round the lens the drops pass the light on to each other, so the lamp has a soft glow in every direction.
    const wet = night.haze.add(air.rain.mul(0.0011)).toVar();
    const round = far.sub(closest).div(miss).atan().sub(closest.negate().div(miss).atan()).div(miss.add(1));
    sum.addAssign(vec3(round.mul(wet).mul(LENS_HALO).mul(miss.div(-70).exp()).mul(night.haze.mul(closest.max(0)).mul(-0.6).exp())));
    const beams = sum.mul(night.beamColour).mul(power).mul(air.glow);
    const lamps = night.lampColour.mul(lampsInAir(way as unknown as Vec3, far as unknown as Num, jitter as unknown as Num, forward)).mul(wet).mul(LAMP_AIR);
    return vec4(beams.add(lamps).mul(Math.PI).mul(mix(1, 0.02, night.day)), deep);
  })();
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  return mesh;
}
