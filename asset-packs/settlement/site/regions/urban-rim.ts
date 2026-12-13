import { GeometryBudget, validatePolygon } from "@scenurgy/contracts";
import type { Cell } from "../model";
import type { FrontageZone, StationBox } from "./contracts";

/** @param box - Already checked, bounded signed survey grant.
 * @param outline - Untrusted implicit-closure polygon in station corners.
 * @returns Whether the ordinary region checker accepts a simple boundary.
 * At most 24 edges keep per-station clipping bounded, even in a rejected
 * plan. The survey's 16,384-station account still covers the entire box. */
export function admissibleRim(box: StationBox, outline: readonly Cell[]): boolean {
  if (
    !Array.isArray(outline) ||
    outline.length < 3 ||
    outline.length > 24 ||
    !outline.every(
      (v: Cell) =>
        Array.isArray(v) &&
        (v as readonly unknown[]).length === 2 &&
        v.every(Number.isSafeInteger) &&
        v[0] >= box.min[0] &&
        v[0] <= box.end[0] &&
        v[1] >= box.min[1] &&
        v[1] <= box.end[1],
    )
  )
    return false;
  try {
    validatePolygon(outline, "/frontages/outline", new GeometryBudget(276));
    return true;
  } catch {
    return false;
  }
}

/** @param a - First admitted polygon. @param b - Proposed second boundary.
 * @returns Equality up to winding and cyclic rotation. Unspecified groups
 * inherit the common shape; two unequal surveys may not compete for a box. */
export function sameRim(a: readonly Cell[], b: readonly Cell[]): boolean {
  const n = a.length,
    p = a[0];
  if (n !== b.length || !p) return false;
  const start = b.findIndex(([x, z]) => x === p[0] && z === p[1]);
  return (
    start >= 0 &&
    [1, -1].some((sign) =>
      a.every(([x, z], i) => {
        const q = b[(n + start + i * sign) % n];
        return q?.[0] === x && q[1] === z;
      }),
    )
  );
}

/** @param zones - Disjoint-or-identical admitted declarations.
 * @returns Effective grants for stock, pose and contact readers, without
 * mutating the original authoring input or serializing an inferred copy.
 * There are at most sixteen service groups per signed operation. */
export function commonRims(zones: readonly FrontageZone[]): readonly FrontageZone[] {
  if (!zones.some((z) => z.outline || z.promenade)) return zones;
  return zones.map((z) => {
    const uses = zones.filter(
      (q) =>
        q.min[0] === z.min[0] &&
        q.min[1] === z.min[1] &&
        q.end[0] === z.end[0] &&
        q.end[1] === z.end[1],
    );
    const outline = z.outline ?? uses.find((q) => q.outline)?.outline;
    const promenade = z.promenade ?? uses.find((q) => q.promenade)?.promenade;
    const walkWidth = z.walkWidth ?? uses.find((q) => q.walkWidth !== undefined)?.walkWidth;
    return {
      ...z,
      ...(outline && { outline }),
      ...(promenade && { promenade }),
      ...(walkWidth !== undefined && { walkWidth }),
    };
  });
}

/** @param outline - A validated integer ring; absent for ordinary rectangles.
 * @param x - West station. @param z - North station.
 * @param radiusX - Half-span in stations, zero for a single cell.
 * @param radiusZ - Independent depth, e.g. a quarter-turned apartment.
 * @returns Whether the **entire** closed, positive-area rectangle belongs
 * to the district, allowing tangency. A centre test or four inside corners
 * alone miss concave notches and slivers between stations.
 *
 * Reject any edge that enters the open rectangle. The separating axes are
 * global X, Z and the segment normal. Use twice the rectangle centre and
 * full spans so every product is an exact integer, including at distant
 * signed coordinates (differences bounded by the 16,384-station box).
 * With no interior boundary, one ordinary even-odd ray determines the
 * whole connected rectangle. No sampling step, winding or epsilon policy. */
export function fitsRim(
  outline: readonly Cell[] | undefined,
  x: number,
  z: number,
  radiusX = 0,
  radiusZ = radiusX,
): boolean {
  if (!outline) return true;
  let previous = outline.at(-1);
  if (!previous) return false;
  const west = x - radiusX,
    east = x + radiusX + 1,
    north = z - radiusZ,
    south = z + radiusZ + 1;
  const cx = west + east,
    cz = north + south;
  let inside = false;
  for (const next of outline) {
    const [a, b] = previous,
      [c, d] = next;
    const dx = c - a,
      dz = d - b;
    const distance = dx * (cz - 2 * b) - dz * (cx - 2 * a);
    if (
      Math.max(a, c) > west &&
      Math.min(a, c) < east &&
      Math.max(b, d) > north &&
      Math.min(b, d) < south &&
      Math.abs(distance) < Math.abs(dx) * (south - north) + Math.abs(dz) * (east - west)
    )
      return false;
    if (2 * b > cz !== 2 * d > cz && distance > 0 === dz > 0) inside = !inside;
    previous = next;
  }
  return inside;
}
