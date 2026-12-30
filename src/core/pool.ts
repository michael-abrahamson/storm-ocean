/**
 * A fixed set of objects made once and used again. Nothing is created while the scene runs.
 * When all are in use, the oldest is taken back, so a busy moment never fails or grows memory.
 */
export class Pool<T> {
  private readonly items: T[] = [];
  private readonly live: number[] = [];
  private readonly free: number[] = [];

  constructor(size: number, make: (index: number) => T, private readonly retire?: (item: T) => void) {
    for (let i = 0; i < size; i++) {
      this.items.push(make(i));
      this.free.push(size - 1 - i);
    }
  }

  get size(): number { return this.items.length; }
  get used(): number { return this.live.length; }

  take(): T {
    if (this.free.length === 0) this.releaseAt(0);
    const index = this.free.pop()!;
    this.live.push(index);
    return this.items[index];
  }

  /** Runs over all live objects. Return false to give one back. */
  update(visit: (item: T) => boolean): void {
    for (let i = this.live.length - 1; i >= 0; i--) if (!visit(this.items[this.live[i]])) this.releaseAt(i);
  }

  clear(): void {
    while (this.live.length) this.releaseAt(this.live.length - 1);
  }

  private releaseAt(position: number): void {
    const index = this.live[position];
    this.live.splice(position, 1);
    this.free.push(index);
    this.retire?.(this.items[index]);
  }
}
