import { approach, clamp, turnBetween } from '../core/math';
import type { BoatBody } from './body';

/** Holds a course without the player. Bearing in radians. */
export function holdCourse(body: BoatBody, bearing: number, throttle: number, dt: number): void {
  const off = turnBetween(body.bearing, bearing);
  body.helm.rudder += (clamp(off * 2.2 + body.spin.y * 3, -1, 1) - body.helm.rudder) * approach(3, dt);
  body.helm.throttle = throttle;
}
