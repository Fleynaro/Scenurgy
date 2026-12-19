/** Linear brightness of an enabled outlet at zero drive demand. */
export const idleExhaust = 0.16;

/** @param throttle - Pilot drive demand; braking and legacy signed reverse
 * do not light the forward propulsion effect.
 * @param boost - A separate temporary power setting.
 * @param brake - Braking priority over all thrust demand.
 * @returns Visual target only, never a force or a speed-derived signal. */
export function exhaustTarget(throttle: number, boost: boolean, brake: boolean): number {
  if (brake || !Number.isFinite(throttle)) return idleExhaust;
  const drive = Math.max(0, Math.min(1, throttle));
  return idleExhaust + (boost ? 0.84 : 0.64) * drive;
}

/** @param value - Currently visible linear power in [0,1].
 * @param target - Requested normalized output from exhaustTarget.
 * @param dt - Admitted simulation seconds since presentation; no advance
 * while paused. @returns Next value, independent of frame partitioning.
 *
 * Use an exact first-order envelope: attack takes 0.28 s and release takes
 * 0.48 s from 10% to 90% of the change. The slower decay avoids snapping
 * the plume off as it contracts. No fixed per-frame increments or timers. */
export function spoolExhaust(value: number, target: number, dt: number): number {
  if (!(dt > 0) || !Number.isFinite(dt)) return value;
  const transition = target > value ? 0.28 : 0.48;
  return value + (target - value) * -Math.expm1((-Math.log(9) * dt) / transition);
}

/** @param speed - Current game speed (m/s). @param ceiling - Builder drive scale.
 * @returns A nonzero running tail even without a new acceleration command.
 * The scale is relative to ship size/role: a slow capital crossing must
 * not look parked next to a fast passing fighter. Not thrust or gameplay. */
export function runningExhaust(speed: number, ceiling: number): number {
  if (!(speed > 0.035) || !Number.isFinite(speed)) return idleExhaust;
  const reference = Math.max(14, Math.min(95, ceiling * 0.18));
  const progress = Math.max(0, speed) / (Math.max(0, speed) + reference * 0.55);
  return idleExhaust + 0.57 * progress;
}
