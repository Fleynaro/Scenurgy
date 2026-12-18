import type { GallerySpatialPlan } from "@scenurgy/asset-sdk";
/** Names are opaque within a pack (not geographic coordinates), except reserved aerial 'overview'.
 * Reject invalid/excessive plans before any work enters the scheduler. Actual cell availability is pack-owned. */
export const validCellId = (id: string) =>
  typeof id === "string" && /^[a-z0-9][a-z0-9_-]{0,63}$/iu.test(id);
export function validSpatialPlan(p: GallerySpatialPlan): boolean {
  if (
    !p ||
    !Array.isArray(p.cells) ||
    !p.cells.length ||
    p.cells.length > 4096 ||
    ![p.gridMetres, p.near, p.mid, p.far, p.hysteresis, p.overviewHeight].every(Number.isFinite) ||
    p.gridMetres <= 0 ||
    p.near <= 0 ||
    p.near >= p.mid ||
    p.mid >= p.far ||
    p.hysteresis < 0 ||
    p.hysteresis >= Math.min(p.near, p.mid - p.near, p.far - p.mid) ||
    p.overviewHeight <= p.hysteresis
  )
    return false;
  const seen = new Set<string>();
  for (const c of p.cells) {
    if (
      !c ||
      !validCellId(c.id) ||
      c.id === "overview" ||
      seen.has(c.id) ||
      !Array.isArray(c.box) ||
      c.box.length !== 4 ||
      !c.box.every(Number.isFinite) ||
      c.box[2] < c.box[0] ||
      c.box[3] < c.box[1]
    )
      return false;
    seen.add(c.id);
  }
  return true;
}
