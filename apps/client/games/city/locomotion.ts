/** An input blend, not a clock reset: walking and running retain their
 * shared distance-based stride phase. Ease the commanded speed as well as the
 * pose, so the actor does not cross extra metres under a still-walking foot. */
export function sprintBlend(value: number, running: boolean, dt: number): number {
  const goal = running ? 1 : 0;
  const step = Math.max(0, dt) / (running ? 0.46 : 0.39);
  return running ? Math.min(goal, value + step) : Math.max(goal, value - step);
}

export function easeUnit(value: number): number {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
}

/** Measured CMU phase proportions are shortened before takeoff for a responsive button.
 * Arcade flight belongs to the walk solver: the clip never moves collision feet. */
export const jumpTiming = {
  prepare: 0.11,
  absorb: 0.15,
  recover: 0.255,
} as const;
export type JumpCue =
  | {
      readonly stage: "prepare" | "flight" | "recover";
      readonly time: number;
      readonly forward: number;
    }
  | undefined;

export class JumpTrack {
  private pending = false;
  private air = false;
  private time = 0;
  private recovering = false;
  private forward = 0;

  get cue(): JumpCue {
    if (this.pending) return { stage: "prepare", time: this.time, forward: this.forward };
    if (this.recovering) return { stage: "recover", time: this.time, forward: this.forward };
    if (this.air) return { stage: "flight", time: 0, forward: this.forward };
    return undefined;
  }

  get preparing(): boolean {
    return this.pending;
  }

  /** Latched taps survive key-up. Do not start another windup in the air. */
  step(button: boolean, airborne: boolean, forward: number, dt: number): boolean {
    if (button && !airborne && !this.pending) {
      this.recovering = false;
      this.pending = true;
      this.time = 0;
      this.forward = Math.max(0, Math.min(1, forward));
    }
    if (this.recovering) {
      this.time += dt;
      if (this.time >= jumpTiming.absorb + jumpTiming.recover) this.recovering = false;
    }
    if (!this.pending) return false;
    if (airborne) {
      this.pending = false;
      return false;
    }
    this.time += dt;
    if (this.time < jumpTiming.prepare) return false;
    this.pending = false;
    return true;
  }

  /** Use the first actual contact, including car roofs and stairs. */
  landed(airborne: boolean) {
    if (this.air && !airborne) {
      this.time = 0;
      this.recovering = true;
    }
    this.air = airborne;
  }

  reset() {
    this.pending = this.air = this.recovering = false;
    this.time = this.forward = 0;
  }
}
