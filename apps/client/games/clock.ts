/**
 * An independent clock per sandbox. Wall time can stutter, but the solver
 * always receives the same number of seconds, and a late frame cannot force
 * unbounded catch-up work. This type deliberately has no DOM or Babylon clock.
 */
export class FixedClock {
  private remainder = 0;
  private missed = 0;

  /**
   * @param stepSeconds - Fixed seconds per physics tick in [0.000001, 1].
   * @param maxSteps - Maximum solver calls per presentation frame (1 through 64).
   */
  constructor(
    readonly stepSeconds = 1 / 120,
    readonly maxSteps = 8,
  ) {
    if (!(stepSeconds >= 1e-6 && stepSeconds <= 1)) throw RangeError("Invalid physics timestep.");
    if (!Number.isSafeInteger(maxSteps) || maxSteps < 1 || maxSteps > 64)
      throw RangeError("Invalid physics work budget.");
  }

  /** @returns Fraction of the next tick retained for visual interpolation. */
  get alpha() {
    return this.remainder / this.stepSeconds;
  }

  /** @returns Discarded simulation seconds since the last reset, including holds. */
  get droppedSeconds() {
    return this.missed;
  }

  /** Drop sub-frame time and telemetry on restart or observer resume. */
  reset(): void {
    this.remainder = 0;
    this.missed = 0;
  }

  /**
   * @param elapsedSeconds - Nonnegative wall-clock delta in seconds, not milliseconds.
   * @param step - Advance one fixed tick; return false BEFORE mutating a pose if
   * its swept footprint would leave the committed contact data.
   * @returns Successful ticks. A blocked frame discards its remaining time:
   * regaining coverage must not propel the car through the newly loaded page.
   */
  advance(
    elapsedSeconds: number,
    step: ((seconds: number) => void) | ((seconds: number) => boolean),
  ): number {
    if (!Number.isFinite(elapsedSeconds) || elapsedSeconds < 0)
      throw RangeError("Invalid frame duration.");
    // Clip *new* wall time first, keeping prior fractional carry. In particular
    // a tab left in the background cannot accumulate a multi-frame backlog.
    const limit = this.stepSeconds * this.maxSteps;
    this.missed += Math.max(0, elapsedSeconds - limit);
    this.remainder += Math.min(elapsedSeconds, limit);
    let count = 0;
    // Rounding near an exact integer tick must not change the next input's
    // frame. The epsilon is relative to this clock, not a fixed time quantum.
    const tolerance = this.stepSeconds * 1e-12;
    while (count < this.maxSteps && this.remainder >= this.stepSeconds - tolerance) {
      if (step(this.stepSeconds) === false) {
        this.missed += this.remainder;
        this.remainder = 0;
        break;
      }
      count++;
      this.remainder = Math.max(0, this.remainder - this.stepSeconds);
    }
    return count;
  }
}
