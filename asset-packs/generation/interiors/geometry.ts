import { conflict, type Cell, type Run, type Slice, type Socket } from "@scenurgy/levels-pack";
import type { Area, Context, Issue, Pin, XZ } from "../contracts";

export const indoorLimits = {
  storey: 4.5,
  span: 512,
  cells: 32,
  runs: 48,
  objects: 80,
  candidates: 64,
} as const;
export const EPS = 1e-6;
export type Poly = Cell["outline"];
export type V = Cell["at"];

/** A speculative cut owns a new cell, never an in-place edit to existing
 * sockets. The base polygon remains available for authored bounds checks. */
export interface Chamber {
  readonly id: string;
  readonly source: string;
  readonly point: XZ;
  readonly kind: "room" | "cave" | "entry" | "exit" | "landing";
  readonly floor: number;
  readonly yaw: number;
  readonly context: Context;
  readonly area?: Area;
  readonly pins: Pin[];
  readonly markers: Pin[];
  cell: Cell;
}

export interface Passage {
  readonly run: Run;
  readonly source: string;
  readonly context: Context;
}

/** Propagate source and kind through a multi-stage fit. Catch only at page
 * assembly: known refusals must never turn into partial successful levels. */
export class InteriorFault extends Error {
  constructor(readonly issue: Issue) {
    super(issue.message);
  }
}
export function fail(source: string, message: string, code: Issue["code"] = "conflict"): never {
  throw new InteriorFault({ source, message, code });
}
export function xz(p: V): XZ {
  return { x: p[0], z: p[2] };
}
export function points(poly: Poly): XZ[] {
  return poly.map(([x, z]) => ({ x, z }));
}
export function slab(c: Cell): Slice {
  return { min: c.at[1], max: c.at[1] + c.height, poly: c.outline };
}
export const floorY = (floor: number) => floor * indoorLimits.storey;
export const distance = (a: XZ, b: XZ) => Math.hypot(a.x - b.x, a.z - b.z);
/** @param at - Floor centre. @param yaw - Positive from +Z towards +X.
 * @param width - Local X span. @param depth - Local Z span.
 * @returns Convex, CCW in XZ, matching the shell's inward surfaces. */
export function rectangle(at: XZ, yaw: number, width: number, depth: number): Poly {
  const u = Math.cos(yaw),
    v = Math.sin(yaw);
  const p = (a: number, b: number): readonly [number, number] => [
    at.x + (a * width * u + b * depth * v) / 2,
    at.z + (-a * width * v + b * depth * u) / 2,
  ];
  return [p(-1, -1), p(1, -1), p(1, 1), p(-1, 1)];
}
export function overlap(a: Poly, b: Poly) {
  return conflict({ min: 0, max: 1, poly: a }, { min: 0, max: 1, poly: b });
}

/** @param poly - CCW convex interior. @returns Outward unit planes, doing
 * all dot products relative to a local vertex to retain signed-world precision. */
function planes(poly: Poly) {
  return poly.map(([x, z], i) => {
    const next = poly[(i + 1) % poly.length];
    if (!next) throw Error("Broken interior ring");
    const dx = next[0] - x,
      dz = next[1] - z,
      d = Math.hypot(dx, dz);
    return { x, z, nx: dz / d, nz: -dx / d };
  });
}
export function within(poly: Poly, p: XZ, clearance = 0) {
  return planes(poly).every(
    ({ x, z, nx, nz }) => (x - p.x) * nx + (z - p.z) * nz >= clearance - EPS,
  );
}

/** @param shape - Native floor boundary. @param origin - A point on a
 * centreline inside the room. @param yaw - Levels heading (+X towards +Z).
 * @param width - Clear portal width. @returns Furthest plane with jamb
 * clearance at both ends. No diagonal cutting into the neighbouring room. */
export function reach(shape: Poly, origin: XZ, yaw: number, width: number) {
  const u = Math.cos(yaw),
    v = Math.sin(yaw);
  let reach = Infinity;
  for (const { x, z, nx, nz } of planes(shape)) {
    const projection = u * nx + v * nz;
    if (projection <= EPS) continue;
    const clearance = (width * 0.5 + 0.21) * Math.abs(nx * v - nz * u);
    reach = Math.min(reach, ((x - origin.x) * nx + (z - origin.z) * nz - clearance) / projection);
  }
  return reach;
}

/** @param cell - Previous accepted shell. @param port - New physical
 * aperture, not a logical edge. @returns Intersection of the room with
 * the inward half-plane; each jamb must still fit a distinct wall edge. */
export function cut(cell: Cell, port: Socket): Cell | undefined {
  const u = Math.cos(port.yaw),
    v = Math.sin(port.yaw);
  const side = ([x, z]: readonly [number, number]) => (x - port.at[0]) * u + (z - port.at[2]) * v;
  if (side([cell.at[0], cell.at[2]]) > -0.6) return;
  const outline: (readonly [number, number])[] = [];
  for (const [i, a] of cell.outline.entries()) {
    const b = cell.outline[(i + 1) % cell.outline.length];
    if (!b) return;
    const p = side(a),
      q = side(b);
    if (p <= EPS) outline.push(a);
    if ((p > EPS && q < -EPS) || (p < -EPS && q > EPS)) {
      const w = p / (p - q);
      outline.push([a[0] + w * (b[0] - a[0]), a[1] + w * (b[1] - a[1])]);
    }
  }
  if (outline.length < 3) return;
  const ports = [...cell.ports, port],
    edges = planes(outline),
    used = new Set<number>();
  for (const s of ports) {
    const nx = Math.cos(s.yaw),
      nz = Math.sin(s.yaw);
    const index = edges.findIndex(
      ({ x, z, nx: X, nz: Z }) =>
        Math.hypot(X - nx, Z - nz) < EPS && Math.abs((x - s.at[0]) * nx + (z - s.at[2]) * nz) < EPS,
    );
    if (index < 0 || used.has(index)) return;
    const left = outline[index],
      right = outline[(index + 1) % outline.length];
    const across = ([x, z]: readonly [number, number]) => -(x - s.at[0]) * nz + (z - s.at[2]) * nx;
    if (!left || !right || across(left) > -s.width / 2 - 0.15 || across(right) < s.width / 2 + 0.15)
      return;
    used.add(index);
  }
  return { ...cell, ports, outline };
}

/** @param polygon - Admitted simple ring. @param source - Director identity.
 * @returns A strictly convex CCW boundary. Collinear drawing points are not
 * wall divisions: a native portal may straddle them. Never fill a concavity. */
export function convex(polygon: readonly XZ[], source: string): Poly {
  const turn = (a: XZ, b: XZ, c: XZ) => (b.x - a.x) * (c.z - b.z) - (b.z - a.z) * (c.x - b.x);
  const ring = polygon.filter((b, i) => {
    const a = polygon.at(i - 1),
      c = polygon[(i + 1) % polygon.length];
    return a && c && Math.abs(turn(a, b, c)) > 1e-9;
  });
  let sign = 0;
  for (const [i, b] of ring.entries()) {
    const a = ring.at(i - 1),
      c = ring[(i + 1) % ring.length];
    if (!a || !c) fail(source, "Invalid room outline", "invalid");
    const value = Math.sign(turn(a, b, c));
    if (sign && sign !== value)
      fail(source, "Split a concave room into convex rooms with corridor strokes", "unsupported");
    sign = value;
  }
  if (ring.length < 3 || ring.length > 32) fail(source, "Room needs 3–32 usable edges", "budget");
  if (sign < 0) ring.reverse();
  return ring.map((p) => [p.x, p.z] as const);
}
