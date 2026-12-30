import { float, Fn, fract, hash, If, select, smoothstep, vec2, vec3, vec4 } from 'three/tsl';
import type { Node } from 'three/webgpu';

type Num = Node<'float'>;
type Vec2 = Node<'vec2'>;
type Vec4 = Node<'vec4'>;

/** A drop squeezes a wide piece of the scene into itself: this far to each side. */
const LOOKS_ASIDE = 0.17;
/** Sizes are shares of the height of the picture. */
const BEADS = [{ size: 0.05, share: 0.34, lasts: 7 }, { size: 0.115, share: 0.4, lasts: 5 }] as const;
const RUNNERS = { wide: 0.17, tall: 0.62, share: 0.45, lasts: 3.4 } as const;

const luck = (cell: Vec2, turn: Num, salt: number): Num => hash(cell.x.add(400).mul(57).add(cell.y.add(400).mul(1571)).add(turn.mod(512).mul(7919)).add(salt * 104_729).toUint()) as unknown as Num;

/**
 * Rain drops on the glass in front of the camera. `at` is a place on the picture with height 1, `wet` 0 to 1 or more, `time` seconds.
 * Answers how far each dot looks aside (x, y), how much drop covers it (z), and the dark rim (w). A drop is a small lens: it shows the scene upside down.
 */
export const lensDrops = Fn(([at, wet, time]: [Vec2, Num, Num]): Vec4 => {
  const aside = vec2(0).toVar();
  const cover = float(0).toVar();
  const rim = float(0).toVar();
  /** `from` runs from the middle of the drop to its edge at length 1. */
  const add = (from: Vec2, radius: Num, there: Num) => {
    const far = from.length().toVar();
    If(far.lessThan(1).and(there.greaterThan(0.01)), () => {
      const inside = smoothstep(1, 0.72, far).mul(there).toVar();
      aside.assign(aside.mul(inside.oneMinus()).add(from.mul(far.mul(far).mul(LOOKS_ASIDE * 0.6).add(LOOKS_ASIDE)).add(from.mul(radius)).negate().mul(inside)));
      rim.assign(rim.max(smoothstep(0.7, 1, far).mul(inside)));
      cover.assign(cover.max(inside));
    });
  };
  // Beads land, sit still and dry up. Each square of a grid holds one, a new one each time.
  BEADS.forEach(({ size, share, lasts }, n) => {
    const place = at.div(size).toVar();
    const cell = place.floor().toVar() as unknown as Vec2;
    const beat = time.div(lasts).add(luck(cell, float(0) as unknown as Num, n + 1).mul(9)).toVar();
    const turn = beat.floor().toVar() as unknown as Num;
    const age = fract(beat).toVar();
    const pick = vec3(luck(cell, turn, n + 3), luck(cell, turn, n + 5), luck(cell, turn, n + 7)).toVar();
    const chance = luck(cell, turn, n + 9);
    const radius = pick.z.mul(pick.z).mul(0.24).add(0.09).mul(smoothstep(0, 0.02, age)).mul(age.mul(-0.35).add(1)).toVar();
    const from = place.fract().sub(pick.xy.mul(0.36).add(0.32)).div(radius).toVar();
    // Real drops are not round.
    from.mulAssign(vec2(pick.x.mul(0.35).add(0.9), pick.y.mul(-0.25).add(1)));
    const there = smoothstep(0, 0.12, wet.mul(share).sub(chance)).mul(smoothstep(1, 0.86, age));
    add(from as unknown as Vec2, radius.mul(size) as unknown as Num, there as unknown as Num);
  });
  // Heavy drops creep, let go, and run down the glass. Small beads stay behind on their way.
  {
    const { wide, tall, share, lasts } = RUNNERS;
    const column = at.x.div(wide).floor().toVar();
    const place = vec2(at.x.div(wide), at.y.div(tall).add(luck(vec2(column, 3) as unknown as Vec2, float(0) as unknown as Num, 11))).toVar();
    const cell = place.floor().toVar() as unknown as Vec2;
    const beat = time.div(lasts).add(luck(cell, float(0) as unknown as Num, 12).mul(7)).toVar();
    const turn = beat.floor().toVar() as unknown as Num;
    const age = fract(beat).toVar();
    const side = luck(cell, turn, 13).mul(0.5).add(0.25).toVar();
    const there = smoothstep(0, 0.12, wet.mul(share).sub(luck(cell, turn, 14))).mul(smoothstep(1, 0.92, age)).toVar();
    const fallen = age.sub(age.mul(12).sin().mul(0.04)).pow(2.2).mul(0.8).toVar();
    const middle = float(0.92).sub(fallen).toVar();
    const big = luck(cell, turn, 15).mul(0.006).add(0.011).toVar();
    const inCell = place.fract().toVar();
    const wander = inCell.y.mul(19).sin().mul(0.035).add(inCell.y.mul(43).sin().mul(0.014)).toVar();
    const sideways = inCell.x.sub(side).sub(wander).mul(wide).toVar();
    // The track it leaves: a row of beads that get smaller towards the top.
    const step = 0.021;
    const up = inCell.y.sub(middle).mul(tall).toVar();
    const bead = inCell.y.mul(tall).div(step).toVar();
    const small = big.mul(0.42).mul(smoothstep(0.32, 0.03, up)).mul(luck(vec2(column, bead.floor()) as unknown as Vec2, turn, 17).mul(0.8).add(0.2)).max(0.0004).toVar();
    add(vec2(sideways, bead.fract().sub(0.5).mul(step)).div(small) as unknown as Vec2, small as unknown as Num, there.mul(select(up.greaterThan(big), float(1), float(0))) as unknown as Num);
    add(vec2(sideways, up.mul(select(up.greaterThan(0), float(0.62), float(1)))).div(big) as unknown as Vec2, big as unknown as Num, there as unknown as Num);
  }
  return vec4(aside, cover, rim) as unknown as Vec4;
});
