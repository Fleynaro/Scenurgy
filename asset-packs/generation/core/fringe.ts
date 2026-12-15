import type { Area, Bounds, Context, Line } from "../contracts";

/** @param feature - Physical zone, not an arbitrary context or style overlay.
 * @param bounds - Source bounds in metres, before clipping to a worker page.
 * @param world - World controls, overridden by the zone's own values.
 * @returns Maximum additional graded land. A local 265 m road query plus
 * 115 m stays strictly inside the existing 384 m source window. The cap
 * is independent of viewport, stream order, LOD and optional furnishings.
 * Hamlets and small drawings keep their existing fine-grained stock. */
export function fringeReach(feature: Area | Line, bounds: Bounds, world?: Context): number {
  if (
    feature.role !== "city" ||
    (feature.context?.era ?? world?.era) === "medieval" ||
    (feature.context?.density ?? world?.density) === 0
  )
    return 0;
  const scale = Math.min(bounds.max.x - bounds.min.x, bounds.max.z - bounds.min.z);
  const spread = Number(feature.context?.urbanSpread ?? world?.urbanSpread ?? 0.8);
  return scale < 230 ? 0 : Math.min(115, 0.29 * scale) * spread;
}
