import { Quaternion, Vector3 } from 'three/webgpu';
import type { EventBus, StormEvents } from '../core/events';
import { approach, clamp, GRAVITY, SEA_DENSITY } from '../core/math';
import type { Weather } from '../core/weather';
import type { Waves } from '../ocean/waves';
import { landHeight } from '../scene/terrain';
import { settings } from '../settings/store';
import { DeckWater } from './deck-water';
import { Engine, PROPELLER, RUDDER } from './engine';
import { Hull } from './hull';

/** Weight at which the hull floats on its painted waterline, kg. It comes from the volume of the model. */
const DESIGN_MASS = 241_800;
/** The weight sits right above the middle of the held-aside water, so she floats level. */
const CENTRE_X = -0.731;
/** How far the weight is spread, metres: roll, turn, pitch. About 0.36 of the width and 0.25 of the length. */
const SPREAD = new Vector3(2.7, 5.7, 5.7);
/** Water that has to move along with the hull, as a share of the boat's weight: ahead, up, sideways. */
const DRAGGED = new Vector3(0.07, 0.85, 0.7);
/** The same for turning, as a share of the boat's own resistance to it: roll, turn, pitch. */
const DRAGGED_TURN = new Vector3(0.22, 0.6, 0.8);
/** Loss of rolling: hull shape and bilge keels. The second grows with speed. */
const ROLL_LOSS = 0.13;
const BILGE_KEELS = 0.42;
/** A long keel lifts sideways like a wing. Two places: the body and the fin at the stern. */
const BODY_LIFT = { x: 3, size: 11_000 };
const FIN_LIFT = { x: -8.2, size: 9_000 };
/** Side and front that the wind sees, m2, and where it pushes. */
const WIND_SIDE = 98;
const WIND_FRONT = 46;
const WIND_AT = new Vector3(-1.2, 3.1, 0);
const AIR_DENSITY = 1.25;
/** Slams start to count above this share of the boat's weight. */
const SLAM_SHARE = 0.07;
const SLAM_GAP = 0.8;
const ON_ROCK = { stiff: 9, damping: 9, grip: 0.35 };

/** What the skipper asks for. Throttle -0.5 to 1, rudder -1 (port) to 1 (starboard). */
export interface Helm { throttle: number; rudder: number }

/** The trawler as one heavy steel body. Only weight, water, wind, propeller, rudder and rock push it. */
export class BoatBody {
  /** The model's zero point: amidships on the painted waterline. */
  readonly position = new Vector3();
  readonly turn = new Quaternion();
  readonly velocity = new Vector3();
  /** Turning speed in the boat's own axes: roll, yaw, pitch. */
  readonly spin = new Vector3();
  readonly up = new Vector3(0, 1, 0);
  readonly helm: Helm = { throttle: 0, rudder: 0 };
  readonly engine = new Engine();
  readonly hull = new Hull();
  readonly deck = new DeckWater();
  /** Hardest push of the sea on fresh plates since the last look, in boat weights. */
  slamNow = 0;
  /** 0 is a sound boat, 1 is lost. */
  damage = 0;
  propellerInWater = true;

  private readonly middle = new Vector3();
  private readonly centre = new Vector3();
  private readonly previousPosition = new Vector3();
  private readonly previousTurn = new Quaternion();
  private readonly force = new Vector3();
  private readonly torque = new Vector3();
  private readonly forward = new Vector3(1, 0, 0);
  private readonly side = new Vector3(0, 0, 1);
  private readonly worldSpin = new Vector3();
  private readonly flow = new Vector3();
  private readonly a = new Vector3();
  private readonly b = new Vector3();
  private readonly f = new Vector3();
  private readonly inverse = new Quaternion();
  private readonly step = new Quaternion();
  private readonly rules = { drag: 1, sideDrag: 1, slam: 1, pitchDamping: 1 };
  private readonly engineRules = { power: 1, steering: 1, engineTime: 4, rudderTime: 6, rudderAngle: 35 };
  private readonly slam = { peak: 0, speed: 0, at: new Vector3(), quiet: 0 };
  private readonly lastVelocity = new Vector3();
  /** Gravity as it feels on board, in the boat's axes. */
  private readonly heavy = new Vector3(0, -GRAVITY, 0);
  private even = false;
  private touching = 1;
  private overFor = 0;
  private lost = false;
  private untilNextHit = 0;

  constructor(private readonly waves: Pick<Waves, 'samplePatch'>, private readonly weather: Weather, private readonly events: EventBus<StormEvents>) {}

  /** Puts the boat on the water at a place, pointing along a bearing in radians. */
  place(x: number, z: number, bearing: number, time: number, speed: number): void {
    this.turn.setFromAxisAngle(this.a.set(0, 1, 0), Math.PI / 2 - bearing);
    this.axes();
    this.balance();
    this.middle.copy(this.centre).applyQuaternion(this.turn).add(this.a.set(x, 0, z));
    this.hull.forget();
    this.deck.clear();
    this.heavy.set(0, -GRAVITY, 0);
    this.slamNow = 0;
    this.hull.turn(this.turn, this.middle, this.centre);
    // Twice, because the second look starts from the right place.
    for (let i = 0; i < 2; i++) this.waves.samplePatch(this.hull.water, time);
    const { height } = this.hull.water;
    this.meanFlow();
    this.middle.y += height.reduce((sum, h) => sum + h, 0) / height.length;
    this.velocity.set(Math.sin(bearing) * speed, this.flow.y, -Math.cos(bearing) * speed);
    this.lastVelocity.copy(this.velocity);
    this.spin.set(0, 0, 0);
    this.engine.set(this.helm.throttle, 0);
    this.damage = 0;
    this.overFor = 0;
    this.lost = false;
    this.propellerInWater = true;
    this.slam.peak = this.slam.quiet = 0;
    this.locate();
    this.remember();
  }

  /** Bearing of the bow, radians. */
  get bearing(): number {
    this.a.set(1, 0, 0).applyQuaternion(this.turn);
    return Math.atan2(this.a.x, -this.a.z);
  }

  /** Turns world directions into the boat's own. */
  get turnedBack(): Quaternion {
    return this.inverse.copy(this.turn).invert();
  }

  /** Speed of the steel at a place in the world. */
  speedAt(place: Vector3, out: Vector3): Vector3 {
    this.a.copy(place).sub(this.middle);
    return this.pointVelocity(this.a, out);
  }

  /** Speed through the water, m/s. */
  get waterSpeed(): number {
    return this.through(0).x;
  }

  /** How far the sea has carried the water at the boat from its place on the calm sea. */
  carried(out: Vector3): Vector3 {
    const { shift, count } = this.hull.water;
    out.set(0, 0, 0);
    for (let n = 0; n < count * 2; n += 2) {
      out.x += shift[n];
      out.z += shift[n + 1];
    }
    return out.divideScalar(count);
  }

  /** Smooth place and turn between the last two physics steps. */
  blended(blend: number, position: Vector3, turn: Quaternion): void {
    position.lerpVectors(this.previousPosition, this.position, blend);
    turn.slerpQuaternions(this.previousTurn, this.turn, blend);
  }

  update(time: number, dt: number): void {
    this.remember();
    const mass = settings.num('boat.mass') * 1000;
    this.balance();
    this.middle.copy(this.centre).applyQuaternion(this.turn).add(this.position);
    this.axes();
    this.worldSpin.copy(this.spin).applyQuaternion(this.turn);

    this.hull.turn(this.turn, this.middle, this.centre);
    this.waves.samplePatch(this.hull.water, time);
    this.meanFlow();
    this.float(mass, dt);
    this.drive(dt);
    this.blow();
    this.wash(time, dt);
    this.ground(mass, dt);
    this.move(mass, dt);
    this.watchSlam(mass, dt);
    this.watchForLoss(dt);
  }

  private remember(): void {
    this.previousPosition.copy(this.position);
    this.previousTurn.copy(this.turn);
  }

  private balance(): void {
    this.centre.set(CENTRE_X, settings.num('boat.balanceHeight'), 0);
  }

  private axes(): void {
    this.forward.set(1, 0, 0).applyQuaternion(this.turn);
    this.up.set(0, 1, 0).applyQuaternion(this.turn);
    this.side.set(0, 0, 1).applyQuaternion(this.turn);
  }

  /** The model's zero point follows from the centre of weight. */
  private locate(): void {
    this.position.copy(this.a.copy(this.centre).applyQuaternion(this.turn).negate().add(this.middle));
  }

  /** Mean speed of the water round the hull, a little below the surface. */
  private meanFlow(): void {
    const { speed, count } = this.hull.water;
    this.flow.set(0, 0, 0);
    for (let n = 0; n < count * 3; n += 3) {
      this.flow.x += speed[n];
      this.flow.y += speed[n + 1];
      this.flow.z += speed[n + 2];
    }
    this.flow.multiplyScalar(0.94 / count);
  }

  private float(mass: number, dt: number): void {
    this.rules.drag = settings.num('boat.drag');
    this.rules.sideDrag = settings.num('boat.sideDrag');
    this.rules.slam = settings.num('boat.slam');
    this.rules.pitchDamping = settings.num('boat.pitchDamping');
    const water = this.hull.press(this.middle, this.velocity, this.worldSpin, this.forward, this.side, dt, this.rules);
    // The slider makes the water lift and drop her more or less, but never changes how deep she floats at rest.
    const upward = (water.lift.y - mass * GRAVITY) * settings.num('boat.heaveResponse');
    this.force.set(water.lift.x, upward, water.lift.z).add(water.force);
    this.torque.copy(water.liftTorque).add(water.torque);

    // Making waves costs little at low speed and very much near the top speed of a hull this short.
    const wet = this.wetness;
    const ahead = this.through(0).x;
    const number = Math.abs(ahead) / Math.sqrt(GRAVITY * 22);
    const waves = this.rules.drag * mass * GRAVITY * wet * 1.25 * Math.min(number, 0.7) ** 4;
    this.pushAt(this.a.copy(this.forward).multiplyScalar(-Math.sign(ahead) * waves), 0, -0.8);

    for (const fin of [BODY_LIFT, FIN_LIFT]) {
      const past = this.through(fin.x);
      const lift = -fin.size * this.rules.sideDrag * wet * Math.abs(past.x) * past.z;
      this.pushAt(this.a.copy(this.side).multiplyScalar(lift), fin.x, -1.6);
    }
  }

  /** Share of the usual water that the hull now holds aside, 0 to 1. */
  private get wetness(): number {
    return clamp((this.hull.out.volume * SEA_DENSITY) / DESIGN_MASS, 0, 1);
  }

  /** Speed through the water at a place along the keel: x forward, z to starboard. */
  private through(x: number): Vector3 {
    this.b.copy(this.forward).multiplyScalar(x - this.centre.x);
    this.pointVelocity(this.b, this.f).sub(this.flow);
    return this.f.set(this.f.dot(this.forward), 0, this.f.dot(this.side));
  }

  private drive(dt: number): void {
    const past = this.through(RUDDER.x);
    const depth = this.depthAt(PROPELLER);
    const rudderDepth = this.depthAt(RUDDER);
    const rules = this.engineRules;
    // A battered boat has a tired engine.
    rules.power = settings.num('boat.enginePower') * (1 - 0.5 * this.damage);
    rules.steering = settings.num('boat.rudderAuthority');
    rules.engineTime = settings.num('boat.throttleTime');
    rules.rudderTime = settings.num('boat.rudderTime');
    rules.rudderAngle = settings.num('boat.rudderAngle');
    const { engine } = this;
    engine.update(this.helm.throttle, this.helm.rudder, past.x, past.z, depth, clamp((rudderDepth + 1) / 2, 0, 1), dt, rules);
    const inWater = engine.covered > (this.propellerInWater ? 0.25 : 0.45);
    if (inWater !== this.propellerInWater) this.events.emit('propeller', { inWater });
    this.propellerInWater = inWater;
    this.pushAt(this.a.copy(this.forward).multiplyScalar(engine.thrust), PROPELLER.x, PROPELLER.y);
    this.a.copy(this.forward).multiplyScalar(engine.rudderAhead).addScaledVector(this.side, engine.rudderSide);
    this.pushAt(this.a, RUDDER.x, RUDDER.y);
  }

  /** How far a place on the middle line of the boat is under water. Uses the nearest corners of the stern. */
  private depthAt(place: Vector3): number {
    const { water, arms } = this.hull;
    this.b.copy(place).sub(this.centre).applyQuaternion(this.turn);
    let sum = 0;
    let weights = 0;
    for (let n = 0; n < Hull.points; n++) {
      const away = (arms[n * 3] - this.b.x) ** 2 + (arms[n * 3 + 2] - this.b.z) ** 2;
      if (away > 16) continue;
      const weight = 1 / (0.2 + away);
      sum += water.height[n] * weight;
      weights += weight;
    }
    const height = weights > 0 ? sum / weights : water.height[0];
    return height - this.middle.y - this.b.y;
  }

  /** Water on deck: where it runs, and how it weighs her down. Half as often as the hull, because it moves slower. */
  private wash(time: number, dt: number): void {
    const { deck, heavy } = this;
    this.even = !this.even;
    if (this.even) {
      const step = dt * 2;
      this.a.copy(this.lastVelocity).sub(this.velocity).divideScalar(step).setY(this.a.y - GRAVITY).applyQuaternion(this.inverse.copy(this.turn).invert());
      heavy.lerp(this.a, approach(9, step));
      this.lastVelocity.copy(this.velocity);
      deck.place(this.position, this.turn);
      this.waves.samplePatch(deck.rail, time);
      deck.update(this.position, this.turn, this.up, this.velocity, this.worldSpin, this.middle, heavy, settings.num('boat.drainTime'), step);
    }
    const weight = deck.mass * settings.num('boat.deckWater') * GRAVITY;
    if (weight <= 0) return;
    this.b.copy(deck.middle).sub(this.centre).applyQuaternion(this.turn);
    this.push(this.a.set(0, -weight, 0), this.b);
  }

  private blow(): void {
    this.a.copy(WIND_AT).sub(this.centre).applyQuaternion(this.turn);
    this.pointVelocity(this.a, this.b);
    const wx = this.weather.windX * this.weather.wind - this.b.x;
    const wz = this.weather.windZ * this.weather.wind - this.b.z;
    const ahead = wx * this.forward.x + wz * this.forward.z;
    const across = wx * this.side.x + wz * this.side.z;
    const push = 0.5 * AIR_DENSITY * Math.hypot(ahead, across) * settings.num('boat.windPush');
    this.f.copy(this.forward).multiplyScalar(push * WIND_FRONT * 0.8 * ahead).addScaledVector(this.side, push * WIND_SIDE * across);
    this.push(this.f, this.a);
  }

  /** Pushes the hull off rock and the sea floor. */
  private ground(mass: number, dt: number): void {
    this.untilNextHit -= dt;
    let near = false;
    for (let i = -1; i <= 1 && !near; i++) near = landHeight(this.middle.x + this.forward.x * i * 12, -this.middle.z - this.forward.z * i * 12) > this.middle.y - 18;
    if (!near) return;
    const { arms } = this.hull;
    let touching = 0;
    let hardest = 0;
    for (let n = 0; n < Hull.points; n++) {
      this.a.set(arms[n * 3], arms[n * 3 + 1], arms[n * 3 + 2]);
      const x = this.middle.x + this.a.x;
      const z = this.middle.z + this.a.z;
      const deep = landHeight(x, -z) - (this.middle.y + this.a.y);
      if (deep <= 0) continue;
      touching++;
      const sx = landHeight(x - 2, -z) - landHeight(x + 2, -z);
      const sz = landHeight(x, -z + 2) - landHeight(x, -z - 2);
      this.f.set(sx, 4, sz).normalize();
      this.pointVelocity(this.a, this.b);
      const into = -this.b.dot(this.f);
      hardest = Math.max(hardest, into);
      const strength = Math.max(0, mass * (Math.min(deep, 3) * ON_ROCK.stiff + into * ON_ROCK.damping)) / Math.max(1, this.touching / 3);
      // Rock grips: it takes away speed along the face too.
      this.b.addScaledVector(this.f, into);
      this.f.multiplyScalar(strength).addScaledVector(this.b, (-ON_ROCK.grip * strength) / (this.b.length() + 0.4));
      this.push(this.f, this.a);
    }
    this.touching = touching;
    if (hardest > 0.8 && this.untilNextHit <= 0) {
      this.untilNextHit = 0.7;
      this.events.emit('hit', { x: this.position.x, y: this.position.y, z: this.position.z, speed: hardest });
      const harm = settings.num('boat.damage');
      const limit = settings.num('boat.hardHit');
      if (harm > 0) this.damage = Math.min(1, this.damage + harm * (hardest >= limit ? 1 : 0.35 * (hardest / limit) ** 2));
      if (this.damage >= 1) this.lose('rock');
    }
  }

  private move(mass: number, dt: number): void {
    this.inverse.copy(this.turn).invert();
    const wet = this.wetness;
    const { pull } = this.hull.water;
    // Water that moves with the hull makes her heavier to shift, but also carries her along when the sea itself speeds up.
    this.a.copy(this.force).applyQuaternion(this.inverse);
    this.b.set(pull[0], pull[1], pull[2]).applyQuaternion(this.inverse);
    for (const axis of ['x', 'y', 'z'] as const) {
      const along = DRAGGED[axis] * DESIGN_MASS * wet;
      this.a[axis] = (this.a[axis] + along * this.b[axis]) / (mass + along);
    }
    this.velocity.addScaledVector(this.a.applyQuaternion(this.turn), dt).clampLength(0, 45);
    this.middle.addScaledVector(this.velocity, dt);

    const s = this.spin;
    const hold = this.f;
    for (const axis of ['x', 'y', 'z'] as const) hold[axis] = SPREAD[axis] ** 2 * (mass + DRAGGED_TURN[axis] * DESIGN_MASS * wet);
    this.a.copy(this.torque).applyQuaternion(this.inverse);
    this.a.x -= hold.x * (ROLL_LOSS + BILGE_KEELS * Math.abs(s.x)) * s.x * settings.num('boat.rollDamping') * wet;
    // A spinning body that is longer than it is wide also turns its own axis.
    this.b.set((hold.y - hold.z) * s.y * s.z, (hold.z - hold.x) * s.z * s.x, (hold.x - hold.y) * s.x * s.y);
    for (const axis of ['x', 'y', 'z'] as const) s[axis] += ((this.a[axis] + this.b[axis]) / hold[axis]) * dt;
    s.clampLength(0, 3);
    this.b.copy(s).applyQuaternion(this.turn);
    const speed = this.b.length();
    if (speed > 1e-6) this.turn.premultiply(this.step.setFromAxisAngle(this.b.divideScalar(speed), speed * dt)).normalize();
    this.locate();
    if (!Number.isFinite(this.position.x + this.position.y + this.position.z + this.turn.w + s.x)) this.recover();
  }

  /** Wild slider values may never break the boat: carry on from the last good moment, standing still. */
  private recover(): void {
    this.position.copy(this.previousPosition);
    this.turn.copy(this.previousTurn);
    this.velocity.set(0, 0, 0);
    this.spin.set(0, 0, 0);
    this.engine.set(0, 0);
    this.hull.forget();
  }

  /** One landing of the bow is one slam, told at its hardest moment. */
  private watchSlam(mass: number, dt: number): void {
    const { out } = this.hull;
    const { slam } = this;
    slam.quiet -= dt;
    const share = out.slam / (mass * GRAVITY);
    this.slamNow = Math.max(this.slamNow, share);
    if (share > slam.peak && slam.quiet <= 0) {
      slam.peak = share;
      slam.speed = out.slamSpeed;
      slam.at.copy(out.slamAt).add(this.middle);
    } else if (slam.peak > SLAM_SHARE && share < slam.peak * 0.7) {
      this.events.emit('slam', { x: slam.at.x, y: slam.at.y, z: slam.at.z, speed: slam.speed, force: slam.peak });
      slam.quiet = SLAM_GAP;
      slam.peak = 0;
    }
    slam.peak *= 1 - approach(4, dt);
  }

  private watchForLoss(dt: number): void {
    this.overFor = this.up.y < 0.15 ? this.overFor + dt : 0;
    if (this.overFor > 3) this.lose('capsize');
  }

  private lose(reason: 'rock' | 'capsize'): void {
    if (this.lost) return;
    this.lost = true;
    this.events.emit('lost', { reason });
  }

  /** Speed of a point on the boat. `arm` runs from the centre of weight, in world axes. */
  private pointVelocity(arm: Vector3, out: Vector3): Vector3 {
    return out.copy(this.worldSpin).cross(arm).add(this.velocity);
  }

  /** Pushes at a place on the middle line, given in the model's own axes. */
  private pushAt(force: Vector3, x: number, y: number): void {
    this.b.set(x - this.centre.x, y - this.centre.y, 0).applyQuaternion(this.turn);
    this.push(force, this.b);
  }

  private push(force: Vector3, arm: Vector3): void {
    this.force.add(force);
    this.torque.x += arm.y * force.z - arm.z * force.y;
    this.torque.y += arm.z * force.x - arm.x * force.z;
    this.torque.z += arm.x * force.y - arm.y * force.x;
  }
}
