import type { Bounds, XZ } from "../../contracts";
import { boundsOf, dice, pointInPolygon, segmentDistance } from "../../core";
import { touches } from "../../core/spatial";
import { cut, distance, heading, interpolate, offset } from "../metric";
import type { Belt, FortifiedInput, FortifiedIssue } from "./types";

export class FortifiedRefusal extends Error {
  constructor(readonly issue: FortifiedIssue) {
    super(issue.message);
  }
}
export function refuse(
  input: FortifiedInput,
  code: FortifiedIssue["code"],
  message: string,
  belt?: Belt,
  at?: XZ,
): never {
  throw new FortifiedRefusal({
    code,
    source: input.id,
    message,
    ...(belt && { belt }),
    ...(at && { at }),
  });
}
export function edges(ring: readonly XZ[]) {
  return ring.map((a, i) => [a, ring[(i + 1) % ring.length] ?? a] as const);
}
const cross = (a: XZ, b: XZ) => a.x * b.z - a.z * b.x;
const minus = (a: XZ, b: XZ) => ({ x: a.x - b.x, z: a.z - b.z });
/** Canonicalize without rounding coordinates. Named parts can rely on edge
 * order even if an author reversed the contour or requested a different page. */
export function canonical(points: readonly XZ[], input: FortifiedInput, belt?: Belt) {
  const raw = [...points];
  if (raw.length > 1 && distance(raw[0] ?? { x: 0, z: 0 }, raw.at(-1) ?? { x: 0, z: 0 }) < 1e-8)
    raw.pop();
  if (
    raw.length < 4 ||
    raw.length > 24 ||
    raw.some(
      (p) => !Number.isFinite(p.x + p.z) || Math.max(Math.abs(p.x), Math.abs(p.z)) > 1_047_996,
    )
  )
    refuse(input, "outline", "A belt needs four to twenty-four finite survey stations", belt);
  const lines = edges(raw);
  if (
    lines.some(([a, b]) => distance(a, b) < 14) ||
    lines.reduce((n, [a, b]) => n + distance(a, b), 0) > 1550
  )
    refuse(
      input,
      "outline",
      "A contour cannot keep the necessary approach room or exceeds the survey radius",
      belt,
    );
  for (const [i, [a, b]] of lines.entries()) {
    for (const [j, [c, d]] of lines.entries()) {
      if (j <= i + 1 || (i === 0 && j === lines.length - 1)) continue;
      if (
        cut(a, b, c, d) ||
        Math.min(
          segmentDistance(a, c, d),
          segmentDistance(b, c, d),
          segmentDistance(c, a, b),
          segmentDistance(d, a, b),
        ) < 1e-4
      )
        refuse(input, "outline", "A contour crosses or retraces itself", belt, a);
    }
  }
  const area = lines.reduce((n, [a, b]) => n + cross(a, b), 0);
  if (Math.abs(area) < 2700)
    refuse(input, "outline", "Not enough enclosed land to fit both belts and public passage", belt);
  if (area < 0) raw.reverse();
  let k = 0;
  for (const [i, p] of raw.entries()) {
    const q = raw[k];
    if (q && (p.x < q.x || (p.x === q.x && p.z < q.z))) k = i;
  }
  return [...raw.slice(k), ...raw.slice(0, k)];
}
/** Survey each face wall line along its own inward normal. The distance
 * responds to reserve depth and the sampled grade. Unlike radial shrink,
 * long diagonal faces, notches, and nominated entrance bearings survive. */
function inset(
  input: FortifiedInput,
  ring: readonly XZ[],
  dist: number,
  band: string,
  iteration: number,
) {
  const lines = edges(ring).map(([a, b], i) => {
    const yaw = heading(a, b);
    const foot = input.groundAt(interpolate(a, b, 0.17));
    const head = input.groundAt(interpolate(a, b, 0.83));
    const relief = Math.min(6, Math.abs(head - foot) * 0.64);
    const s =
      dist +
      relief +
      (dice(input.seed, band + ":" + String(i) + ":" + String(iteration)) - 0.5) * 4;
    // CCW in XZ: local negative right is inwards along the chord.
    return [offset(a, yaw, -s, 0), offset(b, yaw, -s, 0)] as const;
  });
  return lines.map(([c, d], i) => {
    const [a, b] = lines[(i + lines.length - 1) % lines.length] ?? [c, d];
    const u = minus(b, a),
      v = minus(d, c),
      det = cross(u, v);
    // A nearly straight row keeps a real intermediate chord. Do not allow
    // a near-parallel miter to throw a distant outlier across the terrain.
    if (Math.abs(det) < distance(a, b) * distance(c, d) * 0.07) return interpolate(b, c, 0.5);
    const t = cross(minus(c, a), v) / det;
    return { x: a.x + u.x * t, z: a.z + u.z * t };
  });
}
function byClearance(inside: readonly XZ[], outside: readonly XZ[], clear: number) {
  return (
    inside.every((p) => pointInPolygon(p, outside)) &&
    edges(inside).every(([a, b]) =>
      edges(outside).every(
        ([c, d]) =>
          !cut(a, b, c, d) &&
          Math.min(
            segmentDistance(a, c, d),
            segmentDistance(b, c, d),
            segmentDistance(c, a, b),
            segmentDistance(d, a, b),
          ) >= clear,
      ),
    )
  );
}
export function corridors(input: FortifiedInput) {
  const envelope = canonical(input.envelope, input);
  const admit = (outer: readonly XZ[], inner: readonly XZ[]) => {
    if (!byClearance(outer, envelope, 0))
      refuse(input, "setback", "The outer belt leaves its surveyed land", "outer");
    if (!byClearance(inner, outer, 19))
      refuse(input, "setback", "A corridor needs nineteen metres between both belts", "inner");
    return { inner, outer };
  };
  if (input.belts)
    return [
      admit(
        canonical(input.belts.outer, input, "outer"),
        canonical(input.belts.inner, input, "inner"),
      ),
    ];
  const results = [];
  for (let i = 0; i < 3; i++) {
    try {
      const outer = canonical(inset(input, envelope, 8 + i * 4.1, "outer", i), input, "outer");
      const inner = canonical(inset(input, outer, 25 + i * 3.5, "inner", i), input, "inner");
      results.push(admit(outer, inner));
    } catch (error) {
      if (!(error instanceof FortifiedRefusal)) throw error;
    }
  }
  if (!results.length)
    refuse(input, "setback", "No lawful inset of this outline leaves room for both belts");
  return results;
}
const boxCorners = (b: Bounds): XZ[] => [
  b.min,
  { x: b.min.x, z: b.max.z },
  b.max,
  { x: b.max.x, z: b.min.z },
];
export function regionExclusion(
  outer: readonly XZ[],
  inner: readonly XZ[],
  claims: readonly Bounds[],
) {
  const span = boundsOf(outer);
  return (box: Bounds) => {
    if (claims.some((c) => touches(c, box))) return true;
    if (!touches(span, box)) return false;
    const pts = boxCorners(box);
    const inside = (p: XZ) =>
      p.x >= box.min.x && p.x <= box.max.x && p.z >= box.min.z && p.z <= box.max.z;
    const meets = (ring: readonly XZ[]) =>
      ring.some(inside) ||
      edges(ring).some(([a, b]) => edges(pts).some(([c, d]) => !!cut(a, b, c, d)));
    if (pts.every((p) => pointInPolygon(p, inner)) && !meets(inner)) return false;
    return pts.some((p) => pointInPolygon(p, outer)) || meets(outer);
  };
}
export const turn = (a: number, b: number) =>
  (((b - a) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
