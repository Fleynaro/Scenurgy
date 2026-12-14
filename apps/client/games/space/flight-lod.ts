/** Provider detail band, independent from the user's geometry and material budgets. */
export type FlightLod = "near" | "mid" | "far";

/** @param radius - Circumscribed radius in world units (stable across swaps).
 * @param distance - Camera to centre in the same units.
 * @param fov - Vertical field of view in radians, including optical zoom.
 * @param shown - Last *presented* band; omitted at first assembly.
 * @returns The projected size band, even when crossing both thresholds in one frame.
 *
 * Under perspective, diameter / frame height ≈ radius / (distance × tan(fov/2)).
 * A fixed metre threshold would undersample capital craft but overdraw fighters.
 * Around half and one seventh of the screen the two detailed representations
 * become useful. The overlap on return prevents recooking at every little jog.
 */
export function contactLod(
  radius: number,
  distance: number,
  fov: number,
  shown?: FlightLod,
): FlightLod {
  const span = distance * Math.tan(fov * 0.5);
  if (span <= radius * (shown === "near" ? 2.45 : 2)) return "near";
  if (span <= radius * (shown === "far" ? 6.2 : 7.5)) return "mid";
  return "far";
}
