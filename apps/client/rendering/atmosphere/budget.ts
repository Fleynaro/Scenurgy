/** A per-view cloud workload, not a change of physical atmosphere or mesh LOD.
 * Keep the installed shader, primitive, texture and field. Under sustained load
 * fade out the smallest noise bands before skipping those texture samples. */
export class CloudBudget {
  private average = 1000 / 60;
  private slow = 0;
  private spare = 0;
  private target: number;
  private active: number;

  /** @param maximum - Static profile's compiled octave ceiling.
   * @param adaptive - False for an explicitly requested, reproducible tier. */
  constructor(
    private readonly maximum: number,
    private readonly adaptive: boolean,
  ) {
    if (!Number.isInteger(maximum) || maximum < 2) throw new RangeError("Invalid cloud budget");
    this.target = this.active = maximum;
  }

  /** Fractional part is the weight of the last contributing octave. */
  get bands(): number {
    return this.active;
  }

  /** @param milliseconds - Elapsed active frame time. Treat this as a pacing
   * symptom, not as a GPU timer. Ignore invalid readings and suspended tabs. */
  sample(milliseconds: number): void {
    if (
      !this.adaptive ||
      !Number.isFinite(milliseconds) ||
      milliseconds <= 0 ||
      milliseconds > 1000
    )
      return;
    const dt = Math.min(100, milliseconds);
    // A shader compile or a tile handoff alone must not drop quality. A dead
    // band between 30 and 45 Hz prevents repeated one-step oscillation.
    this.average += (dt - this.average) * 0.1;
    this.slow = this.average > 1000 / 30 ? this.slow + dt : 0;
    this.spare = this.average < 1000 / 45 ? this.spare + dt : 0;
    if (this.slow >= 900) {
      this.target = Math.max(2, this.target - 1);
      this.slow = 0;
    } else if (this.spare >= 5000) {
      // Recover conservatively. A short fast interval may just be a new
      // camera orientation looking entirely at an opaque ground plane.
      this.target = Math.min(this.maximum, this.target + 1);
      this.spare = 0;
    }
    const step = dt / 420;
    this.active += Math.max(-step, Math.min(step, this.target - this.active));
  }
}
