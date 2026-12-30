import { Vector3 } from 'three/webgpu';
import { clamp, RAD } from '../core/math';

/** Where the camera looks: at a place on the boat, or along a bearing and height in the sky. */
type Look = { at: [forward: number, up: number] } | { bearing: number; rise: number };

interface Shot {
  time: number;
  name: string;
  /** Metres behind the boat, to its left, and above its waterline. */
  back: number;
  left: number;
  up: number;
  look: Look;
  /** Lens length on a 36 mm wide film. */
  lens: number;
  /** Course of the boat. */
  course: number;
}

/** Opening A, "the reveal", from the storyboard. One unbroken camera move. */
export const SHOTS: readonly Shot[] = [
  { time: 0, name: 'Black water', back: 66, left: 5, up: 1, look: { at: [0, 6] }, lens: 40, course: 268 },
  { time: 7.5, name: 'The stern', back: 38, left: 5, up: 2.6, look: { at: [0, 5.5] }, lens: 50, course: 268 },
  { time: 16, name: 'Beside her', back: 30, left: -15, up: 3.4, look: { at: [1, 5] }, lens: 40, course: 268 },
  { time: 25, name: 'Behind her', back: 44, left: -3, up: 2.4, look: { at: [0, 6] }, lens: 46, course: 268 },
  { time: 35, name: 'Close to the stern', back: 30, left: 9, up: 2.6, look: { at: [0, 5.5] }, lens: 42, course: 268 },
  { time: 46.5, name: 'She starts to climb', back: 20, left: 17, up: 2.4, look: { at: [1, 4.5] }, lens: 32, course: 272 },
  { time: 51.5, name: 'Up the face', back: 27, left: -4, up: 1.6, look: { at: [2, 6] }, lens: 30, course: 278 },
  { time: 56.5, name: 'Almost there', back: 30, left: -6, up: 3, look: { at: [4, 7] }, lens: 28, course: 284 },
  { time: 61.5, name: 'The lighthouse', back: 34, left: -9, up: 6.8, look: { bearing: 291, rise: 3 }, lens: 33, course: 290 },
  { time: 67, name: 'The reveal', back: 46, left: -13, up: 12.5, look: { bearing: 290, rise: 1.8 }, lens: 22, course: 290 },
  { time: 74, name: 'Over the back', back: 46, left: -9, up: 9.5, look: { bearing: 294, rise: 0.5 }, lens: 30, course: 292 },
];
export const OPENING_SECONDS = 76;
/** Where and when she starts, so that the big wave of the reveal lifts her at the right moment. `sea` is the time of the waves. */
export const OPENING_START = { sea: 754, x: 80, z: 18 };
/** Film height for the 21:9 picture the shots were drawn in. */
const FILM_HEIGHT = 36 / (3440 / 1440);

const from = new Vector3();
const to = new Vector3();

export interface Framing { position: Vector3; direction: Vector3; fov: number; course: number; name: string }

/** Works out the opening camera for a moment. `ahead` is the boat's level forward direction. */
export function openingFrame(time: number, boat: Vector3, ahead: Vector3, out: Framing): void {
  let i = 0;
  while (i < SHOTS.length - 2 && time >= SHOTS[i + 1].time) i++;
  const a = SHOTS[i];
  const b = SHOTS[i + 1];
  const span = b.time - a.time;
  const t = clamp((time - a.time) / span, 0, 1);
  const before = SHOTS[Math.max(0, i - 1)];
  const after = SHOTS[Math.min(SHOTS.length - 1, i + 2)];
  const flow = (pick: (shot: Shot) => number) => hermite(pick(before), pick(a), pick(b), pick(after), before.time, a.time, b.time, after.time, t);

  const back = flow((s) => s.back);
  const left = flow((s) => s.left);
  out.position.set(boat.x - ahead.x * back + ahead.z * left, boat.y + flow((s) => s.up), boat.z - ahead.z * back - ahead.x * left);
  const u = t * t * (3 - 2 * t);
  direction(a.look, boat, ahead, out.position, from);
  direction(b.look, boat, ahead, out.position, to);
  out.direction.copy(from).lerp(to, u).normalize();
  out.fov = (2 * Math.atan(FILM_HEIGHT / 2 / flow((s) => s.lens))) / RAD;
  out.course = (a.course + (b.course - a.course) * u) * RAD;
  out.name = t < 0.5 ? a.name : b.name;
}

function direction(look: Look, boat: Vector3, ahead: Vector3, eye: Vector3, out: Vector3): void {
  if ('at' in look) {
    out.set(boat.x + ahead.x * look.at[0], boat.y + look.at[1], boat.z + ahead.z * look.at[0]).sub(eye).normalize();
    return;
  }
  const flat = Math.cos(look.rise * RAD);
  out.set(Math.sin(look.bearing * RAD) * flat, Math.sin(look.rise * RAD), -Math.cos(look.bearing * RAD) * flat);
}

/** Smooth curve through unevenly spaced keys, so the camera never stops or jerks at a shot change. */
function hermite(p0: number, p1: number, p2: number, p3: number, t0: number, t1: number, t2: number, t3: number, t: number): number {
  const m1 = t2 > t0 ? ((p2 - p0) / (t2 - t0)) * (t2 - t1) : 0;
  const m2 = t3 > t1 ? ((p3 - p1) / (t3 - t1)) * (t2 - t1) : 0;
  const s = t * t;
  const c = s * t;
  return (2 * c - 3 * s + 1) * p1 + (c - 2 * s + t) * m1 + (3 * s - 2 * c) * p2 + (c - s) * m2;
}
