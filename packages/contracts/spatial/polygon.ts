import { ContractFault } from "../values/fault";
import type { Vec2 } from "./shape";

/** Shared per-request work counter; independent of world size or grid resolution. */
export class GeometryBudget {
  private remaining: number;
  /** @param maxPairs - Maximum total candidate edge pairs across all polygons. */
  public constructor(maxPairs = 250_000) {
    if (!Number.isSafeInteger(maxPairs) || maxPairs < 0) throw new RangeError("Invalid geometry budget");
    this.remaining = maxPairs;
  }
  /** @param count - Worst-case pair count before beginning geometric work. @param path - Shape pointer. */
  public charge(count: number, path: string): void {
    if (count > this.remaining) throw new ContractFault("BudgetExceeded", path, "Polygon edge-pair budget exceeded");
    this.remaining -= count;
  }
}

/** Integer coordinates on one exact binary lattice, not rounded authorial coordinates. */
type Point = readonly [bigint, bigint];

/**
 * Every finite ECMAScript number is an integer times a power of two.
 * Express it on the minimum subnormal lattice (2^-1074), so orientation
 * and area are exact even for large coordinates and tiny separations.
 * Use for bounded admission and specialist predicates, never per-frame geometry.
 * @param value - Finite input coordinate. @returns Exact integer lattice coordinate.
 */
export function binaryCoordinate(value: number): bigint {
  if (!Number.isFinite(value)) throw RangeError("Invalid binary coordinate");
  const view = new DataView(new ArrayBuffer(8));
  view.setFloat64(0, value);
  const bits = view.getBigUint64(0);
  const exponent = Number((bits >> 52n) & 2047n);
  const fraction = bits & ((1n << 52n) - 1n);
  const magnitude = exponent === 0 ? fraction : ((1n << 52n) | fraction) << BigInt(exponent - 1);
  return bits >> 63n === 0n ? magnitude : -magnitude;
}

/** @param a - First point. @param b - Second point. @param c - Third point. @returns Signed exact orientation. */
function cross(a: Point, b: Point, c: Point): bigint {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}

/** @param a - Edge start. @param b - Edge end. @param c - Collinear point. @returns Whether c lies on the closed edge. */
function between(a: Point, b: Point, c: Point): boolean {
  return (a[0] <= c[0] && c[0] <= b[0] || b[0] <= c[0] && c[0] <= a[0]) &&
    (a[1] <= c[1] && c[1] <= b[1] || b[1] <= c[1] && c[1] <= a[1]);
}

/** @param a - First edge start. @param b - First edge end. @param c - Second edge start. @param d - Second edge end. @returns Whether closed edges meet. */
function intersects(a: Point, b: Point, c: Point, d: Point): boolean {
  const abC = cross(a,b,c), abD = cross(a,b,d), cdA = cross(c,d,a), cdB = cross(c,d,b);
  if (abC === 0n && between(a,b,c) || abD === 0n && between(a,b,d) ||
      cdA === 0n && between(c,d,a) || cdB === 0n && between(c,d,b)) return true;
  return (abC > 0n && abD < 0n || abC < 0n && abD > 0n) &&
    (cdA > 0n && cdB < 0n || cdA < 0n && cdB > 0n);
}

/**
 * Validate simple implicit-closure polygon without changing winding or coordinates.
 * Exact predicates avoid epsilon-based false acceptances. Numeric AABB tests
 * discard disjoint candidates before expensive integer predicates. Pair work
 * is charged globally up front; excessive requests fail rather than hanging UI.
 * @param vertices - Finite ordered XZ coordinates. @param path - Shape pointer.
 * @param budget - Shared admission work budget.
 */
export function validatePolygon(vertices: readonly Vec2[], path: string, budget: GeometryBudget): void {
  const n = vertices.length;
  budget.charge(n * (n - 1) / 2, path);
  const points: Point[] = vertices.map(([x,z]) => [binaryCoordinate(x), binaryCoordinate(z)]);
  const edges = points.map((a,i) => {
    const b = points[(i+1)%n];
    const prev = points[(i+n-1)%n];
    if (b === undefined || prev === undefined) throw new Error("Invalid internal polygon");
    if (a[0] === b[0] && a[1] === b[1]) throw new ContractFault("InvalidRequirement", path, "Degenerate region edge");
    if (cross(prev,a,b) === 0n && (between(prev,a,b) || between(a,b,prev))) throw new ContractFault("InvalidRequirement", path, "Overlapping adjacent region edges");
    const v = vertices[i], w = vertices[(i+1)%n];
    if (v === undefined || w === undefined) throw new Error("Invalid internal polygon");
    return { a,b,minX:Math.min(v[0],w[0]),maxX:Math.max(v[0],w[0]),minZ:Math.min(v[1],w[1]),maxZ:Math.max(v[1],w[1]) };
  });
  let area = 0n;
  for (const [i,e] of edges.entries()) {
    area += e.a[0]*e.b[1]-e.a[1]*e.b[0];
    for (let j=i+2;j<n;j++) {
      if (i===0 && j===n-1) continue; // Only the shared adjacent endpoint is legal.
      const other=edges[j];
      if (other === undefined) throw new Error("Invalid internal edge");
      if (e.maxX < other.minX || other.maxX < e.minX || e.maxZ < other.minZ || other.maxZ < e.minZ) continue;
      if (intersects(e.a,e.b,other.a,other.b)) throw new ContractFault("InvalidRequirement", path, "Self-intersecting or touching region");
    }
  }
  if (area===0n) throw new ContractFault("InvalidRequirement", path, "Region has no signed area");
}
