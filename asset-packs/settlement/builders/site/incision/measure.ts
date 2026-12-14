import { sitePedestrian } from "../../../site/model";
import type { SitePoint } from "../stream";
import { openSheet } from "../descent/sheet";
import { column, type Triangle } from "../cavern-check";
import type { clip as clipPlane } from "../karst-check";

const radius = sitePedestrian.radius + sitePedestrian.skinMetres + sitePedestrian.lateralMarginM;
const half = sitePedestrian.stepMetres / 2;
// At a crease, the spherical foot rises by at most r*(sqrt(1+g²)-1).
// Add that *once* even if the crease lands at the start of a half step.
// Check both directions with the same absolute slope, including the last
// short push to the blind cap.
const lift = (g: number) => half * g + radius * (Math.hypot(1, g) - 1);

/** @param polygon - Convex fragment clipped to one dry lane in metres.
 * @returns Signed XZ area, positive for an upward floor. Use a local
 * origin so a tiny sliver next to a turn does not subtract large products. */
function projected(polygon: readonly SitePoint[]) {
  const p = polygon[0];
  if (!p) return 0;
  let sum = 0;
  for (let i = 2; i < polygon.length; i++) {
    const b = polygon[i - 1],
      c = polygon[i];
    if (!b || !c) return NaN;
    sum += (b[2] - p[2]) * (c[0] - p[0]) - (b[0] - p[0]) * (c[2] - p[2]);
  }
  return sum / 2;
}

/** @param claims - Measured, named owner faces. @param path - Actual exit.
 * @param bend - Axis start on the common turn. @param advance - Metres
 * per reach, independently derived from the dry parcel. @param clip -
 * Shared convex plane cutter, no dependency on a generated cross section.
 * @returns True only for continuous bidirectional support and overhead
 * clearance all the way to the real cap. A ramp welded to a flat floor
 * at the two probes can still contain a hole or contact step in between.
 * Clip the actual triangles; no fixed sampling stride can miss a notch. */
export function gradePassage(
  claims: ReadonlyMap<string, readonly Triangle[]>,
  path: string,
  bend: SitePoint,
  advance: number,
  clip: typeof clipPlane,
) {
  const [x, , start] = bend;
  const cap = "passage:" + path + ":endwall",
    end = claims.get(cap)?.[0]?.[0][2];
  if (end === undefined || !openSheet(claims.get(cap) ?? [], true)) return false;
  const count = Math.round((start - end) / advance);
  if ((count !== 10 && count !== 11) || Math.abs(start - advance * count - end) > 0.00003)
    return false;
  const sections: { floor: Triangle[]; roof: Triangle[] } = { floor: [], roof: [] };
  // Cull the entire lease once per route. No re-scan of the arch,
  // distant rock or another lane's packets for every step is needed.
  for (const [name, faces] of claims) {
    for (const tri of faces) {
      const [a, b, c] = tri;
      if (name === cap) {
        if (a[2] !== end || b[2] !== end || c[2] !== end) return false;
        continue;
      }
      if (
        Math.max(a[0], b[0], c[0]) < x - radius ||
        Math.min(a[0], b[0], c[0]) > x + radius ||
        Math.min(a[2], b[2], c[2]) > start + 0.00002 ||
        Math.max(a[2], b[2], c[2]) < end
      )
        continue;
      if (name.endsWith(":floor")) sections.floor.push(tri);
      else if (name.endsWith(":vault")) sections.roof.push(tri);
      else if (name === "mantle") {
        if (Math.min(a[1], b[1], c[1]) < 0) return false;
      } else {
        // Twins may overlap in a bounding box near a diagonal rib. Only
        // the clipped footprint matters, including a vertical zero-area wall.
        const edge = clip(clip(tri, 0, x - radius, true), 0, x + radius, false);
        if (clip(clip(edge, 2, end, true), 2, start, false).length) return false;
      }
    }
  }
  let front = Math.fround(start),
    level = bend[1];
  for (let i = 1; i <= count; i++) {
    const back = i === count ? end : Math.fround(start - i * advance);
    const base = column(sections.floor, x, back, 0).floor;
    if (!Number.isFinite(base) || base > -3.6 || back >= front) return false;
    const slope = (base - level) / (back - front);
    if (lift(Math.abs(slope)) > half * sitePedestrian.maxGrade) return false;
    // A linear functional reaches its minimum on a clipped polygon at
    // a corner. Demand one support plane to Float32 precision and check
    // headroom relative to the actual ramp, not the end-point height.
    for (const which of ["floor", "roof"] as const) {
      let area = 0;
      const floor = which === "floor";
      for (const tri of sections[which]) {
        const [a, b, c] = tri;
        if (Math.min(a[2], b[2], c[2]) >= front || Math.max(a[2], b[2], c[2]) <= back) continue;
        const across = clip(clip(tri, 0, x - radius, true), 0, x + radius, false);
        const polygon = clip(clip(across, 2, back, true), 2, front, false);
        const size = projected(polygon) * (floor ? 1 : -1);
        if (!Number.isFinite(size) || size < -1e-10) return false;
        area += size;
        for (const [, y, z] of polygon) {
          const h = y - level - slope * (z - front);
          if (
            floor
              ? Math.abs(h) > 0.00003
              : h < sitePedestrian.height + 2 * sitePedestrian.skinMetres + 0.04 || y > -0.3
          )
            return false;
        }
      }
      if (Math.abs(area - 2 * radius * (front - back)) > 0.00002) return false;
    }
    front = back;
    level = base;
  }
  return true;
}
