import type { DurableId } from "@scenurgy/contracts";
import type { Point, RouteMesh } from "./mesh";
import {
  enoughRadius,
  enoughWidth,
  exact,
  intrudesAbove,
  normal,
  sideOf,
  withinGrade,
  type ExactPoint,
  type Triple,
} from "./curve-metric";

/** Required actual cross-section for one chord station, left then right in path order. */
export type CurveCut = readonly [left: Point, right: Point];
export interface CurvedStripSource {
  /** Trusted right-handed stock frame, with independent named direct contributors. */
  readonly frame: DurableId;
  readonly id: DurableId;
  readonly geometry: readonly RouteMesh[];
  readonly collision: readonly RouteMesh[];
}
export interface CurvedStripDemand {
  readonly frame: DurableId;
  /** Float32 cuts emitted by the path specialist before looking at actual contact triangles. */
  readonly cuts: readonly CurveCut[];
  /** Packed pivot and inside rail index, derived from the route shape independently of its mesh. */
  readonly pivot: Point;
  readonly inside: 0 | 1;
  readonly minWidthMm: number;
  readonly minInsideRadiusMm: number;
  readonly gradePermille: number;
  readonly headroomMm: number;
}
export type CurveStripProof =
  | { readonly kind: "Measured"; readonly bays: number; readonly maximumGradePermille: number }
  | {
      readonly kind: "Unresolved";
      readonly reason:
        | "Scope"
        | "Profile"
        | "Width"
        | "Radius"
        | "InvalidMesh"
        | "Floor"
        | "Port"
        | "Grade"
        | "Clearance"
        | "BudgetExceeded";
      readonly stream?: Stream;
    };

type Stream = "geometry" | "collision";
type Bounds = readonly [min: Point, max: Point];
interface Surface {
  readonly points: Triple<ExactPoint>;
  readonly key: string;
  readonly bounds: Bounds;
}
const streams = ["geometry", "collision"] as const;
const maxBays = 60;
const maxFaces = 3072;
const maxVertices = 9216;
const maxNarrowPhases = 16384;
const maxSources = 8;
const notMeasured = (
  reason: Extract<CurveStripProof, { kind: "Unresolved" }>["reason"],
  stream?: Stream,
): CurveStripProof => ({ kind: "Unresolved", reason, ...(stream && { stream }) });

/** @param p - Candidate frame coordinate. @returns True for one three-dimensional Float32 point. */
const packed = (p: Point) =>
  p.length === 3 &&
  p.every((n) => Number.isFinite(n) && Math.abs(n) <= 128 && n === Math.fround(n));
/** @param p - Three exact corners. @returns A winding-independent indexed-cell key. */
const faceKey = (p: Triple<Point>) =>
  p
    .map((v) => v.join(","))
    .sort()
    .join(";");
/** @param p - Exact Float32 corners. @returns Conservative bounds in the same frame. */
const bounds = ([a, b, c]: Triple<Point>): Bounds => [
  [Math.min(a[0], b[0], c[0]), Math.min(a[1], b[1], c[1]), Math.min(a[2], b[2], c[2])],
  [Math.max(a[0], b[0], c[0]), Math.max(a[1], b[1], c[1]), Math.max(a[2], b[2], c[2])],
];

/** @param batches - One ordered set of actual draw or native mesh buffers.
 * @param remaining - Shared face-read budget for this stream and all owners.
 * @returns Exact indexed faces, or a typed failure before broadphase. */
function read(batches: readonly RouteMesh[], remaining: number) {
  if (!batches.length || batches.length > 32) return "InvalidMesh" as const;
  const out: Surface[] = [];
  for (const { positions, indices } of batches) {
    if (
      !(positions instanceof Float32Array) ||
      !(positions.buffer instanceof ArrayBuffer) ||
      !(indices instanceof Uint16Array || indices instanceof Uint32Array) ||
      !(indices.buffer instanceof ArrayBuffer) ||
      !positions.length ||
      !indices.length ||
      positions.length % 3 ||
      indices.length % 3
    )
      return "InvalidMesh" as const;
    if (
      positions.length / 3 > maxVertices ||
      positions.length > 3 * indices.length ||
      out.length + indices.length / 3 > remaining
    )
      return "BudgetExceeded" as const;
    const corners: Point[] = [],
      ticks: ExactPoint[] = [];
    for (let i = 0; i < positions.length; i += 3) {
      const p: Point = [Number(positions[i]), Number(positions[i + 1]), Number(positions[i + 2])];
      if (!packed(p)) return "InvalidMesh" as const;
      corners.push(p);
      ticks.push(exact(p));
    }
    for (let i = 0; i < indices.length; i += 3) {
      const [ai, bi, ci] = [Number(indices[i]), Number(indices[i + 1]), Number(indices[i + 2])];
      const a = corners[ai],
        b = corners[bi],
        c = corners[ci];
      const u = ticks[ai],
        v = ticks[bi],
        w = ticks[ci];
      if (!a || !b || !c || !u || !v || !w) return "InvalidMesh" as const;
      const points = [u, v, w] as const;
      if (normal(points).every((n) => n === 0n)) return "InvalidMesh" as const;
      const original = [a, b, c] as const;
      out.push({ points, key: faceKey(original), bounds: bounds(original) });
    }
  }
  return out;
}

/** @param from - Curve mouth. @param into - Its neighboring in-curve cut.
 * @param peer - Independent old terminal facets. @returns An actual upward edge spanning
 * both mouth points and a body on the opposite side of the exact cut. */
function joined(from: CurveCut, into: CurveCut, peer: readonly Surface[]) {
  const a = exact(from[0]),
    b = exact(from[1]),
    inside = sideOf(a, b, exact(into[0]));
  if (!inside) return false;
  const key = (p: ExactPoint) => p.join(",");
  const ka = key(a),
    kb = key(b);
  let edges = 0;
  for (const face of peer) {
    if (face.points.some((p) => sideOf(a, b, p) * inside > 0n)) return false;
    if (normal(face.points)[1] > 0n) {
      const vertices = face.points.map(key);
      if (vertices.includes(ka) && vertices.includes(kb)) edges++;
    }
  }
  return edges === 1;
}

/** @param a - Ground facet bounds. @param b - Potential obstruction.
 * @returns May be above the floor anywhere. Deliberately keep closed side
 * contact and omit an approximate ceiling from this exact narrow phase filter. */
function plausiblyOver(a: Bounds, b: Bounds) {
  return (
    a[0][0] <= b[1][0] &&
    a[1][0] >= b[0][0] &&
    a[0][2] <= b[1][2] &&
    a[1][2] >= b[0][2] &&
    a[0][1] < b[1][1]
  );
}

type Footprint = readonly [ExactPoint, ExactPoint, ExactPoint, ExactPoint];
const turns = [
  [0, 1, 2],
  [1, 2, 3],
  [2, 3, 0],
  [3, 0, 1],
] as const;
/** @param p - One candidate quad in top-surface order. @returns Strict convexity. */
function convex(p: Footprint) {
  return turns.every(([a, b, c]) => sideOf(p[a], p[b], p[c]) > 0n);
}
/** @param a - First convex quad. @param b - Second convex quad.
 * @returns An exact separating edge; touching at an intended cut consumes no area. */
function disjoint(a: Footprint, b: Footprint) {
  return (
    [
      [a, b],
      [b, a],
    ] as const
  ).some(([polygon, other]) =>
    turns.some(([i, j]) => other.every((p) => sideOf(polygon[i], polygon[j], p) <= 0n)),
  );
}

/** Certify every two-sided curve bay from both native and visible triangles.
 * @param demand - Independent specialized path witness and hard physical bounds.
 * @param course - Proposed bare (single common section) indexed course.
 * @param endpoints - The already authenticated outbound/receiving owners.
 * @param obstacles - Independently read surfaces. Caller still owes world ownership,
 * enclosed-solid occupancy, structural bedding, and a complete swept query.
 * @param signal - Local work fence.
 * @returns Positive positional *surface* evidence, or a scoped unresolved result.
 * No frame can infer land or an attachment from this report and no write is made. */
export function measureCurvedStrip(
  demand: CurvedStripDemand,
  course: CurvedStripSource,
  endpoints: readonly [CurvedStripSource, CurvedStripSource],
  obstacles: readonly CurvedStripSource[],
  signal?: AbortSignal,
): CurveStripProof {
  signal?.throwIfAborted();
  const { frame, cuts, gradePermille, headroomMm, minWidthMm, minInsideRadiusMm, inside, pivot } =
    demand;
  if (cuts.length - 1 > maxBays || obstacles.length + 3 > maxSources)
    return notMeasured("BudgetExceeded");
  const owners = [course, ...endpoints, ...obstacles];
  if (
    !frame ||
    owners.some(({ frame: f, id }) => f !== frame || !id) ||
    new Set(owners.map((o) => o.id)).size !== owners.length
  )
    return notMeasured("Scope");
  if (
    cuts.length < 3 ||
    !packed(pivot) ||
    (inside !== 0 && inside !== 1) ||
    ![gradePermille, headroomMm, minWidthMm, minInsideRadiusMm].every(
      (n) => Number.isSafeInteger(n) && n > 0,
    ) ||
    gradePermille > 500 ||
    headroomMm > 16000 ||
    minWidthMm > 16000 ||
    minInsideRadiusMm > 128000 ||
    cuts.some((c) => c.length !== 2 || !c.every(packed) || c[0][1] !== c[1][1])
  )
    return notMeasured("Profile");

  const expected = new Set<string>(),
    cutPoints = cuts.map(([a, b]) => [exact(a), exact(b)] as const);
  const center = exact(pivot);
  const footprints: Footprint[] = [];
  for (let i = 1; i < cuts.length; i++) {
    const left = cuts[i - 1],
      right = cuts[i],
      a = cutPoints[i - 1],
      b = cutPoints[i];
    if (!left || !right || !a || !b) return notMeasured("Profile");
    if (!enoughWidth(a, b, minWidthMm)) return notMeasured("Width");
    if (!enoughRadius(a[inside], b[inside], center, minInsideRadiusMm))
      return notMeasured("Radius");
    const quad = [a[0], b[0], b[1], a[1]] as const;
    if (!convex(quad) || footprints.some((previous) => !disjoint(previous, quad)))
      return notMeasured("Profile");
    footprints.push(quad);
    // The bare Routes strip's top uses this paired diagonal contract. Distinct
    // physical owner feeds may reorder indices but cannot choose another slope.
    for (const points of [
      [left[0], right[0], right[1]],
      [left[0], right[1], left[1]],
    ] as const) {
      if (normal([exact(points[0]), exact(points[1]), exact(points[2])])[1] <= 0n)
        return notMeasured("Profile");
      const key = faceKey(points);
      if (expected.has(key)) return notMeasured("Profile");
      expected.add(key);
    }
  }
  const first = cuts[0],
    second = cuts[1],
    last = cuts.at(-1),
    secondLast = cuts.at(-2);
  if (!first || !second || !last || !secondLast) return notMeasured("Profile");
  let checks = 0,
    maximumGradePermille = 0;
  for (const stream of streams) {
    signal?.throwIfAborted();
    let budget = maxFaces;
    const list: Surface[][] = [];
    for (const owner of owners) {
      const faces = read(owner[stream], budget);
      if (typeof faces === "string") return notMeasured(faces, stream);
      budget -= faces.length;
      list.push(faces);
    }
    const [candidate, previous, next] = list;
    if (!candidate || !previous || !next) return notMeasured("Scope", stream);
    if (!joined(first, second, previous) || !joined(last, secondLast, next))
      return notMeasured("Port", stream);
    const used = new Set<string>();
    const surface = list.flat();
    for (const floor of candidate) {
      if (!expected.has(floor.key)) continue;
      if (used.has(floor.key)) return notMeasured("Floor", stream);
      used.add(floor.key);
      const [nx, ny, nz] = normal(floor.points);
      if (!withinGrade([nx, ny, nz], gradePermille)) return notMeasured("Grade", stream);
      // The binary64 output is diagnostic alone; the hard slope predicate is exact.
      maximumGradePermille = Math.max(
        maximumGradePermille,
        (1000 * Math.hypot(Number(nx), Number(nz))) / Number(ny),
      );
      for (const other of surface) {
        // Even other top faces are independent observations. Adjacent ground
        // may touch the ruled seam, but a raised internal divider must not vanish
        // just because both of its sides lie on the same station cut.
        if (other === floor) continue;
        if (!plausiblyOver(floor.bounds, other.bounds)) continue;
        if (++checks > maxNarrowPhases) return notMeasured("BudgetExceeded", stream);
        if (intrudesAbove(floor.points, other.points, headroomMm))
          return notMeasured("Clearance", stream);
      }
    }
    if (used.size !== expected.size) return notMeasured("Floor", stream);
  }
  return { kind: "Measured", bays: cuts.length - 1, maximumGradePermille };
}
