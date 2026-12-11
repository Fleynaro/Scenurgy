import type { Vec3 } from "@scenurgy/contracts";
import { hallStairProfile as p, stairBoundary, stairCounts } from "./profile";
import type { HallStairRequest, HallStairTread, StairPatch } from "./profile";

export const record = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

interface AllowedFace {
  readonly patch: StairPatch;
  readonly owner: number;
  readonly corners: readonly string[];
  readonly tread?: number;
}
interface DecodedPoint {
  readonly key: string;
  readonly ticks: Vec3;
}
interface ActualFace {
  count: number;
  readonly edges: Int8Array;
}
interface Layer {
  readonly positions: Float32Array;
  readonly indices: Uint16Array;
  readonly normals?: Float32Array;
}

/** A small pinned dictionary, independent of the emitter's fan/indices. A verified worker may
 * use either diagonal or reorder triangles inside a part. Edge balance below, not byte identity,
 * proves that the whole visible/load-bearing surface is present exactly once. */
const byCorner = new Map<string, number[]>();
const faces: AllowedFace[] = [];
const owners: number[] = [];
for (const [owner, part] of stairBoundary.entries())
  for (const patch of part.patches) {
    const corners = patch.ring.map((c) => c.join(","));
    const faceIndex = faces.length;
    faces.push({
      patch,
      corners,
      owner,
      ...(part.tread === undefined ? {} : { tread: part.tread }),
    });
    for (const key of corners) {
      const attached = byCorner.get(key) ?? [];
      attached.push(faceIndex);
      byCorner.set(key, attached);
    }
    for (let n = 0; n < corners.length - 2; n++) owners.push(owner);
  }

const ownedFloats = (v: unknown, size: number): v is Float32Array =>
  v instanceof Float32Array &&
  v.buffer instanceof ArrayBuffer &&
  v.length === size &&
  v.byteOffset === 0 &&
  v.byteLength === v.buffer.byteLength;
const ownedIndices = (v: unknown): v is Uint16Array =>
  v instanceof Uint16Array &&
  v.buffer instanceof ArrayBuffer &&
  v.length === stairCounts.indices &&
  v.byteOffset === 0 &&
  v.byteLength === v.buffer.byteLength;

/** @param shell - Detached candidate. @param visible - Which independent mesh is being read.
 * @returns Bounded numeric buffers after exact storage, part and material-coverage checks. */
function readBuffers(
  shell: Readonly<Record<string, unknown>>,
  visible: boolean,
): Layer | undefined {
  const g = visible ? shell.geometry : shell.collision;
  const size = 3 * (visible ? stairCounts.visibleVertices : stairCounts.contactVertices);
  if (!record(g) || !ownedFloats(g.positions, size) || !ownedIndices(g.indices)) return;
  const { positions, indices } = g;
  if (!visible) {
    if (!Array.isArray(g.solids) || g.solids.length !== 1) return;
    const solid: unknown = g.solids[0];
    if (
      !record(solid) ||
      solid.id !== "hall-stair" ||
      solid.firstIndex !== 0 ||
      solid.indexCount !== indices.length
    )
      return;
    return { positions, indices };
  }
  if (
    g.id !== "hall-stair" ||
    !ownedFloats(g.normals, size) ||
    !record(g.mapping) ||
    g.mapping.kind !== "triplanar" ||
    g.mapping.metresPerUnit !== 1 ||
    !Array.isArray(g.surfaces) ||
    !Array.isArray(shell.parts) ||
    g.surfaces.length !== stairBoundary.length ||
    shell.parts.length !== stairBoundary.length
  )
    return;
  let first = 0;
  for (const [i, expected] of stairBoundary.entries()) {
    const count = expected.patches.reduce((n, f) => n + 3 * (f.ring.length - 2), 0);
    const part: unknown = shell.parts[i],
      material: unknown = g.surfaces[i];
    if (
      !record(part) ||
      !record(material) ||
      part.id !== expected.id ||
      part.slot !== expected.slot ||
      material.slot !== expected.slot ||
      part.firstIndex !== first ||
      part.indexCount !== count ||
      material.firstIndex !== first ||
      material.indexCount !== count
    )
      return;
    first += count;
  }
  return { positions, indices, normals: g.normals };
}

/** @param xyz - Actual frame-space metre vertices. @param ix - Vertex ordinal.
 * @param anchor - Trustworthy hall address. @returns One exact local grid corner; never rounds or
 * uses an epsilon that would silently accept a shifted nosing, floating landing or off-grid edge. */
function readPoint(
  xyz: Float32Array,
  ix: number,
  anchor: HallStairRequest,
): DecodedPoint | undefined {
  const x = xyz[3 * ix],
    y = xyz[3 * ix + 1],
    z = xyz[3 * ix + 2];
  if (x === undefined || y === undefined || z === undefined) return;
  const ticks: Vec3 = [
    (1000 * x - anchor.westMm) / p.coordinateQuantumMm,
    (1000 * y - anchor.floorMm) / p.coordinateQuantumMm,
    (1000 * z - anchor.centerZmm) / p.coordinateQuantumMm,
  ];
  const key = ticks.join(",");
  return byCorner.has(key) ? { key, ticks } : undefined;
}

/** @param a - Triangle vertex in ticks. @param b - Next vertex. @param c - Last vertex.
 * @param n - Allowed outward face normal. @returns Oriented double area, exact on this small grid. */
function area(a: Vec3, b: Vec3, c: Vec3, n: Vec3): number {
  const x = b[0] - a[0],
    y = b[1] - a[1],
    z = b[2] - a[2],
    u = c[0] - a[0],
    v = c[1] - a[1],
    w = c[2] - a[2];
  return (y * w - z * v) * n[0] + (z * u - x * w) * n[1] + (x * v - y * u) * n[2];
}
/** @param i - Start index in a face ring. @param j - End index. @param width - Ring size.
 * @param delta - Add a submitted edge (+1), or remove a required boundary edge (-1).
 * @param target - Signed edge incidence. Interior diagonals must cancel, boundary must match once. */
function edge(i: number, j: number, width: number, delta: number, target: Int8Array): void {
  const k = Math.min(i, j) * width + Math.max(i, j);
  target[k] = (target[k] ?? 0) + (i < j ? delta : -delta);
}

/** Collect true load-bearing extents from submitted world vertices, not the normative dimensions.
 * @param previous - Accumulated area-bearing tread triangle bounds. @param point - Read-back corner.
 * @param a - Hall's origin in millimetres. @returns Updated actual planar tread extent. */
function measure(
  previous: HallStairTread | undefined,
  point: Vec3,
  a: HallStairRequest,
): HallStairTread {
  const x = a.westMm + point[0] * p.coordinateQuantumMm,
    y = a.floorMm + point[1] * p.coordinateQuantumMm,
    z = a.centerZmm + point[2] * p.coordinateQuantumMm;
  return {
    fromXmm: Math.min(previous?.fromXmm ?? x, x),
    toXmm: Math.max(previous?.toXmm ?? x, x),
    yMm: y,
    minZmm: Math.min(previous?.minZmm ?? z, z),
    maxZmm: Math.max(previous?.maxZmm ?? z, z),
  };
}

/** Verify the exact oriented boundary of every face in a detached triangle soup. A pair of
 * overlapping triangles and an equal-area hole cannot pass: all triangle windings are positive
 * and only the specified outer polygon can remain after cancelling interior edges.
 * @param shell - Candidate untrusted by the transaction. @param visible - Render versus collision.
 * @param anchor - The selected hall address. @returns Actual complete tread rectangles, or no evidence. */
export function readStairLayer(
  shell: Readonly<Record<string, unknown>>,
  visible: boolean,
  anchor: HallStairRequest,
): readonly HallStairTread[] | undefined {
  const soup = readBuffers(shell, visible);
  if (!soup) return;
  const count = soup.positions.length / 3,
    points: DecodedPoint[] = [];
  const used = new Uint8Array(count),
    keys = new Set<string>();
  for (let i = 0; i < count; i++) {
    const point = readPoint(soup.positions, i, anchor);
    if (!point || (!visible && keys.has(point.key))) return;
    keys.add(point.key);
    points.push(point);
  }
  const audits: ActualFace[] = faces.map((f) => ({
    count: 0,
    edges: new Int8Array(f.corners.length ** 2),
  }));
  const actual: (HallStairTread | undefined)[] = Array.from({ length: p.rises });
  const welded = new Map<number, { count: number; balance: number }>();
  for (let k = 0; k < soup.indices.length; k += 3) {
    const i = soup.indices[k],
      j = soup.indices[k + 1],
      l = soup.indices[k + 2];
    if (i === undefined || j === undefined || l === undefined) return;
    const a = points[i],
      b = points[j],
      c = points[l];
    if (!a || !b || !c) return;
    const fi = byCorner.get(a.key)?.find((f) => {
      const face = faces[f];
      return (
        face &&
        (!visible || face.owner === owners[k / 3]) &&
        face.corners.includes(b.key) &&
        face.corners.includes(c.key) &&
        area(a.ticks, b.ticks, c.ticks, face.patch.normal) > 0
      );
    });
    if (fi === undefined) return;
    const face = faces[fi],
      audit = audits[fi];
    if (!face || !audit || ++audit.count > face.corners.length - 2) return;
    const left = face.corners.indexOf(a.key),
      middle = face.corners.indexOf(b.key),
      right = face.corners.indexOf(c.key);
    for (const [s, t] of [
      [left, middle],
      [middle, right],
      [right, left],
    ] as const)
      edge(s, t, face.corners.length, 1, audit.edges);
    for (const [ix, point] of [
      [i, a],
      [j, b],
      [l, c],
    ] as const) {
      used[ix] = 1;
      // Independent normals check guards against a correct polygon facing the wrong way in shading.
      if (soup.normals && face.patch.normal.some((n, d) => soup.normals?.[3 * ix + d] !== n))
        return;
      if (face.tread !== undefined)
        actual[face.tread] = measure(actual[face.tread], point.ticks, anchor);
    }
    if (!visible)
      for (const [s, t] of [
        [i, j],
        [j, l],
        [l, i],
      ] as const) {
        // These are *indexed* edge incidences, not coincident coordinates. A split at a seam cannot
        // stand in for a native closed mesh even if independently raycast surfaces happen to meet.
        const id = Math.min(s, t) * count + Math.max(s, t),
          prior = welded.get(id) ?? { count: 0, balance: 0 };
        prior.count++;
        prior.balance += s < t ? 1 : -1;
        welded.set(id, prior);
        if (prior.count > 2) return;
      }
  }
  if (used.includes(0) || [...welded.values()].some((e) => e.count !== 2 || e.balance !== 0))
    return;
  for (const [i, face] of faces.entries()) {
    const audit = audits[i],
      n = face.corners.length;
    if (!audit || audit.count !== n - 2) return;
    for (let j = 0; j < n; j++) edge(j, (j + 1) % n, n, -1, audit.edges);
    if (audit.edges.some((e) => e !== 0)) return;
  }
  const rectangles = actual.filter((t): t is HallStairTread => t !== undefined);
  return rectangles.length === p.rises ? rectangles : undefined;
}
