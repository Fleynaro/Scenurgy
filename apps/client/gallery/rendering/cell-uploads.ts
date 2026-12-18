/** Frame-budgeted installation. CPU geometry does not become visible until its complete replacement
 * is ready. Requests with the same ID coalesce; stale staging meshes are retired rather than installed. */
export class CellUploads<S, M> {
  private jobs = new Map<string, { input: readonly S[]; cursor: number; staged: M[] }>();
  private rubbish: M[] = [];
  constructor(
    private readonly build: (source: S) => M,
    private readonly publish: (id: string, next: M[]) => M[],
    private readonly retire: (m: M) => void,
  ) {}
  get size() {
    return this.jobs.size + Number(this.rubbish.length > 0);
  }
  set(id: string, src: readonly S[] | undefined) {
    const old = this.jobs.get(id);
    if (old) this.rubbish.push(...old.staged);
    this.jobs.delete(id);
    if (!src) {
      this.rubbish.push(...this.publish(id, []));
      return;
    }
    this.jobs.set(id, { input: src, cursor: 0, staged: [] });
  }
  flush(budget = 3.5, maxSteps = 10, now = () => performance.now()) {
    const start = now();
    let n = 0,
      published = false;
    // Interleave release with upload. A long journey cannot grow inactive GPU storage indefinitely.
    while (n < maxSteps && (n === 0 || now() - start < budget)) {
      if (this.rubbish.length && (n % 3 === 0 || !this.jobs.size)) {
        this.retire(this.rubbish.pop()!);
        n++;
        continue;
      }
      const first = this.jobs.entries().next();
      if (first.done) break;
      const [id, j] = first.value;
      if (j.cursor < j.input.length) {
        j.staged.push(this.build(j.input[j.cursor++]!));
        n++;
      }
      if (j.cursor === j.input.length) {
        this.jobs.delete(id);
        this.rubbish.push(...this.publish(id, j.staged));
        published = true;
        if (!j.input.length) n++;
      }
    }
    return published;
  }
  clear() {
    for (const j of this.jobs.values()) for (const m of j.staged) this.retire(m);
    this.jobs.clear();
    for (const m of this.rubbish) this.retire(m);
    this.rubbish = [];
  }
}
