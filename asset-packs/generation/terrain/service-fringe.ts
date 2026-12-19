import type { Area, Bounds, Context, LandUse, PageInput, XZ } from "../contracts";
import { boundsOf } from "../core/index";
import { expand, pointBounds, spatialIndex, touches } from "../core/spatial";
import { distance, noise } from "./fields";

const outer = 46;
const uses = ["industrial", "service"] as const;
type Use = (typeof uses)[number];
type Gate = { readonly zone: Area; readonly use: Use; readonly winding: number };
type DryForm = "stubble" | "tussocks";
type VergeWindow = Pick<PageInput, "lod" | "map" | "bounds" | "contextAt" | "protectedLand" | "landUseOverlap">;
const hasUse = (u: LandUse | undefined): u is Use => u === "industrial" || u === "service";

/** @param p - Previously admitted root outside the work enclosure.
 * @param gate - An actual authored contour (not its bounding rectangle).
 * @returns A point in the immediate interior, unless the nearest corner
 * gives an ambiguous answer. The effective author use is checked there. */
function innerPoint(p: XZ, gate: Gate): XZ | undefined {
  let best = Infinity;
  let result: XZ | undefined;
  const points = gate.zone.points;
  for (let i = 0; i < points.length; i++) {
    const a = points[i]!, b = points[(i + 1) % points.length]!;
    const x = b.x - a.x, z = b.z - a.z;
    const l = Math.hypot(x, z);
    if (l <= .001) continue;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * x + (p.z - a.z) * z) / (l * l)));
    const xAt = a.x + x * t, zAt = a.z + z * t;
    const gap = Math.hypot(p.x - xAt, p.z - zAt);
    if (gap < best) {
      best = gap;
      result = { x: xAt - gate.winding * z * .75 / l, z: zAt + gate.winding * x * .75 / l };
    }
  }
  return result && distance(result, gate.zone) < -.08 ? result : undefined;
}

/** @param input - Native page with its authoritative author-zone index.
 * @returns A selector for existing dry, unreserved flora within 46m of a
 * deliberately drawn work enclosure. This does not admit any new flora.
 * Exterior plots choose weathered stubble near the disturbed soil and
 * isolated lean seed heads in broad shelter farther out. A work-use
 * mask, author override or occupied path always has precedence. */
export function serviceFringe(input: VergeWindow) {
  const overlaps = input.landUseOverlap;
  if (input.lod === 2 || !overlaps) return undefined;
  const broad = expand(input.bounds, outer + 8);
  const gates = input.map.features.flatMap((zone) => {
    const use = zone.context?.landUse;
    if (zone.kind !== "area" || (zone.role !== "context" && zone.role !== "district") ||
        zone.id.startsWith("~auto:") || !hasUse(use)) return [];
    const bounds = expand(boundsOf(zone.points), outer);
    if (!touches(broad, bounds)) return [];
    const o = zone.points[0]!;
    let area = 0;
    for (let i = 0; i < zone.points.length; i++) {
      const a = zone.points[i]!, b = zone.points[(i + 1) % zone.points.length]!;
      area += (a.x - o.x) * (b.z - o.z) - (a.z - o.z) * (b.x - o.x);
    }
    const value: Gate = { zone, use, winding: Math.sign(area) };
    return value.winding ? [{ bounds, value }] : [];
  });
  if (!gates.length) return undefined;
  const nearby = spatialIndex(gates);
  const seed = input.map.seed;
  return (p: XZ, context: Context, footprint: Bounds): DryForm | undefined => {
    if (context.region !== "russia" || (context.era !== undefined && context.era !== "modern") ||
        hasUse(context.landUse) || context.density === 0 || context.plantCover === 0 ||
        context.urbanDetail === 0 || context.snow || context.winter) return undefined;
    let separation = outer;
    for (const g of nearby(pointBounds(p))) {
      const d = distance(p, g.zone);
      if (d <= 0) return undefined;
      if (d >= separation || d < 10) continue;
      const inner = innerPoint(p, g);
      if (inner && input.contextAt(inner).landUse === g.use) separation = d;
    }
    if (separation === outer) return undefined;
    const { min, max } = footprint;
    const loop = [min, { x: max.x, z: min.z }, max, { x: min.x, z: max.z }];
    // The era survey is shared by the entire drawing. A distant historic
    // area does not veto this verge; a protected sliver through its occupied
    // ground does, even when the root and all four corners remain modern.
    if (input.protectedLand?.(loop) || overlaps(loop, uses)) return undefined;
    // A connected but uneven belt; coherent gaps and pockets follow the
    // author's oblique edge rather than repeated cells or an axis-aligned pad.
    const patch = noise(seed ^ 4813, p.x + .24 * p.z, p.z, 38) +
      .22 * noise(seed ^ 1699, p.x, p.z, 12);
    if (patch < -.42 || (separation >= 40 && patch < -.10)) return undefined;
    return separation < 25 + 8 * patch ? "stubble" : "tussocks";
  };
}
