import type { DurableId } from "@scenurgy/contracts";
import { covers } from "./coverage";
import { isClosedIndexedShell, readFaces } from "./mesh";
import type { Face, Point, RouteMesh } from "./mesh";
import { inspectRouteStrip } from "./strip";
import type { RouteStripRefusal } from "./strip";

export interface RampLayer {
  readonly frame: DurableId;
  readonly geometry: RouteMesh;
  readonly collision: RouteMesh;
}

export interface RampDemand {
  readonly frame: DurableId;
  /** Directed centre stations on the two supported landings, in frame-space millimetres. */
  readonly fromMm: Point;
  readonly toMm: Point;
  readonly widthMm: number;
  readonly headroomMm: number;
  /** Maximum vertical rise per 1,000 horizontal millimetres, for either direction. */
  readonly gradePermille: number;
}

export type RampVerification =
  | {
      readonly kind: "Verified";
      readonly direction: "from-to";
      readonly runMm: number;
      readonly riseMm: number;
    }
  | {
      readonly kind: "Rejected";
      readonly reason: "InvalidFrame" | "Profile" | "Grade" | "InvalidMesh" | RouteStripRefusal;
      readonly stream?: "geometry" | "collision";
    };

function gcd(a: number, b: number) {
  while (b !== 0) [a, b] = [b, a % b];
  return a;
}

/** Move only the vertical coordinate into exact affine coordinates. Keeping the run/rise
 * ratio reduced avoids dividing or rounding an original vertex. Projection in XZ does not
 * change; the existing upward-winding component remains the support-orientation oracle. */
function flatten(face: Face, altitude: (y: number, x: number, z: number) => number): Face {
  const [a, b, c] = face.points;
  const copy = ([x, y, z]: Point): Point => [x, altitude(y, x, z), z];
  const points = [copy(a), copy(b), copy(c)] as const;
  return {
    points,
    min: [face.min[0], Math.min(...points.map((p) => p[1])), face.min[2]],
    max: [face.max[0], Math.max(...points.map((p) => p[1])), face.max[2]],
    // No caller receives these projected normals. This query only tests the orientation
    // on normal axis 1, which has the very same XZ determinant before and after the shear.
    normal: [0, face.normal[1], 0],
  };
}

/**
 * Independently verify a cardinal piecewise-meshed planar ramp on both materializations.
 * Clearance follows the full inclined support plane. Owner-relative pitch numbers alone
 * cannot certify an open strip, and other supplied owners can obstruct it but not fill it.
 * The enclosing planner owns world-level authorization, exhaustive obstacle selection and
 * the two exact landing joins; this is not a dynamic driving or structural-load simulation.
 * @param road - Actual ramp geometry. @param obstacles - Other measured clearance owners.
 * @param demand - Required stations, width/headroom and maximum grade. @param signal - Cutoff.
 * @returns Exact directed grade and usable support evidence, or the failed local proof.
 */
function verifyPlanarRoad(
  grade: "level" | "ramp",
  road: RampLayer,
  obstacles: readonly RampLayer[],
  demand: RampDemand,
  signal?: AbortSignal,
): RampVerification {
  signal?.throwIfAborted();
  if (
    !demand.frame ||
    road.frame !== demand.frame ||
    obstacles.some((other) => other.frame !== demand.frame)
  )
    return { kind: "Rejected", reason: "InvalidFrame" };
  if (obstacles.length > 8) return { kind: "Rejected", reason: "BudgetExceeded" };
  const { fromMm: a, toMm: b } = demand;
  const axis = a[2] === b[2] && a[0] !== b[0] ? 0 : a[0] === b[0] && a[2] !== b[2] ? 2 : undefined;
  const across = axis === 0 ? 2 : 0;
  const mm = (value: number) => Number.isSafeInteger(value * 2) && Math.abs(value) <= 65_536_000;
  if (
    axis === undefined ||
    ![...a, ...b, demand.headroomMm].every(mm) ||
    !Number.isSafeInteger(demand.widthMm) ||
    demand.widthMm < 1 ||
    demand.widthMm > 64000 ||
    demand.headroomMm <= 0 ||
    demand.headroomMm > 64000 ||
    !Number.isSafeInteger(demand.gradePermille) ||
    demand.gradePermille < 1 ||
    demand.gradePermille > 1000
  )
    return { kind: "Rejected", reason: "Profile" };

  const signedRun = b[axis] - a[axis];
  const runMm = Math.abs(signedRun);
  const riseMm = b[1] - a[1];
  if (
    runMm > 128000 ||
    (grade === "ramp" ? !riseMm : !!riseMm) ||
    Math.abs(riseMm) * 1000 > runMm * demand.gradePermille
  )
    return { kind: "Rejected", reason: "Grade" };

  // Anchor within one tick of the midpoint so a long but bounded ramp fits the
  // signed decoder. Choose an integral *origin* even for odd half-mm runs; the
  // original endpoint ticks are not rounded.
  const origin: Point = [Math.floor(a[0] + b[0]), Math.floor(a[1] + b[1]), Math.floor(a[2] + b[2])];
  const [runTicks, riseTicks] = [2 * runMm, 2 * riseMm];
  const divisor = gcd(runTicks, Math.abs(riseTicks));
  const den = runTicks / divisor;
  const num = riseTicks / divisor;
  const start = 2 * a[axis] - origin[axis];
  const end = 2 * b[axis] - origin[axis];
  const min = Math.min(start, end);
  const max = Math.max(start, end);
  const y0 = 2 * a[1] - origin[1];
  const sign = signedRun < 0 ? -1 : 1;
  const altitude = (y: number, x: number, z: number) =>
    den * (y - y0) - num * sign * ((axis === 0 ? x : z) - start);
  const top = 2 * demand.headroomMm * den;
  const half = demand.widthMm;
  for (const stream of ["geometry", "collision"] as const) {
    signal?.throwIfAborted();
    const sources: (readonly Face[])[] = [];
    let totalFaces = 0;
    for (const [index, owner] of [road, ...obstacles].entries()) {
      signal?.throwIfAborted();
      const faces = readFaces(owner[stream], origin, index === 0 ? "local" : "road-clearance");
      if (typeof faces === "string") return { kind: "Rejected", reason: faces, stream };
      totalFaces += faces.length;
      if (totalFaces > 16384) return { kind: "Rejected", reason: "BudgetExceeded", stream };
      sources.push(faces);
    }
    const projectedOwners = new Map(
      sources.map((faces, i) => [String(i), faces.map((face) => flatten(face, altitude))]),
    );
    const reason = inspectRouteStrip(projectedOwners, {
      support: {
        owner: "0",
        patch: {
          normal: 1,
          sign: 1,
          plane: 0,
          u: axis,
          v: across,
          u0: min,
          u1: max,
          v0: -half,
          v1: half,
        },
      },
      clearance: {
        min: axis === 0 ? [min, 0, -half] : [-half, 0, min],
        max: axis === 0 ? [max, top, half] : [half, top, max],
        alongAxis: axis,
        omitUpperX: false,
      },
    });
    if (reason) return { kind: "Rejected", reason, stream };
  }
  return { kind: "Verified", direction: "from-to", runMm, riseMm };
}

/** The public ramp contract still requires a real elevation change. */
export function verifyPlanarRoadRamp(
  road: RampLayer,
  obstacles: readonly RampLayer[],
  demand: RampDemand,
  signal?: AbortSignal,
): RampVerification {
  return verifyPlanarRoad("ramp", road, obstacles, demand, signal);
}

/** Prove a bounded level lane using the same exact support and clearance model. */
export function verifyLevelRoad(
  road: RampLayer,
  obstacles: readonly RampLayer[],
  demand: Omit<RampDemand, "gradePermille">,
  signal?: AbortSignal,
): RampVerification {
  return verifyPlanarRoad("level", road, obstacles, { ...demand, gradePermille: 1 }, signal);
}

/** Exact vertical section shared by two differently pitched slab bodies. */
export interface GradeSlabMouth {
  /** Shared frame-space centre of the upper rim, in millimetres. */
  readonly atMm: Point;
  /** Axis normal to the cap; outward points from the old slab into the new slab. */
  readonly axis: 0 | 2;
  readonly outward: -1 | 1;
  readonly widthMm: number;
  /** Vertical depth of both cap faces, independent of either slope. */
  readonly depthMm: number;
}

/** Prove a physical butt joint instead of pretending that two different tangent
 * frames are one rigid mated socket. The parent must separately verify grade,
 * running surfaces and travel clearance, including the external support.
 * @param before - Independently built closed body ending at the cap.
 * @param after - Independently built closed body beginning at the cap.
 * @param mouth - Exact common cut in the immutable frame of the two bodies.
 * @param signal - Optional cancellation fence. @returns Whether both full-width
 * render and contact walls meet at one cut, without open seams or overlap. */
export function verifyGradeSlabMouth(
  before: RampLayer,
  after: RampLayer,
  mouth: GradeSlabMouth,
  signal?: AbortSignal,
) {
  const { atMm, axis, outward, widthMm, depthMm } = mouth;
  if (
    !before.frame ||
    before.frame !== after.frame ||
    (axis !== 0 && axis !== 2) ||
    (outward !== -1 && outward !== 1) ||
    ![...atMm, depthMm].every((n) => Number.isSafeInteger(n * 2) && Math.abs(n) <= 64_000) ||
    !Number.isSafeInteger(widthMm) ||
    widthMm <= 0 ||
    widthMm > 16_000 ||
    depthMm <= 0 ||
    depthMm > 4000
  )
    return false;
  const origin: Point = [2 * atMm[0], 2 * atMm[1], 2 * atMm[2]];
  const side = axis === 0 ? 2 : 0;
  const inward = outward === 1 ? -1 : 1;
  for (const stream of ["geometry", "collision"] as const) {
    for (const [owner, sign] of [
      [before, outward],
      [after, inward],
    ] as const) {
      signal?.throwIfAborted();
      const faces = readFaces(owner[stream], origin);
      if (typeof faces === "string" || !isClosedIndexedShell(faces)) return false;
      const cap = [];
      for (const face of faces) {
        // Before and after may touch at the common cap only. A normal-depth
        // ramp's protruding underside is therefore a refusal, not clipping.
        if ((sign === 1 ? face.max[axis] : -face.min[axis]) > 0) return false;
        if (face.min[axis] || face.max[axis]) continue;
        if (
          face.min[1] < -2 * depthMm ||
          face.max[1] > 0 ||
          face.min[side] < -widthMm ||
          face.max[side] > widthMm
        )
          return false;
        cap.push(face);
      }
      if (
        covers(cap, {
          normal: axis,
          sign,
          plane: 0,
          u: side,
          v: 1,
          u0: -widthMm,
          u1: widthMm,
          v0: -2 * depthMm,
          v1: 0,
        }) !== "Covered"
      )
        return false;
    }
  }
  return true;
}
