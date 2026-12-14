import { ContractFault } from "@scenurgy/contracts";
import type { RequestShape, Vec2, Vec3 } from "@scenurgy/contracts";
import type { LocalPose } from "@scenurgy/asset-sdk";

/** The SDK path is planar, in metres, in the common train frame. Vertex
 * order is nose to tail. No rescaling to fit a short path is permitted. */
export type RailPath = Extract<RequestShape, { vertices: readonly Vec2[] }> & {
  readonly kind: "path";
};

/** One rigid body between two end planes. */
export interface Stock {
  /** Buffer beam to buffer beam, excluding the coupler gap (metres). */
  readonly length: number;
  /** Maximum transverse envelope used by the curve clearance test (metres). */
  readonly width: number;
  /** Positive half distance between the outermost truck pivots (metres). */
  readonly pivot: number;
  /** Number of truck pivots distributed over the chord. */
  readonly bogies: number;
  /** Distance from first to last axle on one truck (metres). */
  readonly wheelbase: number;
  /** Turn the vehicle end for end without changing the direction of traversal. */
  readonly reverse: boolean;
}

/** A proper rotation followed by translation. No reflection of faces or normals. */
export interface Frame {
  /** XYZ metres at the rail plane. */
  readonly origin: Vec3;
  /** Right-handed radians around +Y from +Z towards +X. */
  readonly yaw: number;
}
/** Rigid body frame plus swivels in body axes. */
export interface Placement extends Frame {
  /** Arclength at the first pivot in direction of traversal. */
  readonly station: number;
  /** Car-local centres and rotation angles, sorted from physical front to back. */
  readonly trucks: readonly Frame[];
}

/** @param yaw - Right-handed angle. @param v - Direction or offset.
 * @returns Rotation without translation, also valid for normals. */
export function rotate(yaw: number, [x, y, z]: Vec3): Vec3 {
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  return [c * x + s * z, y, c * z - s * x];
}
/** @param f - Local frame. @param p - Point in that frame. @returns Parent position. */
export function place(f: Frame, p: Vec3): Vec3 {
  const [x, y, z] = rotate(f.yaw, p);
  return [x + f.origin[0], y + f.origin[1], z + f.origin[2]];
}
/** @param f - Source frame. @param p - Parent point. @returns Local position.
 * Inverting an orthonormal rotation only requires changing the sign. */
export function local(f: Frame, p: Vec3): Vec3 {
  return rotate(-f.yaw, [p[0] - f.origin[0], p[1] - f.origin[1], p[2] - f.origin[2]]);
}
/** @param f - Frame relative to its parent. @returns SDK pose (XYZW quaternion). */
export function pose(f: Frame): LocalPose {
  return { position: f.origin, rotation: [0, Math.sin(f.yaw / 2), 0, Math.cos(f.yaw / 2)] };
}
/** @param message - Geometric condition that cannot be met. @returns Never.
 * A folded path is not a request to crush, crop or silently drop the last car. */
function invalid(message: string): never {
  throw new ContractFault("InvalidRequirement", "/trains/path", message);
}
/** @param a - First point. @param b - Second. @returns Horizontal chord length. */
const distance = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[2] - b[2]);
/** @param a - Leading pivot. @param b - Trailing pivot. @returns Forward heading. */
const heading = (a: Vec3, b: Vec3) => Math.atan2(a[0] - b[0], a[2] - b[2]);

/** @param path - Existing request shape in asset-local metres.
 * @returns Bounded arclength lookup. Binary search prevents long survey
 * polylines from multiplying every pivot solve by the number of vertices. */
function stations(path: unknown) {
  if (
    !path ||
    typeof path !== "object" ||
    !("kind" in path) ||
    !("vertices" in path) ||
    path.kind !== "path" ||
    !Array.isArray(path.vertices) ||
    path.vertices.length < 2 ||
    path.vertices.length > 4096
  )
    invalid("Provide 2 to 4096 path vertices");
  const chain: { x: number; z: number; s: number }[] = [];
  for (const point of path.vertices as unknown[]) {
    if (!Array.isArray(point) || point.length !== 2 || !point.every(Number.isFinite))
      invalid("Expected finite XZ metres");
    const [x, z] = point as readonly number[] as Vec2,
      prev = chain.at(-1);
    // Very large map coordinates belong in the parent frame. At 10 km a
    // Float32 upload still resolves millimetre-scale panel separations.
    if (Math.max(Math.abs(x), Math.abs(z)) > 10000) invalid("Rebase the path into a local frame");
    const span = prev ? Math.hypot(x - prev.x, z - prev.z) : 0;
    if (prev && span < 1e-5) invalid("Repeated path vertex");
    chain.push({ x, z, s: (prev?.s ?? 0) + span });
  }
  const end = chain.at(-1)?.s ?? 0;
  /** @param s - Metres from the first vertex. @returns A point on the survey.
   * Only the bisection bracket and tangent probes may clamp at the endpoints. */
  function point(s: number): Vec3 {
    let lo = 0,
      hi = chain.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >>> 1;
      if ((chain[mid]?.s ?? Infinity) <= s) lo = mid;
      else hi = mid;
    }
    const a = chain[lo],
      b = chain[hi];
    if (!a || !b) invalid("Missing path interval");
    const u = Math.max(0, Math.min(1, (s - a.s) / (b.s - a.s)));
    return [a.x + (b.x - a.x) * u, 0, a.z + (b.z - a.z) * u];
  }
  return { point, end };
}

/** @param path - From leading end toward the last car. @param stock - Ordered rigid bodies.
 * @param gap - Minimum clear space between adjacent end planes in metres.
 * @returns Consistent frames. Curvature lengthens the travelled arc relative
 * to the rigid pivot span. The train cannot swivel about a single centre
 * tangent without lifting both pivots off the track. */
export function followTrack(path: RailPath, stock: readonly Stock[], gap: number): Placement[] {
  if (!Number.isFinite(gap) || gap < 0 || !stock.length || stock.length > 64)
    invalid("Invalid gap or consist count");
  const { point, end } = stations(path);
  const result: Placement[] = [];
  let cursor = 0;
  for (const [index, d] of stock.entries()) {
    const overhang = d.length / 2 - d.pivot;
    if (
      ![d.length, d.width, d.pivot, d.wheelbase].every(Number.isFinite) ||
      d.pivot <= 0 ||
      d.width <= 0 ||
      d.wheelbase < 0 ||
      overhang < d.wheelbase / 2 ||
      !Number.isInteger(d.bogies) ||
      d.bogies < 2 ||
      d.bogies > 4
    )
      invalid("Impossible wheel envelope");
    const prev = result.at(-1),
      previous = stock[index - 1];
    let station = cursor + overhang;
    // On a bend the inside corners approach one another. Use a separating
    // plane perpendicular to the bisector and advance by the missing clearance.
    // No dependence on whether a car is reversed, nor on its stock family.
    for (let attempt = 0; ; attempt++) {
      if (attempt >= 10) invalid("No end clearance on this bend");
      const a = point(station),
        span = 2 * d.pivot;
      let low = station + span,
        high = Math.min(end, station + span * 1.12);
      // The 12% chord slack bounds the curvature we try to solve. A fold
      // beyond it cannot be treated as an ordinary short-radius turnout.
      if (distance(a, point(high)) < span - 1e-7)
        invalid("Track too short or too sharply folded for this wheelbase");
      if (Math.abs(distance(a, point(low)) - span) < 1e-8) high = low;
      // At most 30 bisections over a few metres gives sub-micron precision.
      for (let i = 0; i < 30 && high - low > 1e-8; i++) {
        const mid = (low + high) / 2;
        if (distance(a, point(mid)) < span) low = mid;
        else high = mid;
      }
      const b = point(high),
        yaw = heading(a, b),
        sign = d.reverse ? -1 : 1;
      const frame: Frame = {
        origin: [(a[0] + b[0]) / 2, 0, (a[2] + b[2]) / 2],
        yaw: yaw + (d.reverse ? Math.PI : 0),
      };
      if (prev && previous) {
        const oldYaw = prev.yaw - (previous.reverse ? Math.PI : 0);
        const turn = Math.atan2(Math.sin(yaw - oldYaw), Math.cos(yaw - oldYaw));
        if (Math.abs(turn) > Math.PI / 3) invalid("Joint yaw exceeds 60 degrees");
        const oldEnd = place(prev, [0, 0, ((previous.reverse ? 1 : -1) * previous.length) / 2]);
        const nose = place(frame, [0, 0, (sign * d.length) / 2]);
        const bisector: Frame = { origin: nose, yaw: oldYaw + turn / 2 };
        const [, , clear] = local(bisector, oldEnd);
        const inside = ((d.width + previous.width) * Math.abs(Math.sin(turn / 2))) / 2;
        if (clear - inside < gap - 1e-5) {
          station += gap + inside - clear;
          continue;
        }
      }
      cursor = high + overhang;
      if (cursor > end + 1e-6) invalid("Track ends before the rear beam");
      const trucks: Frame[] = [];
      for (let i = 0; i < d.bogies; i++) {
        const u = (d.reverse ? d.bogies - 1 - i : i) / (d.bogies - 1);
        const s = station + u * (high - station);
        // Use the mean direction across the axle span. A single axle gets
        // a short symmetric probe to avoid choosing a side at a survey knot.
        const half = Math.max(0.08, d.wheelbase / 2);
        const turn = heading(point(s - half), point(s + half)) - yaw;
        const pivot = local(frame, point(s));
        if (Math.abs(pivot[0]) > d.width * 0.21 || Math.cos(turn) < 0.82)
          invalid("Truck cannot follow the body on this bend");
        trucks.push({ origin: pivot, yaw: Math.atan2(Math.sin(turn), Math.cos(turn)) });
      }
      result.push({ ...frame, station, trucks });
      cursor += gap;
      break;
    }
  }
  // The adjacent end test cannot see a loop crossing its own tail.
  // Separating-axis theorem for two rectangles needs only their four axes.
  for (const [i, a] of result.entries())
    for (let j = 0; j < i - 1; j++) {
      const b = result[j],
        da = stock[i],
        db = stock[j];
      if (!b || !da || !db) invalid("Missing stock");
      if (distance(a.origin, b.origin) > (da.length + db.length + da.width + db.width) / 2)
        continue;
      const separate = [a.yaw, b.yaw, a.yaw + Math.PI / 2, b.yaw + Math.PI / 2].some((axis) => {
        const radius = (f: Frame, d: Stock) =>
          (Math.abs(Math.cos(axis - f.yaw)) * d.length +
            Math.abs(Math.sin(axis - f.yaw)) * d.width) /
          2;
        return (
          Math.abs(local({ origin: a.origin, yaw: axis }, b.origin)[2]) >=
          radius(a, da) + radius(b, db)
        );
      });
      if (!separate) invalid("Non-adjacent cars overlap on this path");
    }
  return result;
}
