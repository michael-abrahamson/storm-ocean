/** Things that happen once. Picture, spray, camera and sound all listen to the same event. */
export interface StormEvents {
  /** The hull lands on the water. `speed` is how fast the plates meet it, `force` counts in boat weights. */
  slam: { x: number; y: number; z: number; speed: number; force: number };
  /** A wave breaks on the cliff. */
  surf: { x: number; y: number; z: number; strength: number };
  /** The hull touches rock. */
  hit: { x: number; y: number; z: number; speed: number };
  /** The propeller comes out of the water, or goes back in. */
  propeller: { inWater: boolean };
  /** A far strike of lightning. Thunder follows three seconds later for each kilometre. */
  lightning: { x: number; y: number; z: number; distance: number };
  /** The visit is over: hard hit or capsize. */
  lost: { reason: 'rock' | 'capsize' };
  /** The opening has finished and the player steers. */
  handover: Record<string, never>;
}

type Listener<T> = (event: Readonly<T>) => void;

export class EventBus<Events> {
  private readonly listeners = new Map<keyof Events, Listener<never>[]>();

  on<K extends keyof Events>(name: K, listener: Listener<Events[K]>): void {
    const list = this.listeners.get(name);
    if (list) list.push(listener as Listener<never>);
    else this.listeners.set(name, [listener as Listener<never>]);
  }

  emit<K extends keyof Events>(name: K, event: Events[K]): void {
    const list = this.listeners.get(name);
    if (list) for (const listener of list) (listener as Listener<Events[K]>)(event);
  }
}
