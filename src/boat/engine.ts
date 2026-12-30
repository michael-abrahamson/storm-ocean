import { Vector3 } from 'three/webgpu';
import { approach, clamp, SEA_DENSITY, smoothstep } from '../core/math';

/** Middle of the propeller and of the rudder blade, metres from the waterline amidships. */
export const PROPELLER = new Vector3(-9.72, -1.83, 0);
export const RUDDER = new Vector3(-10.9, -1.86, 0);
const PROPELLER_DISK = Math.PI * 1.0 ** 2;
const RUDDER_AREA = 2.3;
/** Pull at full power with the boat held still, newtons. A 500 kW engine with a propeller nozzle gives about this. */
const BOLLARD_PULL = 90_000;
/** Water speed at which the propeller at full turns pushes no more, m/s. */
const PITCH_SPEED = 11.5;
/** The hull drags some water along, so the propeller meets it slower than the boat moves. */
const WAKE = 0.78;
const RUDDER_LIFT = 2.6;
const RUDDER_DRAG = 1.5;

export interface EngineSettings { power: number; steering: number; engineTime: number; rudderTime: number; rudderAngle: number }

/** Main engine, propeller and rudder. The levers say what is wanted, this says what the steel is doing. */
export class Engine {
  /** How hard the engine is driven, -0.5 to 1. */
  drive = 0;
  /** How fast it turns: 1 is full turns. Goes above 1 when the propeller races in air. */
  turns = 0;
  /** Rudder angle now, radians. Positive turns the bow to starboard. */
  rudder = 0;
  /** Share of the propeller that is under water, 0 to 1. */
  covered = 1;
  /** Push along the boat, newtons. */
  thrust = 0;
  /** Push of the rudder to starboard and forward, newtons. */
  rudderSide = 0;
  rudderAhead = 0;

  set(throttle: number, rudder: number): void {
    this.drive = this.turns = throttle;
    this.rudder = rudder;
    this.covered = 1;
  }

  /** `ahead` and `across` are the boat's speed through the water at the stern, forward and to starboard. */
  update(throttle: number, helm: number, ahead: number, across: number, propellerDepth: number, rudderShare: number, dt: number, rules: EngineSettings): void {
    this.drive += clamp(throttle - this.drive, -dt / rules.engineTime, dt / rules.engineTime);
    const largest = rules.rudderAngle * (Math.PI / 180);
    const rate = (2 * largest * dt) / rules.rudderTime;
    this.rudder = clamp(this.rudder + clamp(helm * largest - this.rudder, -rate, rate), -largest, largest);

    // Near the surface the blades suck air, so push fades before the propeller is quite out.
    this.covered = smoothstep(-0.9, 1.3, propellerDepth);
    const race = 1 + 0.55 * (1 - this.covered);
    this.turns += (this.drive * race - this.turns) * approach(this.covered < 0.5 ? 3 : 5, dt);

    const n = this.drive;
    const inflow = Math.max(0, ahead * WAKE);
    const share = this.covered ** 1.5;
    this.thrust = BOLLARD_PULL * rules.power * share * (n * Math.abs(n) * (n < 0 ? 0.6 : 1) - Math.abs(n) * (inflow / PITCH_SPEED));

    // The propeller blows water over the rudder, so it steers even at low speed.
    const blown = Math.sqrt(inflow * inflow + (2 * Math.max(0, this.thrust)) / (SEA_DENSITY * PROPELLER_DISK));
    const along = Math.max(blown, Math.abs(ahead)) * (ahead < 0 && n <= 0 ? -1 : 1);
    const speed2 = along * along + across * across;
    const angle = along > 0 ? this.rudder + Math.atan2(across, along) : this.rudder - Math.atan2(across, -along);
    const push = 0.5 * SEA_DENSITY * RUDDER_AREA * speed2 * rudderShare * rules.steering;
    this.rudderSide = -Math.sign(along) * push * RUDDER_LIFT * Math.sin(angle) * Math.cos(angle);
    this.rudderAhead = -Math.sign(along) * push * RUDDER_DRAG * Math.sin(angle) ** 2;
  }
}
