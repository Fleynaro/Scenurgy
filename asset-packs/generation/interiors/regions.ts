import type { Area, XZ } from "../contracts";
import { boundsOf, dice, pointInPolygon, segmentDistance } from "../core";
import { indoorLimits, within, type Chamber } from "./geometry";

/** @param area - A context field with a hard regional quantity.
 * @param seed - World key. @returns Bounded interior candidate centres.
 * A concave scope's centroid need not be inside. Rank actual safe samples
 * by distance to every edge, but still check the *whole* footprint later. */
export function candidates(area: Area, seed: number): XZ[] {
  const { min, max } = boundsOf(area.points);
  const s = dice(seed, "scope/" + area.id);
  const places: { p: XZ; clearance: number }[] = [];
  for (let i = 0; i < indoorLimits.candidates; i++) {
    const u = i ? (s + i * 0.754877666) % 1 : 0.5,
      v = i ? (s + i * 0.569840291) % 1 : 0.5;
    const p = { x: min.x + u * (max.x - min.x), z: min.z + v * (max.z - min.z) };
    if (!pointInPolygon(p, area.points)) continue;
    let clearance = Infinity;
    for (const [k, a] of area.points.entries()) {
      const b = area.points[(k + 1) % area.points.length];
      if (b) clearance = Math.min(clearance, segmentDistance(p, a, b));
    }
    places.push({ p, clearance });
  }
  return places.sort((a, b) => b.clearance - a.clearance).map(({ p }) => p);
}

/** @param r - Existing candidate host. @param scope - Validated region.
 * @param centres - Samples above. @returns A conservative filter. The final
 * inclusion test still rejects a corner, a notch or an unsupported base. */
export function couldHost(r: Chamber, scope: Area, centres: readonly XZ[]) {
  return (
    r.floor === (scope.floor ?? 0) &&
    (pointInPolygon(r.point, scope.points) ||
      centres.some((p) => within(r.cell.outline, p, 0.65)) ||
      scope.points.some((p) => within(r.cell.outline, p, 0.65)))
  );
}
