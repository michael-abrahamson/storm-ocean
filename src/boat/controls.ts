import { approach, clamp } from '../core/math';
import type { BoatBody } from './body';

const KEYS: Record<string, 'ahead' | 'astern' | 'left' | 'right'> = {
  KeyW: 'ahead', ArrowUp: 'ahead', KeyS: 'astern', ArrowDown: 'astern',
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
};
/** Share of the throttle lever's travel a second. The engine itself follows more slowly. */
const LEVER_SPEED = 0.45;

/** Hands on the wheel. The throttle stays where you leave it, the rudder comes back to the middle. */
export class Controls {
  private readonly down = { ahead: false, astern: false, left: false, right: false };
  /** True once the player has touched a steering key. */
  touched = false;

  constructor(private readonly body: BoatBody) {
    addEventListener('keydown', (event) => this.key(event, true));
    addEventListener('keyup', (event) => this.key(event, false));
    addEventListener('blur', () => this.release());
  }

  steer(dt: number): void {
    const { ahead, astern, left, right } = this.down;
    const { helm } = this.body;
    helm.throttle = clamp(helm.throttle + (Number(ahead) - Number(astern)) * LEVER_SPEED * dt, -0.5, 1);
    helm.rudder += (Number(right) - Number(left) - helm.rudder) * approach(4, dt);
  }

  private key(event: KeyboardEvent, down: boolean): void {
    const action = KEYS[event.code];
    if (!action || (down && (event.ctrlKey || event.metaKey || event.altKey))) return;
    this.down[action] = down;
    if (down) this.touched = true;
    event.preventDefault();
  }

  private release(): void {
    this.down.ahead = this.down.astern = this.down.left = this.down.right = false;
  }
}
