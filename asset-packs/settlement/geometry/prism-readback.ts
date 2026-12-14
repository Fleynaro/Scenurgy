import type { Vec3 } from "@scenurgy/contracts";
import type { ArchitecturalPrism, PrismPartRange, PrismPose } from "./prism-mesh";

/** A read-back convex volume in anchor-relative millimetres. Compact contact and split-normal
 * rendering are decoded independently, so a correct visual opening cannot stand in for collision. */
export interface SolidReadback {
  readonly x0: number;
  readonly x1: number;
  readonly ring: readonly (readonly [z: number, y: number])[];
}
export interface Soup {
  readonly positions: Float32Array;
  readonly indices: Uint16Array;
  readonly normals?: Float32Array;
}
interface Face {
  readonly boundary: readonly number[];
  readonly balance: Int8Array;
  count: number;
}
/** @param i - Corner code. @param j - Consecutive corner. @param width - Dimension of the edge table.
 * @param balance - Per-face oriented edge totals. Interior diagonals cancel; only the cap ring may remain. */
function edge(i: number, j: number, width: number, balance: Int8Array): void {
  const k = Math.min(i, j) * width + Math.max(i, j);
  balance[k] = (balance[k] ?? 0) + (i < j ? 1 : -1);
}
/** @param a - Triangle origin. @param b - Second vertex. @param c - Third vertex.
 * @returns Exact cross product in local square millimetres (never uses large frame-space products). */
function cross(a: Vec3, b: Vec3, c: Vec3): Vec3 {
  const x = b[0] - a[0],
    y = b[1] - a[1],
    z = b[2] - a[2],
    u = c[0] - a[0],
    v = c[1] - a[1],
    w = c[2] - a[2];
  return [y * w - z * v, z * u - x * w, x * v - y * u];
}
/** Validate indexed output against the pinned convex *boundary*, not a replay of the emitter's
 * triangle order. On a convex face, positive oriented triangles with one copy of its outer boundary
 * and no other boundary have winding number one inside and zero outside. Counting only total area
 * would incorrectly accept two overlapping triangles which hide a hole of equal area.
 * @param request - Common frame origin. @param part - One trusted extrusion from the installed edition.
 * @param soup - One actual frame-metre mesh, optionally carrying render normals.
 * @param range - The contiguous index interval attributed to this physical part.
 * @param used - Mark every referenced global vertex so surplus ungrounded vertices cannot slip through.
 * @returns Recovered solid from the emitted points, or undefined for any topology, winding or binding gap. */
export function readSolid(
  request: PrismPose,
  part: ArchitecturalPrism,
  soup: Soup,
  range: Pick<PrismPartRange, "firstIndex" | "indexCount">,
  used: Uint8Array,
): SolidReadback | undefined {
  const n = part.section.length,
    width = 2 * n,
    keys = new Map<string, number>(),
    welded = new Map<number, number>(),
    observed: (Vec3 | undefined)[] = Array.from({ length: width });
  for (const [i, p] of part.section.entries()) {
    keys.set([part.x0, p[1], p[0]].join(","), i);
    keys.set([part.x1, p[1], p[0]].join(","), i + n);
  }
  const lo = Array.from({ length: n }, (_, i) => i),
    hi = Array.from({ length: n }, (_, i) => width - 1 - i);
  const rings = [
    lo,
    hi,
    ...lo.map((i) => {
      const j = (i + 1) % n;
      return [i, i + n, j + n, j];
    }),
  ];
  const faces: Face[] = rings.map((boundary) => ({
    boundary,
    count: 0,
    balance: new Int8Array(width * width),
  }));
  for (let k = range.firstIndex; k < range.firstIndex + range.indexCount; k += 3) {
    const codes: number[] = [],
      corners: Vec3[] = [],
      vertices: number[] = [];
    for (let j = 0; j < 3; j++) {
      const ix = soup.indices[k + j];
      if (ix === undefined || ix >= used.length) return;
      const x = soup.positions[3 * ix],
        y = soup.positions[3 * ix + 1],
        z = soup.positions[3 * ix + 2];
      if (x === undefined || y === undefined || z === undefined) return;
      const p = [
        1000 * x - request.westMm,
        1000 * y - request.floorMm,
        1000 * z - request.centerZmm,
      ] as const;
      // A wrong site, NaN, displaced roof corner or interpolation instead of an exact authoring
      // coordinate cannot become a valid endpoint of a verified solid, even if its AABB is intact.
      const code = keys.get(p.join(","));
      if (code === undefined) return;
      if (!soup.normals) {
        // Coincident position is insufficient for a closed collision piece: an individually
        // uploaded body must own one vertex index for this corner and never borrow another body's.
        const owner = welded.get(code);
        if ((owner === undefined && used[ix]) || (owner !== undefined && owner !== ix)) return;
        welded.set(code, ix);
      }
      used[ix] = 1;
      observed[code] = p;
      codes.push(code);
      corners.push(p);
      vertices.push(ix);
    }
    const [a, b, c] = corners,
      [ia, ib, ic] = codes;
    if (!a || !b || !c || ia === undefined || ib === undefined || ic === undefined) return;
    const normal = cross(a, b, c),
      len = Math.hypot(...normal);
    if (!len) return;
    const face = faces.find((f) => codes.every((code) => f.boundary.includes(code)));
    if (!face || ++face.count > face.boundary.length - 2) return;
    // The cyclic boundary of a strictly convex polygon admits exactly one orientation. Even
    // re-triangulated faces are legal, but a reversed triangle or a solid crossed by a cap is not.
    const bi = face.boundary.indexOf(ia),
      m = face.boundary.length,
      bj = (face.boundary.indexOf(ib) - bi + m) % m,
      bk = (face.boundary.indexOf(ic) - bi + m) % m;
    if (!bj || bj >= bk) return;
    edge(ia, ib, width, face.balance);
    edge(ib, ic, width, face.balance);
    edge(ic, ia, width, face.balance);
    if (soup.normals)
      for (const ix of vertices)
        for (const dim of [0, 1, 2] as const) {
          const v = soup.normals[3 * ix + dim];
          // Only display normals allow Float32 rounding; geometric classification above is exact.
          if (v === undefined || !Number.isFinite(v) || Math.abs(v - normal[dim] / len) > 1e-5)
            return;
        }
  }
  for (const f of faces) {
    if (f.count !== f.boundary.length - 2) return;
    for (const [i, start] of f.boundary.entries()) {
      const end = f.boundary[(i + 1) % f.boundary.length];
      if (end === undefined) return;
      edge(end, start, width, f.balance);
    }
    if (f.balance.some((v) => v !== 0)) return;
  }
  const first = observed[0],
    last = observed[n];
  if (!first || !last) return;
  const ring: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const p = observed[i];
    if (!p) return;
    ring.push([p[2], p[1]]);
  }
  return { x0: first[0], x1: last[0], ring };
}
