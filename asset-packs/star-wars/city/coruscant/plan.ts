import { designs, plots, type Lot } from "./plots";
import type { Occurrence } from "../buildings";
import type { TerrainPad } from "../terrain";

export const sanctuary = {
  id: "temple",
  x: -1100,
  y: 20,
  z: 1240,
  width: 920,
  depth: 920,
} as const;

/** A local survey of fixed addresses. Height is the one global transform,
 * applied only to ordinary towers. No search, pseudo-random relocation,
 * World registry or dependency on sight lines is involved.
 * @param rise - Ordinary building height as a percentage.
 * @param lots - Authored addresses, replaceable for another district.
 * @returns The skyline sequence and the matching exact bearing rectangles. */
export function surveyDistrict(rise = 100, lots: readonly Lot[] = plots) {
  if (!Number.isInteger(rise) || rise < 65 || rise > 125)
    throw new RangeError("Unsupported skyline scale");
  const mounts: Occurrence[] = [],
    pads: TerrainPad[] = [sanctuary];
  for (const [id, x, z, width, depth, height, recipe, yaw, y, detail] of lots) {
    const a = (yaw * Math.PI) / 180,
      c = Math.abs(Math.cos(a)),
      s = Math.abs(Math.sin(a));
    const design = designs[recipe];
    const profile = {
      ...design,
      width,
      depth,
      height: design.lip > 0 ? height : Math.round((height * rise) / 100),
    };
    mounts.push({ id, x, y, z, yaw, profile, detail });
    // Axis-aligned reservations also contain turned rectangular towers. A
    // five metre margin permits pilasters without a new terrain survey.
    pads.push({
      id,
      x,
      y,
      z,
      width: Math.ceil(c * width + s * depth) + 10,
      depth: Math.ceil(s * width + c * depth) + 10,
    });
  }
  return { mounts, pads };
}
