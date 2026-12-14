import { designs, plots, type Lot } from "./plots";
import type { Occurrence } from "../buildings";
import { sectionControls } from "../buildings/controls";
import type { TerrainPad } from "../terrain";

export const sanctuary = {
  id: "temple",
  x: -1510,
  y: 20,
  z: 1340,
  width: 1290,
  depth: 1290,
} as const;

/** No speculative relocation here: each civic parcel owns a measurable
 * forecourt beyond its full-radius eave. Separate low-rise easements are
 * measured from the centre to the *nearest* side of any other bearing. */
export const forecourts = new Map([
  ["senate", 230],
  ["forum", 131],
]);
export const precincts = [
  { id: "senate", radius: 1450 },
  { id: "forum", radius: 880 },
  { id: "temple", radius: 1510 },
] as const;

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
    // A district-wide change can push the shortest low-rise parcels
    // below the loft builder’s minimum. Bound only the derived height,
    // never the authored address or either civic landmark.
    const [, , minHeight, maxHeight] = sectionControls.height;
    const profile = {
      ...design,
      width,
      depth,
      height:
        design.lip > 0 || rise === 100
          ? height
          : Math.min(maxHeight, Math.max(minHeight, Math.round((height * rise) / 100))),
    };
    mounts.push({ id, x, y, z, yaw, profile, detail });
    // Axis-aligned reservations also contain turned rectangular towers. A
    // five metre margin permits pilasters without a new terrain survey.
    const margin = forecourts.get(id) ?? 5;
    pads.push({
      id,
      x,
      y,
      z,
      width: Math.ceil(c * width + s * depth) + 2 * margin,
      depth: Math.ceil(s * width + c * depth) + 2 * margin,
    });
  }
  // Measure to the *box edge*, not to the centre of a tall tower.
  // Perimeter monuments are deliberately excluded from one another's
  // generic tower covenant. Alternate surveys may omit either rotunda.
  const clearances = precincts.flatMap(({ id, radius }) => {
    const site = pads.find((p) => p.id === id);
    if (!site) return [];
    let nearest = Infinity;
    for (const [i, building] of mounts.entries()) {
      if (building.profile.lip > 0 || building.y + building.profile.height <= 150) continue;
      const p = pads[i + 1];
      if (!p) throw new Error("Missing building bearing");
      nearest = Math.min(
        nearest,
        Math.hypot(
          Math.max(0, Math.abs(site.x - p.x) - p.width / 2),
          Math.max(0, Math.abs(site.z - p.z) - p.depth / 2),
        ),
      );
    }
    if (lots === plots && nearest < radius) throw new RangeError("Blocked civic setback: " + id);
    return Number.isFinite(nearest) ? [{ id, radius, nearest }] : [];
  });
  return { mounts, pads, clearances };
}
