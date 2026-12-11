/** Fixed-capacity min-heap for cell indices. Each coarse cell enters exactly once. */
export class SpillQueue {
  private readonly items: Int32Array;
  private size = 0;
  /** @param levels - Immutable once enqueued, measured in integer millimetres. */
  public constructor(private readonly levels: Int32Array) {
    this.items = new Int32Array(levels.length);
  }
  /** Compare by spill and then stable row-major index, never by insertion order. */
  private before(a: number, b: number): boolean {
    const aLevel = this.levels[a] ?? 0,
      bLevel = this.levels[b] ?? 0;
    return aLevel < bLevel || (aLevel === bLevel && a < b);
  }
  /** @param cell - Admitted, previously unseen cell index. */
  public push(cell: number): void {
    let i = this.size++;
    while (i > 0) {
      const parent = (i - 1) >>> 1,
        prior = this.items[parent] ?? 0;
      if (!this.before(cell, prior)) break;
      this.items[i] = prior;
      i = parent;
    }
    this.items[i] = cell;
  }
  /** Remove the cheapest reached cell; every child links to an already popped parent. */
  public pop(): number | undefined {
    if (this.size === 0) return undefined;
    const top = this.items[0] ?? 0,
      replacement = this.items[--this.size] ?? 0;
    let i = 0;
    while (2 * i + 1 < this.size) {
      let child = 2 * i + 1;
      if (child + 1 < this.size && this.before(this.items[child + 1] ?? 0, this.items[child] ?? 0))
        child++;
      const chosen = this.items[child] ?? 0;
      if (!this.before(chosen, replacement)) break;
      this.items[i] = chosen;
      i = child;
    }
    this.items[i] = replacement;
    return top;
  }
}
