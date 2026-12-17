import type { XZ } from "../contracts";
import { surveyBearing } from "./bearing";
import type { LandSurface } from "./fields";

/** A world-anchored, convex patch; neither LOD nor the chosen tree pose
 * participates in the terrain contact decision. */
export function groveFootprint(p: XZ, reach: number): readonly XZ[] {
  return [
    { x: p.x - reach, z: p.z - reach },
    { x: p.x + reach, z: p.z - reach },
    { x: p.x + reach, z: p.z + reach },
    { x: p.x - reach, z: p.z + reach },
  ];
}

/** Survey the whole 1.60 m support square for the trunk collars (largest
 * stock trunk radius is 0.32 m before flare). Keep the upright tree,
 * lower its socket at most 5.2 cm, and actually bury the full collar.
 * A local ledge cannot masquerade as an admissible support on one sample. */
export function groveTreeSeat(field: LandSurface, p: XZ, footprint: readonly XZ[]) {
  const bearing = surveyBearing(field, footprint);
  if (!bearing || bearing.max - bearing.min > 0.105) return;
  const centre = field.groundAt(p);
  if (centre - bearing.min > 0.05) return;
  return bearing.min - 0.002;
}

/** All blade bases lie 0.066 m beneath the same fitted plane, independently
 * of the Near/Mid vertices. Measure the excess against the original signed
 * terrain triangles over that entire support and sink only if necessary.
 * The lower mesh packet and its stems never need a separate grade. */
export function groveGrassSeat(
  field: LandSurface,
  p: XZ,
  footprint: readonly XZ[],
  grade: Readonly<{ yaw: number; slope: number; y: number }>,
) {
  const x = Math.sin(grade.yaw) * grade.slope, z = Math.cos(grade.yaw) * grade.slope;
  const fitted = (a: XZ) => grade.y + x * (a.x - p.x) + z * (a.z - p.z);
  const residual = surveyBearing(field, footprint, fitted);
  if (!residual || residual.max > 0.095) return;
  const sink = Math.max(0, -residual.min - 0.064);
  return sink <= 0.045 ? grade.y - sink : undefined;
}
