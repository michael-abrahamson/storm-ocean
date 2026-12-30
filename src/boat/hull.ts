import { Matrix4, type Quaternion, Vector3 } from 'three/webgpu';
import { clamp, GRAVITY, SEA_DENSITY } from '../core/math';
import { WaterPatch } from '../ocean/boat-sea';
import shape from './hull.json';

/** Length of the hull at the water, metres. */
export const HULL_LENGTH = 22;
const VISCOSITY = 1.35e-6;
/** Rust, weld seams and weed make a working hull rougher than the smooth plate of the ITTC 1957 line. */
const ROUGHNESS = 1.35;
/** Wave movement fades with depth. This is for waves about 140 m long. */
const FADE = 0.045;
/** A fine bow parts the water, so only this share of forward speed presses on the plates. */
const BOW_SHARE = 0.22;
const PLATE_DRAG = 0.9;
/** Waves sent out by a hull that bobs carry energy away. Metres a second, times the flat area. */
const BOB_DAMPING = 3.6;
/** Thickness of the water that a landing plate throws aside, metres. For a wedge it is about 0.8 of the half width (Wagner). */
const SLAM_DEPTH = 2.1;

export interface HullSettings { drag: number; sideDrag: number; slam: number; pitchDamping: number }

/** What the water does to the hull in one moment. Forces in newtons, world axes, turning about the centre of weight. */
export class HullForces {
  readonly lift = new Vector3();
  readonly liftTorque = new Vector3();
  readonly force = new Vector3();
  readonly torque = new Vector3();
  /** Water held aside, cubic metres. */
  volume = 0;
  wetArea = 0;
  /** Slam: total push, where, and how fast plates meet water. */
  slam = 0;
  readonly slamAt = new Vector3();
  slamSpeed = 0;
}

const FACES = shape.faces.length / 3;
const POINTS = shape.points.length / 3;

/** The closed steel hull: 374 triangles, cut against the real water surface 120 times a second. */
export class Hull {
  readonly water = new WaterPatch(POINTS);
  readonly out = new HullForces();
  /** Corners as seen from the centre of weight, world axes. */
  readonly arms = new Float64Array(POINTS * 3);
  readonly depth = new Float64Array(POINTS);
  private readonly wetBefore = new Float64Array(FACES);
  private fresh = true;
  private readonly matrix = new Matrix4();
  /** The part of one triangle that is under water: up to four corners of arm x, y, z and depth. */
  private readonly cut = new Float64Array(16);

  static readonly points = POINTS;
  static point(n: number, out: Vector3): Vector3 {
    return out.set(shape.points[n * 3], shape.points[n * 3 + 1], shape.points[n * 3 + 2]);
  }

  /** Call after the boat has been moved by hand, so the new water line is not taken for a slam. */
  forget(): void {
    this.fresh = true;
    this.water.shift.fill(0);
  }

  /** Works out where every corner is. `centre` is the centre of weight in the model's own axes. */
  turn(turn: Quaternion, position: Vector3, centre: Vector3): void {
    const m = this.matrix.makeRotationFromQuaternion(turn).elements;
    const { arms, water } = this;
    const { points } = shape;
    for (let n = 0; n < POINTS; n++) {
      const x = points[n * 3] - centre.x;
      const y = points[n * 3 + 1] - centre.y;
      const z = points[n * 3 + 2] - centre.z;
      arms[n * 3] = m[0] * x + m[4] * y + m[8] * z;
      arms[n * 3 + 1] = m[1] * x + m[5] * y + m[9] * z;
      arms[n * 3 + 2] = m[2] * x + m[6] * y + m[10] * z;
      water.x[n] = position.x + arms[n * 3];
      water.z[n] = position.z + arms[n * 3 + 2];
    }
  }

  /** Needs `turn` and fresh water heights first. `position` and `velocity` are of the centre of weight, `spin` in world axes. */
  press(position: Vector3, velocity: Vector3, spin: Vector3, forward: Vector3, side: Vector3, dt: number, rules: HullSettings): HullForces {
    const { arms, depth, water, cut, out, wetBefore } = this;
    const { faces } = shape;
    const flow = water.speed;
    for (let n = 0; n < POINTS; n++) depth[n] = water.height[n] - position.y - arms[n * 3 + 1];
    // In a crest the water itself falls away, in a trough it pushes up. Pressure follows.
    const heavy = SEA_DENSITY * clamp(GRAVITY + water.pull[1], GRAVITY * 0.35, GRAVITY * 1.8);
    const speed = Math.hypot(velocity.x - flow[0], velocity.z - flow[2]);
    const friction = 0.5 * SEA_DENSITY * ROUGHNESS * rules.drag * (0.075 / (Math.log10(Math.max(speed, 0.3) * HULL_LENGTH / VISCOSITY) - 2) ** 2);

    let lx = 0, ly = 0, lz = 0, ltx = 0, lty = 0, ltz = 0;
    let fx = 0, fy = 0, fz = 0, tx = 0, ty = 0, tz = 0;
    let wetArea = 0, volume = 0, slam = 0, slamX = 0, slamY = 0, slamZ = 0, slamFlow = 0;

    for (let face = 0; face < FACES; face++) {
      const a = faces[face * 3];
      const b = faces[face * 3 + 1];
      const c = faces[face * 3 + 2];
      const corners = clip(arms, depth, a, b, c, cut);
      if (corners === 0) { wetBefore[face] = 0; continue; }

      // The whole triangle gives the outward direction, also when only a sliver is wet.
      const ux = arms[b * 3] - arms[a * 3], uy = arms[b * 3 + 1] - arms[a * 3 + 1], uz = arms[b * 3 + 2] - arms[a * 3 + 2];
      const wx = arms[c * 3] - arms[a * 3], wy = arms[c * 3 + 1] - arms[a * 3 + 1], wz = arms[c * 3 + 2] - arms[a * 3 + 2];
      let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
      const double = Math.hypot(nx, ny, nz);
      if (double < 1e-9) continue;
      nx /= double; ny /= double; nz /= double;

      let area = 0, mx = 0, my = 0, mz = 0, md = 0;
      for (let k = 2; k < corners; k++) {
        const p = 0, q = (k - 1) * 4, r = k * 4;
        const ex = cut[q] - cut[p], ey = cut[q + 1] - cut[p + 1], ez = cut[q + 2] - cut[p + 2];
        const gx = cut[r] - cut[p], gy = cut[r + 1] - cut[p + 1], gz = cut[r + 2] - cut[p + 2];
        const part = 0.5 * Math.hypot(ey * gz - ez * gy, ez * gx - ex * gz, ex * gy - ey * gx);
        const d0 = cut[p + 3], d1 = cut[q + 3], d2 = cut[r + 3];
        const deep = d0 + d1 + d2;
        if (part < 1e-9 || deep < 1e-9) continue;
        area += part;
        mx += part * (cut[p] + cut[q] + cut[r]) / 3;
        my += part * (cut[p + 1] + cut[q + 1] + cut[r + 1]) / 3;
        mz += part * (cut[p + 2] + cut[q + 2] + cut[r + 2]) / 3;
        md += part * deep / 3;
        // Pressure grows with depth, so it acts a little below the middle. This is the exact place.
        const w0 = (deep + d0) / (4 * deep), w1 = (deep + d1) / (4 * deep), w2 = (deep + d2) / (4 * deep);
        const rx = cut[p] * w0 + cut[q] * w1 + cut[r] * w2;
        const ry = cut[p + 1] * w0 + cut[q + 1] * w1 + cut[r + 1] * w2;
        const rz = cut[p + 2] * w0 + cut[q + 2] * w1 + cut[r + 2] * w2;
        const push = -heavy * part * deep / 3;
        const px = push * nx, py = push * ny, pz = push * nz;
        lx += px; ly += py; lz += pz;
        ltx += ry * pz - rz * py; lty += rz * px - rx * pz; ltz += rx * py - ry * px;
        volume -= part * deep / 3 * ny;
      }
      if (area < 1e-9) { wetBefore[face] = 0; continue; }
      mx /= area; my /= area; mz /= area; md /= area;
      wetArea += area;

      // Speed of this plate through the moving water.
      const fade = Math.exp(-FADE * md) / 3;
      const sx = (flow[a * 3] + flow[b * 3] + flow[c * 3]) * fade;
      const sy = (flow[a * 3 + 1] + flow[b * 3 + 1] + flow[c * 3 + 1]) * fade;
      const sz = (flow[a * 3 + 2] + flow[b * 3 + 2] + flow[c * 3 + 2]) * fade;
      const vx = velocity.x + spin.y * mz - spin.z * my - sx;
      const vy = velocity.y + spin.z * mx - spin.x * mz - sy;
      const vz = velocity.z + spin.x * my - spin.y * mx - sz;
      const into = vx * nx + vy * ny + vz * nz;

      // Friction along the plate.
      const tax = vx - into * nx, tay = vy - into * ny, taz = vz - into * nz;
      const rub = -friction * area * Math.hypot(tax, tay, taz);
      let gx = rub * tax, gy = rub * tay, gz = rub * taz;

      // Pressure in front of a plate that moves broadside, suction behind it.
      const ahead = vx * forward.x + vy * forward.y + vz * forward.z;
      const facing = nx * forward.x + ny * forward.y + nz * forward.z;
      const square = into - (1 - BOW_SHARE) * ahead * facing;
      const sideways = Math.abs(nx * side.x + ny * side.y + nz * side.z);
      const plate = -0.5 * SEA_DENSITY * PLATE_DRAG * (1 + (rules.sideDrag - 1) * sideways) * area * Math.abs(square) * square;
      gx += plate * nx; gy += plate * ny; gz += plate * nz;

      // The first touch: water has to be thrown aside at once.
      const more = area - wetBefore[face];
      if (!this.fresh && more > 0 && into > 0.5) {
        const hit = SEA_DENSITY * SLAM_DEPTH * rules.slam * (Math.min(more, area) / dt) * into;
        gx -= hit * nx; gy -= hit * ny; gz -= hit * nz;
        slam += hit; slamX += hit * mx; slamY += hit * my; slamZ += hit * mz; slamFlow += hit * into;
      }
      wetBefore[face] = area;
      fx += gx; fy += gy; fz += gz;
      tx += my * gz - mz * gy; ty += mz * gx - mx * gz; tz += mx * gy - my * gx;

      // Bobbing and nodding make waves. Rolling makes hardly any, so this acts on the middle line.
      const off = mx * side.x + my * side.y + mz * side.z;
      const cx = mx - off * side.x, cz = mz - off * side.z;
      const bob = -SEA_DENSITY * BOB_DAMPING * area * Math.abs(ny) * (velocity.y + (spin.z * cx - spin.x * cz) * rules.pitchDamping - sy);
      fy += bob;
      tx -= cz * bob;
      tz += cx * bob;
    }
    this.fresh = false;
    out.lift.set(lx, ly, lz);
    out.liftTorque.set(ltx, lty, ltz);
    out.force.set(fx, fy, fz);
    out.torque.set(tx, ty, tz);
    out.volume = Math.max(0, volume);
    out.wetArea = wetArea;
    out.slam = slam;
    if (slam > 0) out.slamAt.set(slamX, slamY, slamZ).divideScalar(slam);
    out.slamSpeed = slam > 0 ? slamFlow / slam : 0;
    return out;
  }
}

/** Keeps the part of a triangle that is under water. Returns its number of corners: 0, 3 or 4. */
function clip(arms: Float64Array, depth: Float64Array, a: number, b: number, c: number, out: Float64Array): number {
  let count = 0;
  let from = c;
  let to = a;
  for (let k = 0; k < 3; k++) {
    const d0 = depth[from];
    const d1 = depth[to];
    if (d0 > 0 !== d1 > 0) {
      const t = d0 / (d0 - d1);
      const at = count++ * 4;
      for (let axis = 0; axis < 3; axis++) out[at + axis] = arms[from * 3 + axis] + (arms[to * 3 + axis] - arms[from * 3 + axis]) * t;
      out[at + 3] = 0;
    }
    if (d1 > 0) {
      const at = count++ * 4;
      for (let axis = 0; axis < 3; axis++) out[at + axis] = arms[to * 3 + axis];
      out[at + 3] = d1;
    }
    from = to;
    to = k === 0 ? b : c;
  }
  return count;
}
