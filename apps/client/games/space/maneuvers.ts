/**
 * Fixed-tick choreography for fictional SpaceSim craft. These are authored
 * cubic-like screen poses: no aircraft model, targeting or evasive controller.
 */
export type SpaceTrick = "roll" | "reverse";
export type TrickControls = Readonly<{ presses: number; blocked: boolean }>;
export type TrickView = Readonly<{ kind: SpaceTrick; phase: number; side: -1 | 1 }>;
export type TrickPower = Readonly<{ spend: number; reserved: number }>;

const tapSeconds = 0.20;
export const poweredRollSeconds = 4;
const shoulder = 0.18;
const tau = Math.PI * 2;
const arc = Math.PI;

/** Flat angular rates at both ends, sinusoidal rise/fall through the
 * shoulders, exact monotonic angle integral. Retain the calibrated flight
 * speed; the angular rate builds rather than stepping from zero to max. */
function angleFraction(t: number): number {
  if (t >= 1) return 1;
  if (t > 1 - shoulder) return 1 - angleFraction(1 - t);
  if (t >= shoulder) return (t - shoulder / 2) / (1 - shoulder);
  return (t - (shoulder / Math.PI) * Math.sin((Math.PI * t) / shoulder)) / (2 * (1 - shoulder));
}

interface Cycle {
  readonly kind: SpaceTrick;
  readonly side: -1 | 1;
  readonly ticks: number;
  readonly unit: number;
  tick: number;
}

export class FlightManeuver {
  private armedFor = 0;
  private active: Cycle | undefined;
  private phaseStart = 0;
  private visible: TrickView | undefined;
  private repeats = false;
  rollRate = 0;
  yawRate = 0;
  power: TrickPower = { spend: 0, reserved: 0 };

  cancel() {
    this.active = undefined;
    this.visible = undefined;
    this.phaseStart = this.armedFor = 0;
    this.repeats = false;
    this.rollRate = this.yawRate = 0;
    this.power = { spend: 0, reserved: 0 };
  }

  /** A rising edge comes from a real controller, not browser repeat.
   * Delay only the first cycle; hold repeats only after that complete
   * cycle. Ignore late presses during an active authored curve. */
  step(dt: number, controls: TrickControls, held: boolean, speed: number, reserve: number,
    turnRate: number, manual: number) {
    this.visible = undefined;
    this.rollRate = this.yawRate = 0;
    this.power = { spend: 0, reserved: 0 };
    if (controls.blocked || speed <= 0) {
      this.cancel();
      return;
    }
    // A reverse is one-shot even when its second press is held.
    if (!held) this.repeats = false;
    if (!this.active) {
      let kind: SpaceTrick | undefined;
      if (controls.presses >= 2 || (controls.presses > 0 && this.armedFor > 0)) {
        this.armedFor = 0;
        kind = "reverse";
      } else if (controls.presses > 0) {
        this.armedFor = tapSeconds;
        this.repeats = false;
      } else if (this.armedFor > 0) {
        this.armedFor -= dt;
        if (this.armedFor <= 1e-9) {
          this.armedFor = 0;
          kind = "roll";
        }
      } else if (this.repeats && held) kind = "roll";
      if (kind) {
        const duration = kind === "reverse" ? 2.12 : Math.max(.86, tau / Math.max(3.30, turnRate * 2.17));
        const ticks = Math.ceil(duration / dt);
        const cost = (ticks * dt) / poweredRollSeconds;
        this.repeats = kind === "roll" && held;
        if (reserve + 1e-10 >= cost)
          this.active = { kind, side: manual < 0 ? -1 : 1, ticks, unit: dt / poweredRollSeconds, tick: 0 };
        else this.repeats = false; // do not auto-pulse if empty and still held
      }
    }
    const cycle = this.active;
    if (!cycle) return;
    const {kind, side, ticks, unit} = cycle;
    this.phaseStart = cycle.tick / ticks;
    this.power = { spend: unit, reserved: (ticks - cycle.tick) * unit };
    const phase = ++cycle.tick / ticks;
    const step = (angleFraction(phase) - angleFraction(this.phaseStart)) / dt;
    this.rollRate = side * tau * step;
    if (kind === "reverse") this.yawRate = side * arc * step;
    this.visible = {kind, phase, side};
    if (cycle.tick === ticks) this.active = undefined;
  }

  sample(alpha: number): TrickView | undefined {
    const v = this.visible;
    return v && { ...v, phase: this.phaseStart + alpha * (v.phase - this.phaseStart) };
  }
}
