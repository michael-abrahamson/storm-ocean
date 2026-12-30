import { Vector3 } from 'three/webgpu';
import type { BoatBody } from '../boat/body';
import { DeckWater } from '../boat/deck-water';
import { edgeHeight, halfWidth, PORTS } from '../boat/shape';
import { clamp, GRAVITY } from '../core/math';
import { settings } from '../settings/store';
import { SHEET, MIST, DROPS, type Spray } from './spray';

/** Water that meets the plates slower than this only laps at them, m/s. */
const LAPS = 1.5;
/** Drops a second for a metre of side, per square of the speed above that. */
const DROPS_PER = 48;
const FASTEST_JET = 19;
/** Slider value of the bow spray speed that leaves the jets as they are, m/s. */
const USUAL_JET = 14;
/** A slam counts from this share of the boat's weight. */
const SLAM_FROM = 0.025;
const SIDES = 2;

/**
 * Spray that leaves the exact line where sea and steel meet. At every metre of the side it looks how fast the plates
 * press into the water. The harder the hull lands, the more water flies and the faster it goes.
 */
export class HullSpray {
  /** How hard the bow throws water now, 0 to about 1. The deck and the paint get wet from this. */
  thrown = 0;
  private readonly at = new Vector3();
  private readonly speed = new Vector3();
  private readonly out = new Vector3();
  private readonly along = new Vector3();
  private readonly size = new Vector3();
  /** Parts of drops that are still owed, so slow rates work at any frame rate. */
  private readonly owed = new Float64Array(DeckWater.stations * SIDES);
  private readonly owedJets = new Float64Array(PORTS.spans.length * SIDES);

  update(body: BoatBody, time: number, delta: number, spray: Spray): void {
    this.thrown = 0;
    if (delta <= 0) return;
    const { deck, hull } = body;
    const amount = settings.num('foam.bowSpray') * settings.num('foam.sprayAmount');
    const faster = settings.num('foam.bowSpraySpeed') / USUAL_JET;
    const slam = Math.max(0, body.slamNow - SLAM_FROM);
    const slamX = this.at.copy(hull.out.slamAt).applyQuaternion(body.turnedBack).x;
    body.slamNow = 0;
    for (let n = 0; n < DeckWater.stations * SIDES; n++) {
      const x = -12 + (n % DeckWater.stations);
      if (x < -11 || x > 11.5) continue;
      const side = n < DeckWater.stations ? -1 : 1;
      const top = edgeHeight(x);
      const y = clamp(deck.level[n], -1.5, top + 0.4);
      const wide = halfWidth(x, y);
      if (wide <= 0.02) continue;
      const flare = (halfWidth(x, y + 0.3) - halfWidth(x, y - 0.3)) / 0.6;
      const fine = (halfWidth(x + 0.4, y) - halfWidth(x - 0.4, y)) / 0.8;
      this.at.set(x, y, side * (wide + 0.05)).applyQuaternion(body.turn).add(body.position);
      body.speedAt(this.at, this.speed);
      this.speed.x -= deck.rail.speed[n * 3];
      this.speed.y -= deck.rail.speed[n * 3 + 1];
      this.speed.z -= deck.rail.speed[n * 3 + 2];
      this.out.set(-fine, -flare, side).normalize().applyQuaternion(body.turn);
      const into = this.speed.dot(this.out);
      const near = Math.exp(-(((x - slamX) / 4.5) ** 2));
      const force = Math.sqrt(slam) * near;
      const hard = Math.max(0, into - LAPS);
      const rate = amount * (DROPS_PER * hard * hard * (1 + 4 * force) + 6500 * slam * near * clamp(into, 0, 4));
      this.owed[n] = Math.min(this.owed[n] + rate * delta, 400);
      this.thrown += Math.min(1, rate / 1500) / 12;
      if (this.owed[n] < 6) continue;
      const drops = Math.floor(this.owed[n]);
      this.owed[n] -= drops;
      // The jet runs up and out along the plates.
      const jet = clamp(1.4 + 1.6 * into + 26 * force, 2, FASTEST_JET) * faster;
      this.along.set(fine * -0.5 + 0.12, 1, side * (0.55 + clamp(flare, 0, 1.4))).normalize().applyQuaternion(body.turn);
      this.speed.set(body.velocity.x * 0.55, Math.max(0, body.velocity.y * 0.5), body.velocity.z * 0.55).addScaledVector(this.along, jet);
      this.size.set(0.5, 0.12, 0.5);
      // The curtain is never even: it goes up in ragged fingers that change from moment to moment.
      const finger = 0.55 + 0.75 * wander(x * 1.7 + side * 9, time * 2.3);
      this.speed.x = body.velocity.x * 0.55 + (this.speed.x - body.velocity.x * 0.55) * finger;
      this.speed.y *= finger;
      this.speed.z = body.velocity.z * 0.55 + (this.speed.z - body.velocity.z * 0.55) * finger;
      const wild = 0.5 + jet * 0.13;
      spray.burst(this.at, this.size, this.speed, wild, 0.9 + jet * 0.11, drops * 0.62, DROPS);
      spray.burst(this.at, this.size, this.speed, wild * 0.6, 0.6 + jet * 0.09, drops * 0.25, SHEET);
      spray.burst(this.at, this.size, this.speed.multiplyScalar(0.85), wild * 1.1, 1.8 + jet * 0.17, drops * 0.13, MIST);
    }
    this.thrown = Math.min(1, this.thrown);
    this.runOff(body, delta, spray);
  }

  /** White jets out of the openings in the rail while the deck drains. */
  private runOff(body: BoatBody, delta: number, spray: Spray): void {
    const { jets } = body.deck;
    for (let n = 0; n < jets.length; n++) {
      this.owedJets[n] = Math.min(this.owedJets[n] + jets[n] * 420 * delta, 80);
      if (this.owedJets[n] < 3) continue;
      const drops = Math.floor(this.owedJets[n]);
      this.owedJets[n] -= drops;
      const [from, to] = PORTS.spans[n % PORTS.spans.length];
      const side = n < PORTS.spans.length ? -1 : 1;
      const x = (from + to) / 2;
      const y = edgeHeight(x) - 0.82;
      this.at.set(x, y, side * (halfWidth(x, y) + 0.06)).applyQuaternion(body.turn).add(body.position);
      const out = Math.min(4.5, Math.sqrt(2 * GRAVITY * 0.25) * (0.5 + jets[n]));
      this.speed.set(0, 0.1, side * out).applyQuaternion(body.turn).add(body.velocity);
      this.size.set(0.3, 0.08, 0.3);
      spray.burst(this.at, this.size, this.speed, 0.35, 0.8, drops * 0.45, SHEET);
      spray.burst(this.at, this.size, this.speed, 0.5, 0.9, drops * 0.55, DROPS);
    }
  }
}

/** Smooth chance between 0 and 1 that changes along the hull and with time. */
function wander(x: number, t: number): number {
  return 0.5 + 0.25 * (Math.sin(x * 2.1 + t * 1.7) + Math.sin(x * 3.7 - t * 2.9 + 1.3));
}
