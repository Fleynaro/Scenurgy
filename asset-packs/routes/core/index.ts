/**
 * Local metres, Y up, right-handed (+X cross +Y = +Z).
 * Tuples are plain data so identical geometry can run off the UI thread.
 */
export type Point = readonly [number, number, number];
/**
 * One planar circular arc with an independent vertical profile. Splitting
 * compound curves into spans keeps ownership of each end plane explicit.
 */
export interface RoutePath {
  /** Start at the centre of the finished surface, not the bottom of a slab. */
  readonly origin?: Point;
  /** Degrees in plan. Zero follows +Z, positive turns towards +X. */
  readonly heading?: number;
  /** Horizontal arc length (m), not the chord or the sloping distance. */
  readonly length: number;
  /** Total signed change of heading in degrees. */
  readonly bend?: number;
  /** Signed change in Y in metres. */
  readonly rise?: number;
  /** Constant roll in degrees; positive lifts the right edge. */
  readonly bank?: number;
  /** 0 = constant grade, 1 = cubic, level landings. Intermediate values blend. */
  readonly easing?: number;
}
/** Orthonormal right-handed cross-section with +Z along the route. */
export interface RouteFrame {
  /** Datum of the section in the common asset frame. */ readonly center: Point;
  /** Normal to the section in direction of travel. */ readonly forward: Point;
  /** Unit span axis. */ readonly right: Point;
  /** Unit surface normal (includes pitch and bank). */ readonly up: Point;
}
/** A physical socket. Both forward AND right point out of the owner; up is preserved. */
export interface RoutePort extends RouteFrame {
  /** Stable socket address within one assembly. */ readonly id: string;
  /** Full width between the two edge witnesses (m). */ readonly width: number;
  /** Traversal contract, e.g. walk, road or rail; not an appearance. */ readonly surface: string;
  /** Extra cross-section invariants, e.g. gauge in m. Keys must agree exactly. */
  readonly profile?: Readonly<Record<string, number>>;
}
/** Physical acceptance or an actionable reason for refusing this candidate. */
export type RouteCheck = { readonly ok: true } | { readonly ok: false; readonly reason: string };
const rad = Math.PI / 180;
/** The mating plane tolerance is 0.1 mm. Local origins keep float32 accurate. */
export const joinTolerance = 1e-4;
const rejected = (reason: string): RouteCheck => ({ ok: false, reason });
const finite = (v: readonly number[]) => v.length === 3 && v.every(Number.isFinite);
/**
 * @param path - Continuous local arc.
 * @param halfWidth - Furthest lateral extent of this sweep, including furniture.
 * @returns A refusal before the inside rail acquires a zero/negative radius.
 * Circular spans sweeping a full turn are ambiguous; use two independent
 * arcs and explicitly close their sockets instead. This check is local;
 * other spans and the terrain require separate clearance checks.
 */
export function checkPath(path: RoutePath, halfWidth = 0): RouteCheck {
  const {
    origin = [0, 0, 0],
    length,
    heading = 0,
    bend = 0,
    rise = 0,
    bank = 0,
    easing = 0,
  } = path;
  if (
    !finite(origin) ||
    ![length, heading, bend, rise, bank, easing, halfWidth].every(Number.isFinite)
  )
    return rejected("Non-finite route dimensions");
  if (
    length <= 0 ||
    halfWidth < 0 ||
    Math.abs(bend) >= 360 ||
    Math.abs(bank) >= 90 ||
    easing < 0 ||
    easing > 1
  )
    return rejected("Invalid span, banking or easing");
  if (Math.abs(bend) * rad * halfWidth >= length)
    return rejected("Inside radius folds across centre of curvature");
  return { ok: true };
}
/** @param v - Vector. @param k - Multiplier. @returns Componentwise product. */
export const scale = (v: Point, k: number): Point => [k * v[0], k * v[1], k * v[2]];
/** @param a - Datum. @param v - Axis. @param k - Offset. @returns Displaced point. */
export const shift = (a: Point, v: Point, k = 1): Point => [
  a[0] + k * v[0],
  a[1] + k * v[1],
  a[2] + k * v[2],
];
/** @param a - Target. @param b - Origin. @returns Displacement. */
export const sub = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
/** @param a - First. @param b - Second. @returns Right-handed area vector. */
export const cross = (a: Point, b: Point): Point => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
/** @param a - First. @param b - Second. @returns Scalar projection on unit b. */
export const dot = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** @param a - Non-degenerate vector. @returns Unit direction with its original sign. */
export function unit(a: Point): Point {
  const length = Math.hypot(...a);
  if (!Number.isFinite(length) || length < 1e-12) throw new RangeError("Collapsed route axis");
  return scale(a, 1 / length);
}
/**
 * @param path - Local circular run in plan.
 * @param t - Fraction of horizontal arc length, closed interval [0,1].
 * @returns Exact cross-section, independent of tessellation or LOD.
 */
export function routeFrame(path: RoutePath, t: number): RouteFrame {
  const result = checkPath(path);
  if (!result.ok) throw new RangeError(result.reason);
  if (!(t >= 0 && t <= 1)) throw new RangeError("Station outside route");
  const {
    length,
    origin = [0, 0, 0],
    heading = 0,
    bend = 0,
    rise = 0,
    bank = 0,
    easing = 0,
  } = path;
  const start = heading * rad,
    turn = bend * rad * t,
    a = start + turn;
  // Integrate [sin(a), cos(a)] analytically using the midpoint chord.
  // sinc(theta/2) has a removable singularity; this representation avoids
  // the catastrophic subtraction cos(a0)-cos(a1) of a nearly straight road.
  const h = turn / 2,
    chord = length * t * (h === 0 ? 1 : Math.sin(h) / h);
  const center: Point = [
    origin[0] + chord * Math.sin(start + h),
    origin[1] + rise * t * (1 - easing + easing * t * (3 - 2 * t)),
    origin[2] + chord * Math.cos(start + h),
  ];
  // Differentiate the vertical profile with respect to horizontal metres,
  // then roll the *perpendicular* section about this true spatial tangent.
  const grade = (rise / length) * (1 - easing + 6 * easing * t * (1 - t));
  const forward = unit([Math.sin(a), grade, Math.cos(a)]);
  const transverse: Point = [Math.cos(a), 0, -Math.sin(a)];
  const right = shift(
    scale(transverse, Math.cos(bank * rad)),
    cross(forward, transverse),
    Math.sin(bank * rad),
  );
  return { center, forward, right, up: cross(forward, right) };
}
/**
 * @param frame - Sampled section.
 * @param right - Signed lateral offset (m).
 * @param up - Signed lift normal to the surface (m).
 * @returns Position on or above/below this section, including bank and slope.
 */
export const offset = (frame: RouteFrame, right: number, up = 0): Point =>
  shift(shift(frame.center, frame.right, right), frame.up, up);
/**
 * @param path - Local route segment.
 * @param end - Facing outward, not necessarily along travel.
 * @param width - Full section width in metres.
 * @param surface - Contract identity.
 * @param id - Optional local address.
 * @param profile - Additional dimension checks.
 * @returns Mating frame at finished surface elevation.
 */
export function routePort(
  path: RoutePath,
  end: "start" | "end",
  width: number,
  surface: string,
  id: string = end,
  profile?: Readonly<Record<string, number>>,
): RoutePort {
  const result = checkPath(path, width / 2);
  if (!result.ok) throw new RangeError(result.reason);
  const f = routeFrame(path, end === "start" ? 0 : 1);
  const sign = end === "start" ? -1 : 1;
  const port = {
    ...f,
    forward: scale(f.forward, sign),
    right: scale(f.right, sign),
    width,
    surface,
    id,
    ...(profile ? { profile } : {}),
  };
  if (!validPort(port)) throw new RangeError("Invalid route port");
  return port;
}
/** @param p - Candidate in local XYZ. @returns Whether a rigid pose exists. */
export function validPort(p: RoutePort): boolean {
  const axes = [p.forward, p.right, p.up];
  return (
    !!p.id &&
    !!p.surface &&
    Number.isFinite(p.width) &&
    p.width > 0 &&
    finite(p.center) &&
    Object.values(p.profile ?? {}).every(Number.isFinite) &&
    axes.every((axis) => finite(axis) && Math.abs(dot(axis, axis) - 1) < 1e-7) &&
    Math.abs(dot(p.right, p.up)) < 1e-7 &&
    Math.hypot(...sub(cross(p.right, p.up), p.forward)) < 1e-7
  );
}
/**
 * @param a - First outward socket.
 * @param b - Second outward socket already in the same coordinates.
 * @returns Direct match only. Check both corner witnesses in addition to the
 * centre: otherwise a small angle on a very wide deck opens a visible wedge.
 * Different sections need an explicit transition, never fuzzy auto-snapping.
 */
export function checkJoin(a: RoutePort, b: RoutePort): RouteCheck {
  if (!validPort(a) || !validPort(b)) return rejected("Invalid port frame or profile");
  if (a.surface !== b.surface) return rejected("Traversal surface mismatch");
  if (Math.abs(a.width - b.width) > joinTolerance) return rejected("Section width mismatch");
  if (Math.hypot(...shift(a.forward, b.forward)) > 1e-6 || Math.hypot(...sub(a.up, b.up)) > 1e-6)
    return rejected("Mating direction, grade or bank mismatch");
  for (const x of [0, -0.5, 0.5])
    if (Math.hypot(...sub(offset(a, x * a.width), offset(b, -x * b.width))) > joinTolerance)
      return rejected("Physical section gap");
  const dimensions = new Set([...Object.keys(a.profile ?? {}), ...Object.keys(b.profile ?? {})]);
  for (const key of dimensions) {
    const av = a.profile?.[key],
      bv = b.profile?.[key];
    if (av === undefined || bv === undefined || Math.abs(av - bv) > joinTolerance)
      return rejected("Section profile mismatch: " + key);
  }
  return { ok: true };
}
