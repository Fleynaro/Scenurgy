import type { Commercial } from "@scenurgy/buildings-pack/commercial/parameters";

/**
 * @param plate - Occupied dimensions in metres. Width faces the public
 * street; depth runs into the block. Rotating the street changes neither.
 * @param floors - Planned office levels, including the pedestrian end.
 * @param rise - Native floor-to-floor interval.
 * @param rhythm - Supplier's close-set module limit.
 * @param glass - Supplier's daylight preference, from zero to one.
 * @returns Native controls for one unpinned modern office, not a new kit.
 *
 * Keep the manufacturer, pigment and ground lease. A broad slab reads
 * horizontally with longer runs between piers, whereas a slender tower
 * returns to the stock pitch. Never request more bays than that supplier
 * already funds. Both the horizon and native cutters consume these dials.
 */
export function officeGrid(
  plate: { width: number; depth: number },
  floors: number,
  rise: number,
  rhythm: number,
  glass: number,
): Pick<Commercial, "rhythm" | "glazing"> {
  // A three-to-one elevation is the transition between the two profiles.
  // Ease over 1.5 facade widths instead of switching at a floor ID.
  const offset = floors * rise - 3 * plate.width;
  const upright = offset / Math.hypot(offset, 1.5 * plate.width);

  // Beyond three floor heights of working depth from either window wall,
  // increase daylight openings. Bound this design bias so dark suppliers
  // can still coexist with broad curtain glass in the same business area.
  const reach = plate.depth - 6 * rise;
  const daylight = 0.5 + 0.5 * (reach / Math.hypot(reach, 2 * rise));
  const lift = upright > 0 ? glass + upright * (1 - glass) : glass * (1 + upright);
  const demand = 0.85 * lift + 0.15 * daylight;
  return {
    rhythm: Math.max(0.2 * rhythm, rhythm - 0.25 * (1 - upright)),
    // Broad piers in the darkest treatments still need enough clear width
    // for an occupied office; never turn an entire floor into a shopfront.
    glazing: 0.43 + 0.4 * demand,
  };
}
