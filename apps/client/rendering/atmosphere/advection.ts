import { cloudLayers } from "@scenurgy/atmosphere-pack";
import type { Atmosphere } from "@scenurgy/atmosphere-pack";
import type { Vec3 } from "@scenurgy/contracts";

/** The profile has already been admitted by the asset pack. */
type Wind = Pick<Atmosphere, "cloudScale" | "north" | "bearing" | "wind">;

/** @param value - Signed coordinate in complete texture periods.
 * @returns A bounded phase in the repeating lattice, before float32 upload. */
const repeat = (value: number) => {
  const phase = value - Math.floor(value);
  // A tiny negative sine near a cardinal bearing can round up to one.
  return phase === 1 ? 0 : phase;
};

/**
 * @param size - Side of the shared noise pattern, in lattice cells.
 * @returns Per-lease integrator. The returned frame is borrowed until the next step.
 *
 * Integrate velocity, not speed times total age. A paused wind edit must not
 * teleport the entire sky. Keep the displacement separate from the eye so
 * camera-only travel never integrates floating-point errors or local rebases.
 */
export function cloudMotion(size: number) {
  // Ice has larger features and faster advection. Along/across are the
  // two anisotropic scales also used on the projected ray in radiance.ts.
  const scale = 1.7,
    speed = 1.6,
    along = cloudLayers.along,
    across = cloudLayers.across;
  let period = 0,
    u = 0,
    v = 0,
    s = 0,
    t = 0;
  const frame = { windX: 0, windZ: 0, iceScale: 0, waterU: 0, waterV: 0, iceU: 0, iceV: 0 };
  /** @param p - Current local wind and correlation length.
   * @param eye - Camera position plus signed world origin in metres.
   * @param seconds - Active seconds since the last step, zero for a pause or edit.
   * @returns Wind basis and fractional world-space offsets for both layers. */
  return (p: Wind, eye: Vec3, seconds: number): Readonly<typeof frame> => {
    const angle = ((p.north + p.bearing) * Math.PI) / 180;
    const wx = Math.sin(angle),
      wz = -Math.cos(angle);
    const [x, , z] = eye;
    const next = size * p.cloudScale;
    const iceU = (along * (x * wx + z * wz)) / (scale * next);
    const iceV = (across * (z * wx - x * wz)) / (scale * next);

    // When changing scale or the cirrus orientation, retain the texel at
    // the eye's vertical axis: old projection + offset = new projection +
    // adjusted offset. Otherwise even a one-degree edit can skip thousands
    // of formations on a long flight. No previous world position is needed.
    if (period && (period !== next || wx !== frame.windX || wz !== frame.windZ)) {
      u += x / period - x / next;
      v += z / period - z / next;
      s += (along * (x * frame.windX + z * frame.windZ)) / (scale * period) - iceU;
      t = repeat(t + ((across * (z * frame.windX - x * frame.windZ)) / (scale * period) - iceV));
    }
    period = next;
    const travel = (seconds * p.wind) / period;
    u = repeat(u - travel * wx);
    v = repeat(v - travel * wz);
    // Ice moves along its own first axis, never across its wind direction.
    s = repeat(s - (travel * speed * along) / scale);
    frame.windX = wx;
    frame.windZ = wz;
    frame.iceScale = scale * p.cloudScale;
    frame.waterU = repeat(x / period + u);
    frame.waterV = repeat(z / period + v);
    frame.iceU = repeat(iceU + s);
    frame.iceV = repeat(iceV + t);
    return frame;
  };
}
