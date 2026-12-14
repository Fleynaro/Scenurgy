import type { GeometryBatch, SurfaceRange } from "@scenurgy/asset-sdk";
import type { LocalId, Vec3 } from "@scenurgy/contracts";

/** Exact index offsets in one original owned draw. No vertices or triangles are synthesized. */
export type FaceOffset = number;

/** Outward planes of a welded, positively oriented original boundary. */
export interface BuriedFaceHull {
  /** Float64 XYZN rows with N the plane offset, in the source asset frame. */
  readonly planes: Float64Array;
  /** Tight source bounds for early rejection before plane work. */
  readonly min: Vec3;
  readonly max: Vec3;
}

/** 8 micrometres is larger than the admitted Float32 stock tolerance in this local sub-profile.
 * Points on the surface are uncertain: they never count as buried. */
const burialMarginM = 8e-6;

/** @param mesh - Checked SDK geometry. @param offset - Index-array offset. @returns Exact indexed vertex. */
function vertex(mesh: GeometryBatch, offset: number): [index: number, point: Vec3] {
  const n = mesh.indices[offset];
  if (n === undefined) throw new Error("Checked triangle lost index");
  return [
    n,
    [
      mesh.positions[n * 3] ?? NaN,
      mesh.positions[n * 3 + 1] ?? NaN,
      mesh.positions[n * 3 + 2] ?? NaN,
    ],
  ];
}

/** @param a - First triangle point. @param b - Second. @param c - Third. @returns Unnormalized outward normal. */
function cross(a: Vec3, b: Vec3, c: Vec3): Vec3 {
  const x = b[0] - a[0],
    y = b[1] - a[1],
    z = b[2] - a[2];
  const u = c[0] - a[0],
    v = c[1] - a[1],
    w = c[2] - a[2];
  return [y * w - z * v, z * u - x * w, x * v - y * u];
}

/**
 * Check a bounded closed positive oriented triangle boundary. UV/normal seams are
 * welded by exact source coordinates, not a tolerance that could hide real holes.
 * The intersection of its inward face half-spaces can be smaller than the real
 * volume (for a concave part); it cannot extend outside the closed oriented stock.
 * Along a ray through any one of its faces a point strictly behind all faces can
 * only exit, not enter the closed boundary. Non-manifold/open/inverted/very thin
 * data has no certificate here. A collider AABB is deliberately not a substitute.
 * @param mesh - Independently built and validated one-part stock geometry.
 * @param spend - Caller-owned bounded work charge before construction.
 * @returns A conservative volume certificate, or no certificate.
 */
export function closedFaceHull(
  mesh: GeometryBatch,
  spend: (work: number) => void,
): BuriedFaceHull | undefined {
  spend(mesh.indices.length * 3);
  const planes = new Float64Array((mesh.indices.length / 3) * 4);
  const vertices = new Map<string, number>();
  const edges = new Map<string, number>();
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  /** @param p - Emitted coordinate (attribute seams may repeat it). @returns Welded ordinal. */
  function welded(p: Vec3): number {
    const key = p.join("/");
    const prior = vertices.get(key);
    if (prior !== undefined) return prior;
    const id = vertices.size;
    vertices.set(key, id);
    for (const i of [0, 1, 2] as const) {
      min[i] = Math.min(min[i], p[i]);
      max[i] = Math.max(max[i], p[i]);
    }
    return id;
  }
  /** @param a - Oriented welded start. @param b - End. @returns False on repeated/degenerate edge. */
  function edge(a: number, b: number): boolean {
    if (a === b) return false;
    const key = String(Math.min(a, b)) + "/" + String(Math.max(a, b));
    const direction = a < b ? 1 : -1;
    const prior = edges.get(key);
    if (prior === undefined) edges.set(key, direction);
    else if (prior === -direction) edges.set(key, 0);
    else return false;
    return true;
  }
  if (mesh.indices.length === 0) return undefined;
  const [, base] = vertex(mesh, 0);
  let volume6 = 0;
  for (let i = 0, plane = 0; i < mesh.indices.length; i += 3, plane += 4) {
    const [, a] = vertex(mesh, i),
      [, b] = vertex(mesh, i + 1),
      [, c] = vertex(mesh, i + 2);
    const x = welded(a),
      y = welded(b),
      z = welded(c);
    if (!edge(x, y) || !edge(y, z) || !edge(z, x)) return undefined;
    const n = cross(a, b, c);
    const length = Math.hypot(...n);
    if (!(length > 1e-12)) return undefined;
    volume6 += (a[0] - base[0]) * n[0] + (a[1] - base[1]) * n[1] + (a[2] - base[2]) * n[2];
    const nx = n[0] / length,
      ny = n[1] / length,
      nz = n[2] / length;
    planes[plane] = nx;
    planes[plane + 1] = ny;
    planes[plane + 2] = nz;
    planes[plane + 3] = nx * a[0] + ny * a[1] + nz * a[2];
  }
  if (!(volume6 > 1e-11) || [...edges.values()].some((w) => w !== 0)) return undefined;
  return { planes, min, max };
}

/** @param source - Actual intact owner stock. @param hull - Independently checked counterpart.
 * @param spend - Scratch/visit ledger. @returns Only existing planar triangles strictly buried
 * behind the counterpart's entire oriented boundary in the intact recipe. */
export function buriedFaces(
  source: GeometryBatch,
  hull: BuriedFaceHull,
  spend: (work: number) => void,
): readonly FaceOffset[] {
  const caps: FaceOffset[] = [];
  spend(source.indices.length);
  for (let at = 0; at < source.indices.length; at += 3) {
    const [ai, a] = vertex(source, at),
      [bi, b] = vertex(source, at + 1),
      [ci, c] = vertex(source, at + 2);
    const points = [a, b, c];
    if (
      !points.every((p) =>
        ([0, 1, 2] as const).every(
          (j) => p[j] > hull.min[j] + burialMarginM && p[j] < hull.max[j] - burialMarginM,
        ),
      )
    )
      continue;
    const n = cross(a, b, c);
    const length = Math.hypot(...n);
    if (
      !(length > 1e-12) ||
      ![ai, bi, ci].every(
        (i) =>
          ((source.normals[i * 3] ?? NaN) * n[0] +
            (source.normals[i * 3 + 1] ?? NaN) * n[1] +
            (source.normals[i * 3 + 2] ?? NaN) * n[2]) /
            length >
          1 - 1e-6,
      )
    )
      continue;
    // Pay the worst three-point pass up front, independent of early exit.
    spend((hull.planes.length / 4) * 3);
    let inside = true;
    for (let k = 0; k < hull.planes.length && inside; k += 4) {
      const nx = hull.planes[k] ?? NaN,
        ny = hull.planes[k + 1] ?? NaN,
        nz = hull.planes[k + 2] ?? NaN,
        d = hull.planes[k + 3] ?? NaN;
      inside = points.every((p) => nx * p[0] + ny * p[1] + nz * p[2] < d - burialMarginM);
    }
    if (inside) caps.push(at);
  }
  return caps;
}

/** @param source - Authoritative unchanged buffers. @param caps - Checked offsets and exact cap slots.
 * @returns Alias of the same source buffers with only selected triangle attributions rerouted. */
export function relabelBuriedFaces(
  source: GeometryBatch,
  caps: ReadonlyMap<FaceOffset, LocalId>,
): GeometryBatch {
  if (caps.size === 0) return source;
  const surfaces: SurfaceRange[] = [];
  for (const range of source.surfaces) {
    const end = range.firstIndex + range.indexCount;
    let first = range.firstIndex;
    let active = caps.get(first) ?? range.slot;
    for (let at = first + 3; at < end; at += 3) {
      const slot = caps.get(at) ?? range.slot;
      if (slot === active) continue;
      surfaces.push({ firstIndex: first, indexCount: at - first, slot: active });
      first = at;
      active = slot;
    }
    surfaces.push({ firstIndex: first, indexCount: end - first, slot: active });
  }
  return { ...source, surfaces };
}
