import { LIMITS, pageBounds } from "@scenurgy/generation-pack/authoring";
import type { Bounds, Page, Instance } from "@scenurgy/generation-pack";

/** One page address (not a 32-bit hash; signed coordinates must stay distinct). */
export const pageKey = ({ x, z }: Page) => [x, z].join(":");

/** Centre first, nearest pages next. Sorting never changes publication order. */
export function visiblePages(center: Page, radius: 0 | 1) {
  const pages: Page[] = [];
  for (let i = -radius; i <= radius; i++)
    for (let j = -radius; j <= radius; j++) {
      const x = center.x + i,
        z = center.z + j;
      if (
        !Number.isSafeInteger(x) ||
        !Number.isSafeInteger(z) ||
        Math.max(Math.abs(x), Math.abs(z)) > LIMITS.pageIndex
      )
        throw RangeError(
          "Outside the signed page range. Move the preview or select a single page.",
        );
      pages.push({ x, z });
    }
  const distance = (p: Page) => (p.x - center.x) ** 2 + (p.z - center.z) ** 2;
  return pages.sort((a, b) => distance(a) - distance(b) || a.x - b.x || a.z - b.z);
}

export function windowBounds(center: Page, radius: 0 | 1): Bounds {
  const { x, z } = center;
  return {
    min: pageBounds({ x: x - radius, z: z - radius }).min,
    max: pageBounds({ x: x + radius, z: z + radius }).max,
  };
}

/** Test the interiors of a projected triangle and the window. Merely touching
 * the far edge must not bring in a whole neighbouring terrain sheet. The
 * two Cartesian axes and three edge normals are a complete separating set.
 * Vertical walls can be line segments in XZ and must not disappear. */
function hits(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  cx: number,
  cz: number,
  w: number,
  d: number,
) {
  if (
    Math.max(ax, bx, cx) <= 0 ||
    Math.min(ax, bx, cx) >= w ||
    Math.max(az, bz, cz) <= 0 ||
    Math.min(az, bz, cz) >= d
  )
    return false;
  function separates(x: number, z: number) {
    if (x === 0 && z === 0) return false;
    const a = ax * x + az * z,
      b = bx * x + bz * z,
      c = cx * x + cz * z;
    return (
      Math.min(a, b, c) >= Math.max(0, w * x) + Math.max(0, d * z) ||
      Math.max(a, b, c) <= Math.min(0, w * x) + Math.min(0, d * z)
    );
  }
  return (
    !separates(bz - az, ax - bx) && !separates(cz - bz, bx - cx) && !separates(az - cz, cx - ax)
  );
}

/** Filter ONLY external owners; any intersecting part admits its entire
 * occurrence (including its roof, attachments and outlying semantic parts).
 * No world-space Float32Array is allocated, even 1000 km from origin. */
export function intersects(item: Instance, b: Bounds) {
  const s = Math.sin(item.yaw),
    c = Math.cos(item.yaw);
  const x0 = item.at.x - b.min.x,
    z0 = item.at.z - b.min.z;
  const w = b.max.x - b.min.x,
    d = b.max.z - b.min.z;
  for (const { positions: p, indices: i } of item.meshes) {
    const x = (k: number) => x0 + (p[k] ?? 0) * c + (p[k + 2] ?? 0) * s;
    const z = (k: number) => z0 - (p[k] ?? 0) * s + (p[k + 2] ?? 0) * c;
    for (let j = 0; j < i.length; j += 3) {
      const a = 3 * (i[j] ?? 0),
        v = 3 * (i[j + 1] ?? 0),
        u = 3 * (i[j + 2] ?? 0);
      if (hits(x(a), z(a), x(v), z(v), x(u), z(u), w, d)) return true;
    }
  }
  return false;
}
