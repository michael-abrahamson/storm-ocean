import { cameraPosition, float, Fn, If, int, mix, select, smoothstep, texture, uniform, vec2, vec4 } from 'three/tsl';
import { DataArrayTexture, type Node, Vector2, Vector4 } from 'three/webgpu';
import type { SeaMaps } from '../ocean/sea-maps';
import { airColour, FLASH_LIGHT, night } from './night';
import { SHORE } from './terrain';

type Vec3 = Node<'vec3'>;
type Num = Node<'float'>;

const blank = new DataArrayTexture(new Uint8Array(12), 1, 1, 3);
const pattern = texture(blank);
const shore = texture(blank);
/** A little mist also hangs higher up. */
const HIGH_SHARE = 0.022;
const HIGH_TOP = 450;
/** Spray that hangs at the foot of the cliff, next to the mist of the open sea. */
const CLIFF_MIST = 0.006;
/** Brightness of thick rain next to the light of the whole sky. */
const RAIN_LIGHT = 0.5;

/** Mist and rain in the air. The world fills these in every frame. */
export const mist = {
  /** Light lost per metre in the mist at the water, without squalls. */
  thick: uniform(0.0026),
  /** Mist is thin above this height, metres. */
  top: uniform(60),
  patches: uniform(0.4),
  /** How far the wind has carried the mist. */
  moved: uniform(new Vector2()),
  /** The squall: way it runs x and z, place of its front, length. */
  squall: uniform(new Vector4(1, 0, 1e6, 1)),
  /** Where the squall ends on the side of the moon. */
  side: uniform(0),
  /** Light lost per metre inside the squall, and how dark its rain looks from outside. */
  rain: uniform(0),
  curtain: uniform(1),
  /** Lightning: its place, and how brightly it lights the air now. */
  strike: uniform(new Vector4(0, 0, 0, 0)),
  /** Rain falls from this height. */
  cloudBase: uniform(700),
  /** How hard the sea beats on the cliff. */
  surf: uniform(1),
};

export function useMist(maps: SeaMaps): void {
  pattern.value = maps.pattern;
  shore.value = maps.shore;
}

const soft = (at: Node<'vec2'>, level: number): Num => (pattern.sample(at) as unknown as typeof pattern).depth(int(0)).level(int(level)).y as unknown as Num;

/**
 * The air between you and a place: xyz is its colour, w how much it hides. `distance` may be far beyond the horizon for the sky.
 * Mist lies on the water and thins with height, so the line of sight is added up exactly instead of in steps.
 */
export const airBetween = Fn(([way, distance]: [Vec3, Num]) => {
  const eye = cameraPosition;
  const lost = (top: Num): Num => {
    const climb = way.y.mul(distance).div(top).toVar();
    const share = climb.abs().lessThan(0.001).select(float(1), float(1).sub(climb.clamp(-20, 40).negate().exp()).div(climb));
    return share.mul(distance).mul(eye.y.max(0).div(top).negate().exp()) as unknown as Num;
  };
  // Thick and thin patches drift past. Two looks along the line are enough for something this soft.
  const at = (far: Num) => eye.xz.add(way.xz.mul(far)).sub(mist.moved);
  const patch = soft(at(distance.mul(0.45).min(260) as unknown as Num).div(420) as unknown as Node<'vec2'>, 2).add(soft(at(distance.mul(0.7).min(1400) as unknown as Num).div(1900) as unknown as Node<'vec2'>, 1)).sub(1).toVar();
  const depth = lost(mist.top as unknown as Num).add(lost(float(HIGH_TOP) as unknown as Num).mul(HIGH_SHARE)).mul(mist.thick).mul(patch.mul(mist.patches).mul(3).add(1).max(0.15)).toVar();
  // Rain falls from the clouds, so a line of sight that climbs leaves it.
  const under = distance.min(mist.cloudBase.div(way.y.max(0.0001))).toVar();
  const dark = float(0).toVar();
  If(mist.rain.greaterThan(0), () => {
    const along = way.xz.dot(mist.squall.xy).toVar();
    const start = eye.xz.dot(mist.squall.xy).sub(mist.squall.z).toVar();
    const safe = along.abs().max(0.0001).mul(along.lessThan(0).select(float(-1), float(1))).toVar();
    // Where the line crosses the front, the edge of the rain is ragged.
    const cross = start.negate().div(safe).clamp(0, 9000).toVar();
    const side = eye.z.add(way.z.mul(cross)).mul(mist.squall.x).sub(eye.x.add(way.x.mul(cross)).mul(mist.squall.y)).toVar();
    // Along the front itself the rain is seen edge on. Its ragged edge would turn into spikes there.
    const square = smoothstep(0.1, 0.55, along.abs()).mul(smoothstep(5000, 1200, cross)).toVar();
    const ragged = soft(vec2(side.div(2300), mist.squall.z.div(9000)) as unknown as Node<'vec2'>, 1).sub(0.5).mul(700).mul(square);
    const a = ragged.sub(start).div(safe).toVar();
    const b = mist.squall.w.negate().sub(start).div(safe).toVar();
    // On one side the rain just ends.
    const aside = way.z.mul(mist.squall.x).sub(way.x.mul(mist.squall.y)).toVar();
    const room = eye.z.mul(mist.squall.x).sub(eye.x.mul(mist.squall.y)).sub(mist.side).max(0);
    const end = select(aside.lessThan(-0.0001), room.div(aside.negate().max(0.0001)), 1e6);
    const inside = a.max(b).min(under).min(end).sub(a.min(b).max(0)).max(0).toVar();
    // Falling rain hangs in long uneven veils.
    const veils = soft(vec2(side.div(1100), way.y.mul(cross.min(5000)).div(5200).add(mist.squall.z.div(3000))) as unknown as Node<'vec2'>, 2).mul(1.5).add(0.25);
    const rain = inside.mul(mist.rain).mul(mix(float(1), veils, smoothstep(0, 400, cross).mul(square))).mul(smoothstep(0, 1100, side.sub(mist.side)).max(smoothstep(300, 0, cross))).toVar();
    // How much of what you see here is the rain itself, and not the clear mist in front of it.
    const before = depth.mul(a.min(b).max(0).div(distance.min(mist.top.mul(1.5).div(way.y.max(0.00001))).max(1)).min(1));
    depth.addAssign(rain);
    dark.assign(before.negate().exp().mul(float(1).sub(rain.negate().exp())).div(float(1).sub(depth.negate().exp()).max(0.001)).min(1));
  });
  // Inside the rain the light comes from all sides, so it has no bright strip under the moon.
  const colour = mix(airColour(way), night.sky.mul(RAIN_LIGHT), dark.mul(0.9)).mul(dark.mul(mist.curtain).mul(-0.5).exp()).toVar();
  // Rain between you and a strike glows, most of all close to its channel.
  If(mist.strike.w.greaterThan(0), () => {
    const near = way.dot(mist.strike.xyz.sub(eye).normalize()).max(0).toVar();
    colour.addAssign(FLASH_LIGHT.mul(mist.strike.w).mul(near.pow(7).mul(0.5).add(near.pow(90).mul(1.4)).add(0.08)));
  });
  return vec4(colour, float(1).sub(depth.negate().exp()));
});

/** Extra mist where waves break on the cliff. `place` is on the land or the water. */
export const cliffMist = Fn(([place, distance]: [Vec3, Num]) => {
  const at = vec2(place.x.sub(SHORE.x).div(SHORE.wide * SHORE.step), place.z.negate().sub(SHORE.north).div(SHORE.tall * SHORE.step)).toVar();
  const amount = float(0).toVar();
  If(at.x.min(at.y).greaterThan(0.002).and(at.x.max(at.y).lessThan(0.998)), () => {
    const away = (shore.sample(at) as unknown as typeof shore).depth(int(1)).level(int(0)).w;
    const drift = soft(place.xz.sub(mist.moved.mul(0.4)).div(150).add(place.y.div(190)) as unknown as Node<'vec2'>, 1);
    const near = away.max(0).div(-26).exp().mul(place.y.max(0).div(-17).exp());
    amount.assign(near.mul(smoothstep(0.42, 0.72, drift)).mul(distance.min(120)).mul(CLIFF_MIST).mul(mist.surf));
  });
  return float(1).sub(amount.negate().exp());
});

/** Small things in the air take the colour of the mist between you and them. Worked out once per drop. */
export function misted(place: Vec3, colour: Vec3): Vec3 {
  const to = place.sub(cameraPosition).toVar();
  const distance = to.length().max(0.01).toVar();
  const air = airBetween(to.div(distance) as unknown as Vec3, distance as unknown as Num).toVar();
  return mix(colour, air.xyz, air.w) as unknown as Vec3;
}
