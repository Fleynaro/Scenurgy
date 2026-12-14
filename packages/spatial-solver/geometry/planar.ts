import { binaryCoordinate, ContractFault } from "@scenurgy/contracts";
import type { PlanarBounds, RequestShape, Vec2 } from "@scenurgy/contracts";
import type { SpatialWork } from "../search/budget";

/** An admitted simple region, open polyline, XZ point or positive-area rectangular envelope. */
export type Planar =
  | PlanarBounds
  | Extract<RequestShape, { vertices: unknown }>
  | { readonly kind: "point"; readonly position: Vec2 };

/** Work ceiling per exact query, even when the specialist has not supplied a cumulative quota.
 * @param parent - Optional attempt-wide account. @returns Local, bounded edge-probe counter. */
function quota(parent?: SpatialWork): SpatialWork {
  let left = 65536;
  return {
    spend(n) {
      if (n > left)
        throw new ContractFault("BudgetExceeded", "/geometry", "Exact edge budget exhausted");
      left -= n;
      parent?.spend(n);
    },
  };
}

interface Vertex {
  /** Exact integer multiples of the least binary64 subnormal. */
  readonly x: bigint;
  readonly z: bigint;
  readonly position: Vec2;
}
interface Edge {
  readonly a: Vertex;
  readonly b: Vertex;
  readonly dx: bigint;
  readonly dz: bigint;
}
interface Boundary {
  readonly vertices: readonly Vertex[];
  readonly edges: readonly Edge[];
  /** Signed double area. Zero identifies an open curve or point. */
  readonly area: bigint;
}

/** @param shape - Validated shape. @param work - Shared edge budget.
 * @returns Exact boundary, retaining the original winding. No rasterization or convex hull. */
function boundary(shape: Planar, work: SpatialWork): Boundary {
  let points: readonly Vec2[],
    closed = false;
  if ("min" in shape) {
    const { min, max } = shape;
    points = [min, [max[0], min[1]], max, [min[0], max[1]]];
    closed = true;
  } else if (shape.kind === "point") points = [shape.position];
  else {
    points = shape.vertices;
    closed = shape.kind === "region";
    if (points.length < (closed ? 3 : 2)) throw RangeError("Insufficient curve vertices");
  }
  work.spend(points.length);
  const vertices = points.map((position) => ({
    position,
    x: binaryCoordinate(position[0]),
    z: binaryCoordinate(position[1]),
  }));
  const edges: Edge[] = [];
  let area = 0n;
  for (const [index, a] of vertices.entries()) {
    const b = vertices[index + 1] ?? (closed ? vertices[0] : undefined);
    if (!b) break;
    const dx = b.x - a.x,
      dz = b.z - a.z;
    if (!dx && !dz) throw RangeError("Degenerate curve edge");
    edges.push({ a, b, dx, dz });
    if (closed) area += a.x * b.z - a.z * b.x;
  }
  if (closed && !area) throw RangeError("Empty region");
  return { vertices, edges, area };
}

/** Denominators stay positive. The exact quotient avoids rounding a thin notch out of existence. */
interface Fraction {
  readonly n: bigint;
  readonly d: bigint;
}
const zero = { n: 0n, d: 1n },
  one = { n: 1n, d: 1n };
/** @param n - Numerator. @param d - Nonzero signed divisor. @returns Sign-normalized fraction. */
const fraction = (n: bigint, d: bigint): Fraction => (d < 0n ? { n: -n, d: -d } : { n, d });
/** @param t - Edge parameter. @returns Membership in the closed segment. */
const onEdge = (t: Fraction) => t.n >= 0n && t.n <= t.d;

/**
 * @param a - Edge being checked. @param b - Candidate intersecting edge.
 * @param cuts - If present, accumulate every intersection parameter on a, including shared runs.
 * @returns True for any closed intersection, even a single tangency.
 */
function split(a: Edge, b: Edge, cuts?: Fraction[]): boolean {
  const x = b.a.x - a.a.x,
    z = b.a.z - a.a.z;
  const det = a.dx * b.dz - a.dz * b.dx,
    cross = x * a.dz - z * a.dx;
  if (det) {
    const t = fraction(x * b.dz - z * b.dx, det);
    if (!onEdge(t) || !onEdge(fraction(cross, det))) return false;
    cuts?.push(t);
    return true;
  }
  if (cross) return false; // Parallel supporting lines with a nonzero offset.
  const axis = a.dx ? "x" : "z",
    step = a.dx || a.dz;
  const from = fraction(b.a[axis] - a.a[axis], step),
    to = fraction(b.b[axis] - a.a[axis], step);
  if (onEdge(from)) cuts?.push(from);
  if (onEdge(to)) cuts?.push(to);
  return (from.n >= 0n || to.n >= 0n) && (from.n <= from.d || to.n <= to.d);
}

/**
 * @param region - Simple boundary. @param x - Homogeneous X numerator. @param z - Z numerator.
 * @param d - Common positive denominator. @param work - Shared work account.
 * @returns Inside, outside or the incident boundary edge. Count ray crossings with half-open
 * Z intervals so consecutive edges never count a shared vertex twice.
 */
function classify(
  region: Boundary,
  x: bigint,
  z: bigint,
  d: bigint,
  work: SpatialWork,
): "in" | "out" | Edge {
  work.spend(region.edges.length);
  let inside = false;
  for (const e of region.edges) {
    const px = x - d * e.a.x,
      pz = z - d * e.a.z;
    const cross = e.dx * pz - e.dz * px;
    if (!cross && px * (x - d * e.b.x) <= 0n && pz * (z - d * e.b.z) <= 0n) return e;
    const straddlesRay = pz >= 0n !== z >= d * e.b.z;
    const crossesRight = cross > 0n === e.dz > 0n;
    if (straddlesRay && crossesRight) inside = !inside;
  }
  return inside ? "in" : "out";
}

/**
 * @param a - Boundary or curve under test. @param b - Simple enclosing/comparison region.
 * @param mode - Seek any exterior interval or an interval with common area on its inner side.
 * @param work - Shared query allowance. @returns Whether such an open interval exists.
 *
 * Between consecutive intersections, membership cannot change. Test an exact midpoint of
 * each open interval. This handles re-entrant corners even when all vertices lie on the rim.
 * For coincident edges, equal interior sides imply positive area, opposite sides contact only.
 */
function crosses(a: Boundary, b: Boundary, mode: "outside" | "overlap", work: SpatialWork) {
  for (const e of a.edges) {
    work.spend(b.edges.length);
    const cuts = [zero, one];
    for (const edge of b.edges) split(e, edge, cuts);
    cuts.sort((p, q) => {
      const delta = p.n * q.d - q.n * p.d;
      return delta < 0n ? -1 : delta > 0n ? 1 : 0;
    });
    let prev = zero;
    for (const next of cuts) {
      if (prev.n * next.d === next.n * prev.d) continue;
      const n = prev.n * next.d + next.n * prev.d,
        d = 2n * prev.d * next.d;
      const at = classify(b, e.a.x * d + e.dx * n, e.a.z * d + e.dz * n, d, work);
      if (mode === "outside") {
        if (at === "out") return true;
      } else if (at === "in") return true;
      else if (at !== "out") {
        const aligned = e.dx * at.dx + e.dz * at.dz > 0n;
        const sameWinding = a.area > 0n === b.area > 0n;
        if (aligned === sameWinding) return true;
      }
      prev = next;
    }
  }
  return false;
}

/** @param a - Entire target. @param b - Closed region.
 * @param budget - Optional cumulative specialist allowance. @returns Closed containment. */
export function contained(a: Planar, b: Planar, budget?: SpatialWork) {
  const work = quota(budget),
    outer = boundary(b, work),
    inner = boundary(a, work);
  if (!outer.area)
    throw new ContractFault("UnsupportedOperation", "/inside", "Areal container required");
  const first = inner.vertices[0];
  return (
    !!first &&
    classify(outer, first.x, first.z, 1n, work) !== "out" &&
    !crosses(inner, outer, "outside", work)
  );
}

/** @param a - First area. @param b - Second area. @param budget - Optional cumulative allowance.
 * @returns Positive common area; point and edge contact alone are insufficient. */
export function commonArea(a: Planar, b: Planar, budget?: SpatialWork) {
  const work = quota(budget),
    left = boundary(a, work),
    right = boundary(b, work);
  if (!left.area || !right.area)
    throw new ContractFault("UnsupportedOperation", "/overlaps", "Positive areas required");
  return crosses(left, right, "overlap", work) || crosses(right, left, "overlap", work);
}

/** @param n - Signed integer. @returns Absolute value without narrowing. */
const abs = (n: bigint) => (n < 0n ? -n : n);
/** Convert a positive rational in binary ticks to a local distance. Avoid Number(bigint)
 * overflow by retaining the leading significand and rounding in integer arithmetic.
 * @param n - Nonnegative tick numerator. @param d - Positive denominator.
 * @returns Finite binary64 in the inputs' length unit. */
function magnitude(n: bigint, d: bigint): number {
  if (!n) return 0;
  const shift = Math.max(0, (n / d).toString(2).length - 53),
    divisor = d << BigInt(shift);
  let significand = n / divisor;
  const remainder = 2n * (n % divisor);
  if (remainder > divisor || (remainder === divisor && significand % 2n)) significand++;
  const value = Number(significand) * 2 ** (shift - 1074);
  if (!value || !Number.isFinite(value))
    throw new ContractFault("UnsupportedOperation", "/distance", "Distance outside numeric range");
  return value;
}

/** @param p - Source point. @param e - Target segment. @param l1 - Taxicab instead of Euclidean.
 * @returns Interior minimum or Infinity when an endpoint is closer. For L1 the optimal
 * projection matches the coordinate along the dominant axis; moving along the segment
 * reduces this component at least as fast as it can increase the other. */
function perpendicular(p: Vertex, e: Edge, l1: boolean) {
  const x = p.x - e.a.x,
    z = p.z - e.a.z;
  const horizontal = abs(e.dx) >= abs(e.dz);
  if (l1) {
    if (!onEdge(horizontal ? fraction(x, e.dx) : fraction(z, e.dz))) return Infinity;
  } else {
    const dot = x * e.dx + z * e.dz;
    if (dot < 0n || dot > e.dx * e.dx + e.dz * e.dz) return Infinity;
  }
  const gap = magnitude(abs(x * e.dz - z * e.dx), abs(horizontal ? e.dx : e.dz));
  if (l1) return gap;
  const dx = e.b.position[0] - e.a.position[0],
    dz = e.b.position[1] - e.a.position[1];
  return gap / Math.hypot(1, horizontal ? dz / dx : dx / dz);
}

/** @param a - Source geometry. @param b - Target. @param l1 - Taxicab instead of Euclidean.
 * @param budget - Optional cumulative probe allowance. @returns Minimum separation of the
 * closed sets. Separated planar segments attain a minimum at a projection of some endpoint. */
export function planarDistance(a: Planar, b: Planar, l1: boolean, budget?: SpatialWork) {
  const work = quota(budget),
    left = boundary(a, work),
    right = boundary(b, work);
  work.spend(left.vertices.length * right.vertices.length);
  for (const e of left.edges) for (const f of right.edges) if (split(e, f)) return 0;
  let min = Infinity;
  for (const p of left.vertices)
    for (const q of right.vertices) {
      const dx = p.position[0] - q.position[0],
        dz = p.position[1] - q.position[1];
      min = Math.min(min, l1 ? Math.abs(dx) + Math.abs(dz) : Math.hypot(dx, dz));
    }
  for (const [source, target] of [
    [left, right],
    [right, left],
  ] as const) {
    const first = source.vertices[0];
    if (target.area && first && classify(target, first.x, first.z, 1n, work) !== "out") return 0;
    for (const p of source.vertices)
      for (const edge of target.edges) min = Math.min(min, perpendicular(p, edge, l1));
  }
  return min;
}
