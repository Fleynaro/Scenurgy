import { parseLocalId } from "@scenurgy/contracts";
import type { ResolveRequest, XZ } from "../contracts";
import { assetResult, rejection } from "../resolver/assets";

/** Centred 1.92 m clear width and 4-23 cm finish, shared with the street. */
export const accessHalf = 0.96;
export const quayFinish = 0.04;
export const streetFinish = 0.23;
export type AccessCurve = readonly [XZ, XZ, XZ, XZ];
type Course = { left: XZ; right: XZ; x: number; z: number; y: number; side: XZ };
type Profile = Readonly<{ stations: number; half: number; minimum: number; maximum: number }>;
const quayProfile: Profile = { stations: 12, half: accessHalf, minimum: 4.25, maximum: 25 };

/** @param curve - Cubic from the actual river walk to the outer street kerb.
 * @param profile - A fixed, surveyed clear-width and sampling profile;
 * ordinary quay/short park calls retain their original resolution and limits.
 * @returns Cross sections, never a bevel that narrows the accessible width.
 * The gradient is distributed by path length instead of station number,
 * so neither end of a short skew connector needs a corrective step. */
export function accessCourses(curve: AccessCurve, profile: Profile = quayProfile): readonly Course[] {
  const [a, b, c, d] = curve;
  const rough: { x: number; z: number; side: XZ; length: number }[] = [];
  let length = 0;
  for (let i = 0; i <= profile.stations; i++) {
    const t = i / profile.stations, s = 1 - t;
    const part = (k: "x" | "z") =>
      a[k] * s ** 3 + b[k] * 3 * s * s * t + c[k] * 3 * s * t * t + d[k] * t ** 3;
    const tangent = (k: "x" | "z") =>
      (b[k] - a[k]) * s * s + 2 * (c[k] - b[k]) * s * t + (d[k] - c[k]) * t * t;
    const x = part("x"), z = part("z"), dx = tangent("x"), dz = tangent("z");
    const speed = Math.hypot(dx, dz);
    if (!Number.isFinite(x + z + speed) || speed < 0.01) return [];
    const side = { x: dz / speed, z: -dx / speed };
    const prev = rough.at(-1);
    if (prev) length += Math.hypot(x - prev.x, z - prev.z);
    rough.push({ x, z, side, length });
  }
  if (length < profile.minimum || length > profile.maximum) return [];
  const courses = rough.map(({ x, z, side, length: distance }) => ({
    x, z, side, y: quayFinish + (streetFinish - quayFinish) * (distance / length),
    left: { x: x - side.x * profile.half, z: z - side.z * profile.half },
    right: { x: x + side.x * profile.half, z: z + side.z * profile.half },
  }));
  for (let i = 1; i < courses.length; i++) {
    const p = courses[i - 1], q = courses[i];
    if (!p || !q) return [];
    // Reject an inside cusp or overlapping patches before surveying land.
    for (const k of ["left", "right"] as const)
      if ((q[k].x - p[k].x) * (q.x - p.x) + (q[k].z - p[k].z) * (q.z - p.z) < 0.0001)
        return [];
    if ((q.y - p.y) / Math.min(Math.hypot(q.left.x - p.left.x, q.left.z - p.left.z),
            Math.hypot(q.right.x - p.right.x, q.right.z - p.right.z)) > 0.055)
      return [];
  }
  return courses;
}

const axes = ["ax", "az", "bx", "bz", "cx", "cz", "dx", "dz"] as const;
/** @param origin - Allocation pivot. @param curve - Physical surveyed joins.
 * @returns Flat, replayable public paving controls; no source polygons in the packet. */
export function accessParams(origin: XZ, curve: AccessCurve) {
  const data = curve.flatMap(p => [p.x - origin.x, p.z - origin.z]);
  return { layout: "quay-access", ...Object.fromEntries(axes.map((k, i) => [k, data[i] ?? 0])) };
}

/** @param r - Exact metre offsets from the route envelope's centre.
 * @returns Finished slopes supported by the surveyed ground underneath. */
export function quayAccessPaving(r: ResolveRequest) {
  if (r.context?.region !== "russia" || (r.context.era !== undefined && r.context.era !== "modern") ||
      (r.context.riverfront ?? 0) <= 0 || r.strictEra === "medieval" ||
      Object.keys(r.params ?? {}).some(k => k !== "layout" && !axes.some(a => a === k)))
    return rejection(r, "unsupported", "Invalid signed quay approach");
  const coords = axes.map(k => Number(r.params?.[k]));
  if (coords.some((n, i) => typeof r.params?.[axes[i] ?? "ax"] !== "number" ||
      !Number.isFinite(n) || Math.abs(n) > 24))
    return rejection(r, "unsupported", "Invalid quay approach controls");
  const curve: AccessCurve = [
    { x: coords[0] ?? 0, z: coords[1] ?? 0 }, { x: coords[2] ?? 0, z: coords[3] ?? 0 },
    { x: coords[4] ?? 0, z: coords[5] ?? 0 }, { x: coords[6] ?? 0, z: coords[7] ?? 0 },
  ];
  const courses = accessCourses(curve);
  if (!courses.length) return rejection(r, "unsupported", "Quay approach failed gradient check");
  const positions: number[] = [], normals: number[] = [], indices: number[] = [];
  for (const [i, c] of courses.entries()) {
    // Top and each exposed skirt own normals. The boundary vertices
    // coincide at the two open kerbs, with no faces blocking the joins.
    positions.push(c.left.x, c.y, c.left.z, c.right.x, c.y, c.right.z,
      c.left.x, c.y, c.left.z, c.left.x, 0, c.left.z,
      c.right.x, 0, c.right.z, c.right.x, c.y, c.right.z);
    normals.push(0, 1, 0, 0, 1, 0, -c.side.x, 0, -c.side.z, -c.side.x, 0, -c.side.z,
      c.side.x, 0, c.side.z, c.side.x, 0, c.side.z);
    if (!i) continue;
    for (const k of [0, 2, 4]) {
      const a = (i - 1) * 6 + k, b = a + 6;
      if (!k) indices.push(a, b, a + 1, a + 1, b, b + 1);
      else indices.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const part = parseLocalId("quay-accessible-ramp", "/paving");
  return assetResult(r, "base.public-paving", accessParams({x:0,z:0}, curve), [{
    part, material: "paving", stock: "paving", color: [0.53, 0.52, 0.48],
    roughness: 0.87, metallic: 0, positions: new Float32Array(positions),
    normals: new Float32Array(normals), indices: new Uint16Array(indices),
    surfaces: [{ part, slot: part, firstIndex: 0, indexCount: indices.length }],
  }], 0, { x: 0, y: 0, z: 0 });
}
