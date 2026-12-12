/** @param floor - Top of the ground deck in local metres.
 * @param clearance - Lower edge of the doorway above the road.
 * @returns Number of rises between the sill and the landing. The 240 mm
 * design target limits the height of each step for this static display. */
export const riseCount = (floor: number, clearance: number) =>
  Math.max(1, Math.ceil((floor - clearance) / 0.24));

/** @param width - Full shell width in metres.
 * @param floor - Top of landing, metres. @param clearance - Bottom of skirt.
 * @returns Cut depth measured from the outside of the shell, or zero if
 * the 60 mm wall rebate suffices. Dedicate 260 mm per tread, reserving at
 * least 32% of even the narrowest shell for a through aisle between stairs. */
export function stepDepth(width: number, floor: number, clearance: number): number {
  const n = riseCount(floor, clearance);
  return n === 1 ? 0 : Math.min(0.26 * (n - 1) + 0.06, width * 0.34);
}
