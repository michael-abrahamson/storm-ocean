export const PHYSICS_STEP = 1 / 120;
/** Longest time one frame may add. After a pause the scene carries on, it does not race to catch up. */
const LONGEST_FRAME = 0.1;

/** The one clock. Physics runs in fixed steps; `blend` smooths drawing between the last two steps. */
export class Clock {
  /** Seconds of simulated time. */
  time = 0;
  /** Simulated seconds added this frame. */
  delta = 0;
  /** 0 to 1: how far drawing is between the last two physics steps. */
  blend = 0;
  private rest = 0;

  advance(realSeconds: number, frozen: boolean, step: (time: number) => void): void {
    this.delta = frozen ? 0 : Math.min(realSeconds, LONGEST_FRAME);
    this.rest += this.delta;
    while (this.rest >= PHYSICS_STEP) {
      this.time += PHYSICS_STEP;
      this.rest -= PHYSICS_STEP;
      step(this.time);
    }
    this.blend = this.rest / PHYSICS_STEP;
  }

  /** The moment being drawn. It lies one step behind the newest physics step. */
  get drawTime(): number {
    return this.time - PHYSICS_STEP + this.rest;
  }

  reset(time: number): void {
    this.time = time;
    this.rest = 0;
    this.delta = 0;
  }
}
