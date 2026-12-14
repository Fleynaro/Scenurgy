import type { Vec2, Vec3 } from "@scenurgy/contracts";
import { sitePedestrian, type SiteGeometry } from "@scenurgy/settlement-pack";
import { conflict, offset, type Slice } from "../plan/spatial";
import { point, radius, tolerance } from "./readback";

type Landing = { at: Vec3; rim: readonly Vec3[] };
type Mouth = { left: Vec3; right: Vec3; centre: Vec3; yaw: number; span: number };
const equal = (a: Vec3, b: Vec3) => a.every((v, i) => v === b[i]);
const delta = (yaw: number) => Math.atan2(Math.sin(yaw), Math.cos(yaw));
const near = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[2] - b[2]) <= tolerance;

/** @param left - First foot of a transferred ring. @param right - Other foot.
 * @returns Midpoint and tangent from the directed transverse segment, not a
 * remembered station. +X travel has a right vector toward +Z. */
function mouth(left: Vec3, right: Vec3): Mouth {
  const dx = right[0] - left[0],
    dz = right[2] - left[2];
  return {
    left,
    right,
    span: Math.hypot(dx, dz),
    yaw: Math.atan2(-dx, dz),
    centre: [(left[0] + right[0]) / 2, left[1], (left[2] + right[2]) / 2],
  };
}

/** @param fan - Actual room at one end. @param ring - Corridor footprint.
 * @param sign - Positive when looking out of the room, negative on arrival.
 * @returns A complete portal chord must lie on one real edge of the
 * perimeter. A centred cut cannot inherit support from a nearby room. */
function seated(fan: Landing, ring: Mouth, sign: number) {
  const { centre, yaw, span } = ring;
  const run = Math.hypot(centre[0] - fan.at[0], centre[2] - fan.at[2]);
  if (run < 1 || !near(offset(fan.at, yaw, sign * run), centre)) return false;
  const f = Math.cos(yaw),
    g = Math.sin(yaw);
  const edge = (p: Vec3, side: number) => {
    const x = p[0] - centre[0],
      z = p[2] - centre[2];
    return Math.abs(f * x + g * z) < tolerance && side * (-g * x + f * z) > span / 2;
  };
  return fan.rim.some((p, i) => {
    const q = fan.rim[(i + 1) % fan.rim.length];
    return q && edge(p, -sign) && edge(q, sign);
  });
}

/** @param mesh - Single owner. @param path - From the first room centre,
 * across every actual bay midpoint, through to the other room centre.
 * @returns Clearance of a chain of enlarged rectangular prisms. A straight
 * centre-to-centre ray can cut the inside of a bend; a union of the swept
 * sections covers the resident including the joints between headings.
 * Reject overhead intrusions by SAT against actual triangles, not by
 * assuming a triangle's box is an obstacle across its empty corners. */
function clear(mesh: SiteGeometry, path: readonly Vec3[]) {
  const start = path[0];
  if (!start) return false;
  const min = start[1] + sitePedestrian.stepMetres + tolerance;
  const max = start[1] + sitePedestrian.height + sitePedestrian.skinMetres;
  const plan = (v: Vec3): Vec2 => [v[0], v[2]];
  const spans: Slice[] = [];
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1],
      b = path[i];
    if (!a || !b) return false;
    const yaw = Math.atan2(b[2] - a[2], b[0] - a[0]);
    spans.push({
      min,
      max,
      poly: [
        plan(offset(a, yaw, -radius, -radius)),
        plan(offset(b, yaw, radius, -radius)),
        plan(offset(b, yaw, radius, radius)),
        plan(offset(a, yaw, -radius, radius)),
      ],
    });
  }
  // The outer rect is a cheap conservative filter only: most triangles
  // belong to different rooms. The farthest square corner is sqrt(2) r.
  const xs = path.map((p) => p[0]),
    zs = path.map((p) => p[2]),
    m = radius * Math.SQRT2;
  const x0 = Math.min(...xs) - m,
    x1 = Math.max(...xs) + m,
    z0 = Math.min(...zs) - m,
    z1 = Math.max(...zs) + m;
  for (const batch of mesh.batches)
    for (let i = 0; i < batch.indices.length; i += 3) {
      const a = point(batch, i),
        b = point(batch, i + 1),
        c = point(batch, i + 2);
      const high = Math.max(a[1], b[1], c[1]),
        low = Math.min(a[1], b[1], c[1]);
      if (
        high <= min ||
        low >= max ||
        Math.min(a[0], b[0], c[0]) > x1 ||
        Math.max(a[0], b[0], c[0]) < x0 ||
        Math.min(a[2], b[2], c[2]) > z1 ||
        Math.max(a[2], b[2], c[2]) < z0
      )
        continue;
      const tri = { min: low, max: high, poly: [plan(a), plan(b), plan(c)] };
      if (spans.some((s) => conflict(s, tri))) return false;
    }
  return true;
}

/** @param id - Exact named connection. @param a - Fixed departure fan.
 * @param b - Round arrival fan. @param mesh - Independently indexed draw.
 * @returns A real bend, not two displaced centres joined by a straight
 * diagonal. Each upward quad is charged to the one named span. The first
 * and last bars determine an independent circle; every bar must lie on it
 * at the corresponding tangent, sharing both endpoints at the next joint.
 * Eight bays suffice: the longest 14.7 m pitch leaves less than 12 m of
 * floor between cuts, with >=2.3 m panel pitch and <=7.5° per division. */
export function turned(id: string, a: Landing, b: Landing, mesh: SiteGeometry) {
  const bays = new Map<number, readonly [Mouth, Mouth]>();
  const prefix = "link." + id + ".bay.",
    suffix = ".floor.deck";
  for (const batch of mesh.batches)
    for (const range of batch.parts) {
      if (!range.part.startsWith(prefix) || !range.part.endsWith(suffix)) continue;
      const key = range.part.slice(prefix.length, -suffix.length);
      if (!/^[0-7]$/u.test(key) || range.faceCount !== 2 || bays.has(Number(key))) return false;
      const i = range.firstFace * 3;
      const l = point(batch, i),
        r = point(batch, i + 1),
        R = point(batch, i + 2),
        L = point(batch, i + 5);
      if (
        !equal(l, point(batch, i + 3)) ||
        !equal(R, point(batch, i + 4)) ||
        [l, r, R, L].some((v) => Math.abs(v[1] - a.at[1]) > tolerance)
      )
        return false;
      bays.set(Number(key), [mouth(l, r), mouth(L, R)]);
    }
  const start = bays.get(0)?.[0],
    end = bays.get(bays.size - 1)?.[1];
  if (
    !start ||
    !end ||
    Math.abs(Math.sin(2 * start.yaw)) > tolerance ||
    !seated(a, start, 1) ||
    !seated(b, end, -1)
  )
    return false;
  const angle = delta(end.yaw - start.yaw);
  // 1.6–2.1 m displacement, an 8 m or 14.7 m pitch and the admitted
  // half-widths bound the turn strictly inside 0.18–0.65 radians.
  if (
    Math.abs(angle) < 0.18 ||
    Math.abs(angle) > 0.65 ||
    Math.abs(angle) / bays.size > Math.PI / 24 + tolerance
  )
    return false;
  const length = Math.hypot(end.centre[0] - start.centre[0], end.centre[2] - start.centre[2]);
  const signedRadius = length / (2 * Math.sin(angle / 2));
  // The native round section has a sill of 54% of the opening. Leave a
  // full clear inside shoulder, not just a valid mathematical centreline.
  if (start.span < 2 * radius || Math.abs(signedRadius) < start.span / 1.08 + 0.9 - tolerance)
    return false;
  const path = [a.at, start.centre];
  let prior = start;
  for (let i = 0; i < bays.size; i++) {
    const bay = bays.get(i);
    if (!bay) return false;
    const [p, q] = bay;
    // Check both heading and chord progressively. Comparing two independently
    // extrapolated circle centres would amplify Float32 error on gentle arcs.
    const arc = (angle * (i + 1)) / bays.size;
    const expected = offset(
      start.centre,
      start.yaw + arc / 2,
      2 * signedRadius * Math.sin(arc / 2),
    );
    if (
      !equal(prior.left, p.left) ||
      !equal(prior.right, p.right) ||
      Math.abs(q.span - start.span) > tolerance ||
      Math.abs(delta(q.yaw - start.yaw - arc)) > tolerance ||
      !near(q.centre, expected)
    )
      return false;
    prior = q;
    path.push(q.centre);
  }
  return clear(mesh, [...path, b.at]);
}
