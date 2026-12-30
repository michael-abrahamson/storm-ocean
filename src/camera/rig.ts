import { PerspectiveCamera, type Quaternion, Vector3 } from 'three/webgpu';
import { approach, clamp, RAD } from '../core/math';
import { smoothNoise } from '../core/rng';
import type { Weather } from '../core/weather';
import type { WaterPoint, Waves } from '../ocean/waves';
import { map } from '../scene/terrain';
import { settings } from '../settings/store';
import { type Framing, OPENING_SECONDS, openingFrame } from './opening';

/** 0 is the chase camera, 1 to 5 the cameras from the map, 6 stands at the wheel. */
export type View = 'opening' | 0 | 1 | 2 | 3 | 4 | 5 | 6;
const DECK_CAMERA = 2;
const WHEELHOUSE = 6;
/** Where C takes you: chase, deck, wheelhouse. */
const ROUND: readonly View[] = [0, DECK_CAMERA, WHEELHOUSE];
/** Eyes of a person on the boat, metres from the waterline amidships. */
const DECK_EYE = new Vector3(0.7, 6.0, 1.7);
const WHEEL_EYE = new Vector3(-3.75, 6.3, 0.3);
const UP = new Vector3(0, 1, 0);

/** All cameras. The chase camera has weight: it trails, sways and never goes under water. */
export class CameraRig {
  readonly camera = new PerspectiveCamera(36, 1, 0.1, 25_000);
  view: View = 'opening';
  openingTime = 0;
  readonly frame: Framing = { position: new Vector3(), direction: new Vector3(1, 0, 0), fov: 36, course: 0, name: '' };

  private readonly place = new Vector3();
  private readonly way = new Vector3(1, 0, 0);
  private readonly ahead = new Vector3(1, 0, 0);
  private readonly target = new Vector3();
  private readonly wanted = new Vector3();
  private readonly boatUp = new Vector3(0, 1, 0);
  private readonly up = new Vector3(0, 1, 0);
  private yaw = 0;
  private tilt = 0;
  private closer = 1;
  /** True until the chase camera has taken its place after a change of camera. */
  private jumped = true;
  private readonly water: WaterPoint = { height: 0, vx: 0, vy: 0, vz: 0 };
  private lift = 0;
  private jolt = 0;

  constructor(private readonly waves: Waves, private readonly weather: Weather) {
    this.camera.rotation.order = 'YXZ';
  }

  startOpening(): void {
    this.show('opening');
    this.openingTime = 0;
    this.lift = 0;
  }

  /** The camera that C goes to. */
  get next(): View {
    return ROUND[(ROUND.indexOf(this.view) + 1) % ROUND.length];
  }

  /** Where you listen from: 0 outside, 1 on deck, 2 in the wheelhouse. */
  get ears(): 0 | 1 | 2 {
    return this.view === WHEELHOUSE ? 2 : this.view === DECK_CAMERA ? 1 : 0;
  }

  /** A knock from a slam or a hit, 0 to 1. */
  knock(strength: number): void {
    this.jolt = Math.min(1, this.jolt + strength);
  }

  /** Changes camera. The view starts straight ahead again. */
  show(view: View): void {
    this.view = view;
    this.yaw = this.tilt = 0;
    this.closer = 1;
    this.jumped = true;
  }

  /** Turns the view. The numbers are shares of the window height. */
  look(x: number, y: number): void {
    const speed = settings.num('camera.mouseSpeed') * 2.2;
    this.yaw -= x * speed;
    this.tilt = clamp(this.tilt - y * speed, -1.2, 1.2);
  }

  /** Wheel dots. Positive moves away. */
  zoom(dots: number): void {
    this.closer = clamp(this.closer * Math.exp(dots * 0.001 * settings.num('camera.zoomSpeed')), 0.35, 3.5);
  }

  /** Returns true on the frame the opening ends. */
  update(time: number, delta: number, boat: Vector3, forward: Vector3, turn: Quaternion): boolean {
    this.ahead.set(forward.x, 0, forward.z).normalize();
    this.boatUp.set(0, 1, 0).applyQuaternion(turn);
    this.up.copy(this.boatUp).lerp(UP, settings.num('camera.horizon')).normalize();
    let ended = false;
    if (this.view === 'opening') {
      this.openingTime += delta;
      openingFrame(this.openingTime, boat, this.ahead, this.frame);
      this.place.copy(this.frame.position);
      this.way.copy(this.frame.direction);
      this.up.copy(UP);
      this.stayDry(time, delta);
      this.setLens(this.frame.fov);
      ended = this.openingTime >= OPENING_SECONDS;
      if (ended) this.show(0);
      this.jumped = false;
    } else if (this.view === 0) this.chase(time, delta, boat);
    else if (this.view === DECK_CAMERA || this.view === WHEELHOUSE) this.aboard(this.view === DECK_CAMERA ? DECK_EYE : WHEEL_EYE, boat, turn);
    else this.fixed(time, this.view, boat);
    this.aim(time, delta);
    return ended;
  }

  private chase(time: number, delta: number, boat: Vector3): void {
    const distance = settings.num('camera.distance') * this.closer;
    const weight = settings.num('camera.weight');
    // Dragging walks the camera round the boat, up and down.
    const rise = clamp(Math.atan2(settings.num('camera.height'), settings.num('camera.distance')) - this.tilt, -0.1, 1.4);
    this.target.copy(this.ahead).applyAxisAngle(UP, this.yaw);
    this.wanted.copy(boat).addScaledVector(this.target, -distance * Math.cos(rise));
    this.wanted.y = boat.y * 0.7 + distance * Math.sin(rise);
    if (this.jumped) this.place.copy(this.wanted);
    this.place.lerp(this.wanted, approach(2.6 - 2.2 * weight, delta));
    // Never further from the boat than one and a half times the wanted distance.
    this.wanted.copy(this.place).sub(boat).clampLength(distance * 0.5, distance * 1.5).add(boat);
    this.place.copy(this.wanted);
    this.stayDry(time, delta);
    this.wanted.copy(boat).addScaledVector(this.ahead, 14 * Math.cos(this.yaw) * Math.cos(rise) ** 2).sub(this.place);
    this.wanted.y += 3.5;
    this.wanted.normalize();
    if (this.jumped) this.way.copy(this.wanted);
    this.way.lerp(this.wanted, approach(3.4 - 2.4 * weight, delta)).normalize();
    this.jumped = false;
    this.setLens(settings.num('camera.fov'));
  }

  /** A person standing on the boat. Feet move with the deck, the head stays mostly level. */
  private aboard(eye: Vector3, boat: Vector3, turn: Quaternion): void {
    this.place.copy(eye).applyQuaternion(turn).add(boat);
    const flat = Math.cos(this.tilt - 0.05);
    this.wanted.set(flat * Math.cos(this.yaw), Math.sin(this.tilt - 0.05), -flat * Math.sin(this.yaw));
    this.way.copy(this.wanted).applyQuaternion(turn);
    this.wanted.applyAxisAngle(UP, Math.atan2(-this.ahead.z, this.ahead.x));
    this.way.lerp(this.wanted, settings.num('camera.horizon') * 0.7).normalize();
    this.lift = 0;
    this.setLens(clamp(settings.num('camera.fov') * 1.45 * this.closer, 12, 85));
  }

  private fixed(time: number, view: number, boat: Vector3): void {
    const camera = map.cameras[view - 1];
    const [x, north, up] = camera.pos;
    this.lift = 0;
    this.up.copy(UP);
    this.place.set(x, up, -north);
    this.waves.sample(this.place.x, this.place.z, time, this.water);
    this.place.y = Math.max(up, this.water.height + settings.num('camera.clearance'));
    if (typeof camera.look === 'string') this.way.copy(boat).sub(this.place).normalize();
    else this.way.set(camera.look[0], camera.look[2], -camera.look[1]).sub(this.place).normalize();
    this.way.applyAxisAngle(UP, this.yaw);
    this.way.y = clamp(this.way.y + this.tilt, -0.95, 0.95);
    this.way.normalize();
    this.setLens(clamp(settings.num('camera.fov') * this.closer, 5, 85));
  }

  /** Lifts the camera quickly when water rises under it and lets it down slowly. */
  private stayDry(time: number, delta: number): void {
    this.waves.sample(this.place.x, this.place.z, time, this.water);
    const need = Math.max(0, this.water.height + settings.num('camera.clearance') - this.place.y);
    this.lift += (need - this.lift) * approach(need > this.lift ? 9 : 0.9, delta);
    this.place.y = Math.max(this.place.y + this.lift, this.water.height + 0.5);
  }

  private setLens(fov: number): void {
    if (Math.abs(this.camera.fov - fov) < 0.001) return;
    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();
  }

  private aim(time: number, delta: number): void {
    const { camera } = this;
    this.jolt *= Math.exp(-3.5 * delta);
    const steady = this.view === 0 || this.view === 'opening' ? 1 : 0.25;
    const shake = settings.num('camera.shake') * steady * (0.25 + clamp(this.weather.wind / 40, 0, 1) + 5 * this.jolt) * RAD * 0.6;
    camera.position.copy(this.place);
    // How far the head leans with the boat.
    const { way, up } = this;
    const flat = Math.max(Math.hypot(way.x, way.z), 1e-4);
    const rightward = (-up.x * way.z + up.z * way.x) / flat;
    const upward = up.y * flat - (way.y * (up.x * way.x + up.z * way.z)) / flat;
    camera.rotation.set(
      Math.asin(clamp(way.y, -1, 1)) + shake * smoothNoise(31, time * 2.3),
      Math.atan2(-way.x, -way.z) + shake * smoothNoise(32, time * 1.9),
      Math.atan2(-rightward, upward) + shake * smoothNoise(33, time * 1.4),
    );
    camera.updateMatrixWorld();
  }
}
