import { attribute, float, Fn, If, int, positionGeometry, positionLocal, sin, uniform, uniformArray, vec3, vec4 } from 'three/tsl';
import { Matrix4, type MeshBasicNodeMaterial, type Node, Vector4 } from 'three/webgpu';
import { reportsMotion } from '../image/motion';
import parts from './boat-parts.json';

type Vec3 = Node<'vec3'>;
type Num = Node<'float'>;

/** The first moving part is the radar. The others are the five wipers. */
export const WIPERS = parts.movers.slice(1);
/** Half of one wiper stroke, and how a wiper stands on the model, radians. */
export const WIPER_SWEEP = 0.72;
const WIPER_REST = -0.55;
const RADAR_TURNS = 24 / 60;
/** How far the middle of a long loose wire moves in a storm wind, metres. */
const SWING = 0.12;

export const moves = {
  time: uniform(0),
  /** Strokes: angle speed of the wiper, radians per second. */
  wiper: uniform(0),
  swing: uniform(0),
};

/** Where the boat stood one frame ago. */
export const boatBefore = uniform(new Matrix4());
/** For every solid thing that rides on the boat. */
export const ridesTheBoat = (material: MeshBasicNodeMaterial): void => reportsMotion(material, boatBefore.mul(vec4(positionLocal, 1)).xyz as unknown as Vec3);

const pivots = uniformArray(parts.movers.map((m) => new Vector4(...(m.pivot ?? m.at), 0)), 'vec4');
const axes = uniformArray(parts.movers.map((m) => new Vector4(...m.axis, 0).normalize()), 'vec4');

/** Material, how wet it gets, how far it swings, moving part. Whole numbers except the middle two. */
export const partOf = () => {
  const raw = attribute<'vec4'>('_part', 'vec4');
  return { kind: raw.x.mul(255).round() as unknown as Num, open: raw.y as unknown as Num, swing: raw.z as unknown as Num, mover: raw.w.mul(255).round() as unknown as Num };
};

/** Where every corner of the boat model is now, in the boat's space: radar and wipers turn, wires swing. */
export const movedPlace = Fn((): Vec3 => {
  const { swing, mover } = partOf();
  const place = positionGeometry.toVar();
  If(mover.greaterThan(0), () => {
    const i = int(mover).sub(1).toVar();
    const pivot = (pivots.element(i) as unknown as Node<'vec4'>).xyz;
    const axis = (axes.element(i) as unknown as Node<'vec4'>).xyz.toVar();
    const wiper = moves.time.mul(moves.wiper).cos().mul(WIPER_SWEEP).sub(WIPER_REST).negate();
    const angle = i.equal(int(0)).select(moves.time.mul(RADAR_TURNS * Math.PI * 2), wiper).toVar();
    const arm = place.sub(pivot).toVar();
    const c = angle.cos().toVar();
    place.assign(pivot.add(arm.mul(c)).add(axis.cross(arm).mul(angle.sin())).add(axis.mul(axis.dot(arm)).mul(c.oneMinus())));
  });
  If(swing.greaterThan(0), () => {
    const t = moves.time;
    const at = place.x.mul(1.3).add(place.z.mul(2.1));
    const gust = sin(t.mul(3.1).add(at)).mul(0.6).add(sin(t.mul(7.7).add(at.mul(2.3))).mul(0.3)).add(sin(t.mul(17).add(at.mul(4))).mul(0.12));
    place.addAssign(vec3(float(0.35), gust.mul(0.3), gust).mul(swing.mul(moves.swing).mul(SWING)));
  });
  return place as unknown as Vec3;
});
