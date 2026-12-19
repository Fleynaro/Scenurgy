import { parseLocalId } from "@scenurgy/contracts";
import type { ResolveRequest, XZ } from "../../contracts";
import { assetResult, rejection } from "../../resolver/assets";
import { distance } from "../metric";

/** This programme is a footway, never a new carriageway or a vehicle spawn. */
export const boulevardFootLayout = "boulevard-foot-link";
export const boulevardHalfWidth = 0.68;
export type FootCurve = readonly [XZ, XZ, XZ, XZ];

const pins = ["ax", "az", "bx", "bz", "cx", "cz", "dx", "dz"] as const;
const steps = 60;

/** A single normal section of the native indexed walkway. */
interface Course {
  readonly at: XZ;
  readonly side: XZ;
  readonly left: XZ;
  readonly right: XZ;
  readonly fraction: number;
}

/** @param curve - Four metre-space stations in travel order.
 * @returns Transverse rows with no overlap through the inside of a bend.
 * The indexed stock and planner use the same rows at every detail level;
 * a separate render-only sampling decision could cross a private edge. */
export function footCourses(curve: FootCurve): readonly Course[] {
  const [a, b, c, d] = curve;
  const direction = (u: number, k: "x" | "z") => {
    const t = 1 - u;
    return (b[k] - a[k]) * t * t + 2 * (c[k] - b[k]) * t * u + (d[k] - c[k]) * u * u;
  };
  const coordinate = (u: number, k: "x" | "z") => {
    const t = 1 - u;
    return a[k] * t ** 3 + 3 * b[k] * t * t * u + 3 * c[k] * t * u * u + d[k] * u ** 3;
  };
  let length = 0;
  const sections: Array<Omit<Course, "fraction"> & { run: number }> = [];
  for (let i = 0; i <= steps; i++) {
    const u = i / steps, x = direction(u, "x"), z = direction(u, "z");
    const scale = Math.hypot(x, z);
    if (!Number.isFinite(scale) || scale < 0.01) return [];
    const at = { x: coordinate(u, "x"), z: coordinate(u, "z") };
    const side = { x: z / scale, z: -x / scale };
    const left = { x: at.x - side.x * boulevardHalfWidth, z: at.z - side.z * boulevardHalfWidth };
    const right = { x: at.x + side.x * boulevardHalfWidth, z: at.z + side.z * boulevardHalfWidth };
    const prev = sections.at(-1);
    if (prev) {
      const dx = at.x - prev.at.x, dz = at.z - prev.at.z;
      if ([left, right].some((p, j) => {
        const q = j ? prev.right : prev.left;
        return dx * (p.x - q.x) + dz * (p.z - q.z) < 0.00001;
      })) return [];
      length += Math.hypot(dx, dz);
    }
    sections.push({ at, side, left, right, run: length });
  }
  if (length < 3.5 || length > 20) return [];
  return sections.map(({ run, ...row }) => ({ ...row, fraction: run / length }));
}

/** @param origin - Stable occurrence anchor in world metres.
 * @param curve - Actual retained sockets and their approach tangents.
 * @param first - First walk contact relative to the surveyed common bed.
 * @param last - Last contact in the same frame.
 * @returns Primitive controls; stock contains no input or baked scene data. */
export function boulevardFootParams(origin: XZ, curve: FootCurve, first: number, last: number) {
  const data = curve.flatMap(p => [p.x - origin.x, p.z - origin.z]);
  return {
    layout: boulevardFootLayout, first, last,
    ...Object.fromEntries(pins.map((p, i) => [p, data[i] ?? 0])),
  };
}

/** @param r - Public walking reservation, after the district has certified both ends.
 * @returns Native hard pavers and two bearing lips. Ends are left open so the
 * touching sidewalk and public plaza are actually walkable at their seam. */
export function boulevardFootPaving(r: ResolveRequest) {
  const { first, last } = r.params ?? {};
  if (r.context?.region !== "russia" || (r.context.era ?? "modern") !== "modern" ||
      r.strictEra === "medieval" || typeof first !== "number" || typeof last !== "number" ||
      !Number.isFinite(first + last) || first < 0.08 || last < 0.08 || first > 0.28 || last > 0.28 ||
      Object.keys(r.params ?? {}).some(k => k !== "layout" && k !== "first" && k !== "last" &&
        !pins.some(p => p === k)))
    return rejection(r, "unsupported", "Invalid public boulevard foot link");
  const coords = pins.map(p => r.params?.[p]);
  if (coords.some(p => typeof p !== "number" || !Number.isFinite(p) || Math.abs(p) > 21))
    return rejection(r, "unsupported", "Invalid boulevard link station");
  const value = (i: number) => Number(coords[i]);
  const point = (i: number): XZ => ({ x: value(i), z: value(i + 1) });
  const curve: FootCurve = [point(0), point(2), point(4), point(6)];
  const rows = footCourses(curve);
  if (rows.length < 2 || Math.abs(first - last) / distance(curve[0],curve[3]) > 0.045)
    return rejection(r, "conflict", "A boulevard foot link cannot land at both walks");
  const p: number[] = [], n: number[] = [], ix: number[] = [];
  const top = (fraction: number) => first + (last - first) * fraction;
  for (const [i, q] of rows.entries()) {
    const h = top(q.fraction), l = q.left, v = q.right;
    // Independent normals prevent a lit kerb face from shading the paver.
    // The toe lies just inside the measured ground plane, not on a decal.
    p.push(l.x,h,l.z,v.x,h,v.z,l.x,h,l.z,l.x,-0.045,l.z,v.x,-0.045,v.z,v.x,h,v.z);
    n.push(0,1,0,0,1,0,-q.side.x,0,-q.side.z,-q.side.x,0,-q.side.z,q.side.x,0,q.side.z,q.side.x,0,q.side.z);
    if (!i) continue;
    for (const k of [0,2,4]) {
      const a = (i - 1) * 6 + k, b = a + 6;
      if (k === 0) ix.push(a,b,a+1,a+1,b,b+1);
      else ix.push(a,a+1,b,a+1,b+1,b);
    }
  }
  const part = parseLocalId("boulevard-footway", "/paving");
  return assetResult(r, "base.public-paving", boulevardFootParams({ x: 0, z: 0 },curve,first,last), [{
    part, material: "paving", stock: "paving", color: [0.54,0.535,0.50],
    roughness: 0.87, metallic: 0, positions: new Float32Array(p), normals: new Float32Array(n),
    indices: new Uint16Array(ix),
    surfaces: [{ part, slot: part, firstIndex: 0, indexCount: ix.length }],
  }], 0, { x: 0, y: 0, z: 0 });
}
