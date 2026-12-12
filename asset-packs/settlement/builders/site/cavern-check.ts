import { sitePedestrian } from "../../site/model";
import type { SiteItem } from "../../site/model";
import type { SiteGeometry, SitePoint } from "./stream";

export type Triangle = readonly [SitePoint, SitePoint, SitePoint];
/** @param triangles - Actual attributed faces, with closed cap and exterior mantle.
 * @param x - Transverse offset. @param z - Station. @param start - Probe midway
 * between the intended roof and floor. @returns Highest support below and nearest
 * cover above. The barycentric fit is independent of builder indices or profile. */
export function column(triangles: readonly Triangle[], x: number, z: number, start: number) {
  let floor = -Infinity,
    ceiling = Infinity,
    top = -Infinity;
  for (const [a, b, c] of triangles) {
    const cross = (p: SitePoint, q: SitePoint) => (p[2] - z) * (q[0] - x) - (p[0] - x) * (q[2] - z);
    const wa = cross(b, c),
      wb = cross(c, a),
      wc = cross(a, b),
      area = wa + wb + wc;
    if (Math.abs(area) < 1e-9 || wa / area < -1e-6 || wb / area < -1e-6 || wc / area < -1e-6)
      continue;
    const y = (wa * a[1] + wb * b[1] + wc * c[1]) / area;
    if (y < start && area > 0) floor = Math.max(floor, y);
    if (y >= start) ceiling = Math.min(ceiling, y);
    top = Math.max(top, y);
  }
  return { floor, ceiling, top };
}

/** @param item - Resolved dry parcel and authorisation.
 * @param geometry - Actual indexed representation, with no build hints.
 * @param faceLimit - Independent ceiling for this permitted construction.
 * @param lower - Lower extent of the actually installed offer in metres.
 * @returns Oriented manifold interior with the exact graded seam as its
 * only open boundary. This preflight is necessary but not sufficient for
 * headroom, connectivity, line of sight or physical traversal. */
export function excavation(item: SiteItem, geometry: SiteGeometry, faceLimit: number, lower = -5) {
  const step = geometry.coverage.cellSize;
  const width = ((item.width - 1) * step) / 2,
    depth = ((item.depth - 1) * step) / 2;
  if (
    geometry.owners.length !== 1 ||
    geometry.owners[0]?.id !== item.id ||
    !item.entrance ||
    item.support !== "land" ||
    depth < 5.9999 ||
    width < 2.66
  )
    return;
  const faces: Triangle[] = [];
  const active = new Map<string, number>(),
    slots = new Set<string>();
  let perimeter = 0;
  for (const batch of geometry.batches) {
    const { positions: p, indices: ix } = batch;
    const get = (id: number): SitePoint => [
      Number(p[id * 3]),
      Number(p[id * 3 + 1]),
      Number(p[id * 3 + 2]),
    ];
    for (const part of batch.parts) {
      if (part.owner !== item.id) return;
      slots.add(part.part);
    }
    for (let i = 0; i < ix.length; i += 3) {
      if (faces.length >= faceLimit) return;
      const tri: Triangle = [get(Number(ix[i])), get(Number(ix[i + 1])), get(Number(ix[i + 2]))];
      faces.push(tri);
      for (const [a, b] of [
        [tri[0], tri[1]],
        [tri[1], tri[2]],
        [tri[2], tri[0]],
      ] as const) {
        if (
          !a.every(Number.isFinite) ||
          Math.abs(a[0]) > width + 0.00002 ||
          Math.abs(a[2]) > depth + 0.00002 ||
          a[1] < lower ||
          a[1] > 5
        )
          return;
        const from = a.join("/"),
          to = b.join("/");
        if (from === to || active.has(from + ":" + to)) return;
        const outer =
          a[1] === 0 &&
          b[1] === 0 &&
          ((a[0] === b[0] && Math.abs(Math.abs(a[0]) - width) < 0.00002) ||
            (a[2] === b[2] && Math.abs(Math.abs(a[2]) - depth) < 0.00002));
        if (outer) perimeter += Math.hypot(a[0] - b[0], a[2] - b[2]);
        const key = from + ":" + to,
          opposite = to + ":" + from;
        if (active.has(opposite)) {
          active.set(opposite, 0);
          active.set(key, 0);
        } else active.set(key, outer ? 0 : 1);
      }
    }
  }
  if (
    Math.abs(perimeter - 4 * (width + depth)) > 0.0001 ||
    Array.from(active.values()).some(Boolean)
  )
    return;
  return { faces, slots, width, depth };
}
/** @param item - Solved physical dimensions and owner. @param geometry - Actual
 * local triangles from the same writer used by the renderer and contact installer.
 * @returns True only for the oriented pad rim plus a downhill, covered walk.
 * Signed half-edges reject detached membranes and sheets at slot transitions;
 * sampled supports are a bounded preflight, not a substitute for native traversal. */
export function inspectCavern(item: SiteItem, geometry: SiteGeometry): boolean {
  const read = excavation(item, geometry, 1600);
  if (!read) return false;
  const { faces, slots, depth } = read;
  if (!["approach", "arch", "vault", "floor", "endwall", "mantle"].every((t) => slots.has(t)))
    return false;
  const radius = sitePedestrian.radius + sitePedestrian.skinMetres + sitePedestrian.lateralMarginM;
  // Reserve half a native stride for the sum of rolling support lift
  // r*(sqrt(1+g²)-1) and linear rise. The quadratic upper bound on
  // lift gives a conservative grade cap even on a slope-to-flat joint.
  const stride = sitePedestrian.stepMetres / 2,
    limit = stride * sitePedestrian.maxGrade;
  const grade = (2 * limit) / (stride + Math.sqrt(stride ** 2 + 2 * radius * limit));
  for (const x of [-radius, 0, radius]) {
    let old = 0;
    // The final station stays clear of the blind end and below the uncut bank.
    for (let i = 1; i <= 18; i++) {
      const z = depth * (1 - i / 10);
      const { floor, ceiling, top } = column(faces, x, z, old + 0.8);
      if (
        !Number.isFinite(floor) ||
        Math.abs(floor - old) > (grade * depth) / 10 + 0.00002 ||
        ceiling - floor < sitePedestrian.height + sitePedestrian.skinMetres
      )
        return false;
      if (i >= 12 && (!Number.isFinite(ceiling) || top - ceiling < 0.3)) return false;
      if ((i === 10 && floor > -1.6) || (i === 18 && floor > -2.85)) return false;
      old = floor;
    }
  }
  return true;
}
