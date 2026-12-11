import type { GeometryBatch } from "@scenurgy/asset-sdk";

/** Frame-local XZ rectangle in metres for an actual emitted horizontal road section. */
export interface RoadSweep {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
}

/** XYZ in the same physical frame; y is carried through clipping, not looked up in a DEM. */
interface Point {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}
type XzAxis = "x" | "z";
type Mesh = Pick<GeometryBatch, "positions" | "indices">;

/** @param a - Point on a face edge. @param b - Opposite end on the other side of the boundary.
 * @param axis - X or Z clipping plane. @param limit - Inclusive boundary coordinate in metres.
 * @returns Intersection including the interpolated Y on the actual affine triangle. */
function intersection(a: Point, b: Point, axis: XzAxis, limit: number): Point {
  const t = (limit - a[axis]) / (b[axis] - a[axis]);
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    z: a.z + (b.z - a.z) * t,
    [axis]: limit,
  };
}

/** @param polygon - Convex face polygon after any earlier cut. @param axis - Clipped coordinate.
 * @param limit - Boundary in metres. @param lower - Keep coordinates on/above this plane if true.
 * @returns Closed intersection. A shared edge or point remains present for the wet-contact oracle. */
function clip(polygon: readonly Point[], axis: XzAxis, limit: number, lower: boolean): Point[] {
  const result: Point[] = [];
  let a = polygon.at(-1);
  if (!a) return result;
  for (const b of polygon) {
    const aIn = lower ? a[axis] >= limit : a[axis] <= limit;
    const bIn = lower ? b[axis] >= limit : b[axis] <= limit;
    if (aIn !== bIn) result.push(intersection(a, b, axis, limit));
    if (bIn) result.push(b);
    a = b;
  }
  return result;
}

/** @param mesh - Emitted indexed XYZ in frame-local metres, not claimed recipe bounds.
 * @param rect - Closed rectangle probed on the same XZ plane. @returns Actual intersecting faces,
 * covered projected area in m², and Y range in m. An affine height on a convex clipped face attains
 * its extrema at clipping vertices; this probes the full supported region, not just its centreline. */
export function measureSweep(mesh: Mesh, rect: RoadSweep) {
  let areaM2 = 0,
    lowM = Infinity,
    highM = -Infinity,
    contacts = 0;
  for (let i = 0; i < mesh.indices.length; i += 3) {
    const tri: Point[] = [];
    for (let j = i; j < i + 3; j++) {
      const k = mesh.indices[j];
      if (k === undefined) throw new Error("Incomplete triangle in reference mesh");
      const x = mesh.positions[3 * k],
        y = mesh.positions[3 * k + 1],
        z = mesh.positions[3 * k + 2];
      if (x === undefined || y === undefined || z === undefined)
        throw new Error("Missing indexed vertex");
      tri.push({ x, y, z });
    }
    let polygon = clip(tri, "x", rect.minX, true);
    polygon = clip(polygon, "x", rect.maxX, false);
    polygon = clip(polygon, "z", rect.minZ, true);
    polygon = clip(polygon, "z", rect.maxZ, false);
    if (!polygon.length) continue;
    contacts++;
    let a = polygon.at(-1),
      twiceArea = 0;
    if (!a) throw new Error("Missing final clipping vertex");
    for (const b of polygon) {
      twiceArea += a.x * b.z - a.z * b.x;
      lowM = Math.min(lowM, b.y);
      highM = Math.max(highM, b.y);
      a = b;
    }
    areaM2 += Math.abs(twiceArea) / 2;
  }
  return { areaM2, lowM, highM, contacts };
}

/** @param a - First accepted road station in integer mm. @param b - Consecutive final or interior station.
 * @param halfWidthMm - Accepted strip half-width. @param last - A final butt cap must not enter the plot.
 * @returns Exact swept rectangle in metres reconstructed from four transformed corners. This uses
 * the directed tangent and its perpendicular, not the transport provider's axis min/max formula. */
export function sweptSection(
  a: { readonly xMm: number; readonly zMm: number },
  b: { readonly xMm: number; readonly zMm: number },
  halfWidthMm: number,
  last: boolean,
): RoadSweep {
  const dx = b.xMm - a.xMm,
    dz = b.zMm - a.zMm,
    len = Math.hypot(dx, dz);
  if (!len || (dx !== 0 && dz !== 0)) throw new Error("Expected a nonempty cardinal road section");
  const tx = dx / len,
    tz = dz / len,
    nx = -tz,
    nz = tx;
  const points = [-halfWidthMm, len + (last ? 0 : halfWidthMm)].flatMap((s) =>
    [-halfWidthMm, halfWidthMm].map((t) => ({
      x: (a.xMm + s * tx + t * nx) / 1000,
      z: (a.zMm + s * tz + t * nz) / 1000,
    })),
  );
  return {
    minX: Math.min(...points.map((p) => p.x)),
    maxX: Math.max(...points.map((p) => p.x)),
    minZ: Math.min(...points.map((p) => p.z)),
    maxZ: Math.max(...points.map((p) => p.z)),
  };
}
