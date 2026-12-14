import { ramp } from "./climate";

/** The existing resident woodland's upper leader limit, not permission to
 * create giant trees to escape a pit. Even at full pressure retain more
 * than half the horizontal spread of the same shape in an open field. */
export const hillsideLimits = Object.freeze({ leader: 10.6, width: 0.52 });

/** @param height - Open-grown leader height in metres.
 * @param rise - Uphill rise over the unadapted crown reservation, in metres.
 * @param crownBase - Original first branch as a fraction of tree height.
 * @param droop - Natural downward tip fraction. @param lift - Natural shoot ascent.
 * @returns The same species in a steeper exposure. This is a growth response,
 * not a certificate of separation from an arbitrarily steep rock face. */
export function hillsideCrown(
  height: number,
  rise: number,
  crownBase: number,
  droop: number,
  lift: number,
) {
  if (!rise) return { crownBase, droop, lift, width: 1, height };
  const g = rise / height,
    lean = ramp(0.02, 0.4, g);
  // Growth controls are expressed in hundredths. Keep the old first limb as
  // a floor; leave space below it for the hanging lower sprays, especially
  // for drooping conifers. Preserve at least the top 28% for a live crown.
  const step = (v: number) => Math.round(v * 100) / 100;
  return {
    crownBase: step(
      Math.max(crownBase, Math.min(0.72, g + (0.12 + 0.24 * droop) * ramp(0, 0.05, g))),
    ),
    droop: step(droop * (1 - 0.86 * lean)),
    lift: step(lift + (1 - lift) * 0.5 * lean),
    // Once the bank reaches 39% of the leader, bias growth toward the light
    // instead of outward. Above the width floor, extend the leader toward
    // rise / .72 (rounded to 1.4); never exceed the existing ceiling.
    width: Math.max(hillsideLimits.width, Math.min(1, 0.39 / g)),
    height: Math.max(height, Math.min(hillsideLimits.leader, 1.4 * rise)),
  };
}
