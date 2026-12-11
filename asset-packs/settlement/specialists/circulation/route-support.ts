import { covers } from "@scenurgy/generation/routes/coverage";
import type { FacePatch } from "@scenurgy/generation/routes/coverage";
import { obstructs } from "@scenurgy/generation/routes/mesh";
import type { Face, Point } from "@scenurgy/generation/routes/mesh";
import { crossingRouteProfile as p } from "./route-contract";
import type { CrossingOwner, CrossingRouteRefusal } from "./route-contract";

/** @param low - Lower corner in local 0.5 mm ticks. @param high - Upper corner.
 * @returns The six continuous outward-wound rectangular faces of a solid *to be proved*,
 * not a generated proxy. Hidden caps must still exist in each submitted stream at a bearing.
 * Coplanar triangles may use either diagonal, duplicate vertices or distinct triangulations. */
function boundary(low: Point, high: Point): readonly FacePatch[] {
  return ([0, 1, 2] as const).flatMap((axis) => {
    const u = axis === 0 ? 2 : 0,
      v = axis === 1 ? 2 : 1;
    const patch = { normal: axis, u, v, u0: low[u], u1: high[u], v0: low[v], v1: high[v] } as const;
    return [
      { ...patch, sign: -1, plane: low[axis] },
      { ...patch, sign: 1, plane: high[axis] },
    ];
  });
}

/** @param faces - One validated owner/stream. @param owner - West road, bridge, or east road.
 * @param signal - Optional cooperative cutoff between bounded patches.
 * @returns The first unproved domain constraint, or no refusal. A hole is never plugged by
 * combining render with collision, one approach with the other, or asphalt with riverbank. */
export function surveyStructure(
  faces: readonly Face[],
  owner: CrossingOwner,
  signal?: AbortSignal,
): CrossingRouteRefusal | undefined {
  const x0 = owner === "west" ? p.westStart : owner === "deck" ? p.westJoint : p.eastJoint,
    x1 = owner === "west" ? p.westJoint : owner === "deck" ? p.eastJoint : p.eastEnd,
    half = owner === "deck" ? p.deckHalfWidth : p.clearHalfWidth;
  // Containment + coverage of both *closed* adjacent rectangles establishes exact butt joints:
  // even a complete high-quality road cannot hide a wrong bridge endpoint or a coplanar overlap.
  // This finite edition has no longitudinal overhangs beyond the joints. Fancier joints need
  // different admissible domains; refusal here is not an architectural ban on these bridges.
  if (faces.some((f) => f.min[0] < x0 || f.max[0] > x1)) return "WrongOwnerExtent";
  const top: FacePatch = {
    normal: 1,
    sign: 1,
    plane: 0,
    u: 0,
    v: 2,
    u0: x0,
    u1: x1,
    v0: -p.clearHalfWidth,
    v1: p.clearHalfWidth,
  };
  const support = covers(faces, top);
  if (support !== "Covered") return support === "Budget" ? "BudgetExceeded" : "MissingSupport";

  // A pier in the wet reach, even though another legal footing is present on each bank, is a
  // different physical recipe. EVERY triangle deeper than the lowest permitted span member
  // must stay inside a dry bearing, not just the faces that a builder labeled as abutments.
  if (
    owner === "deck" &&
    faces.some(
      (f) =>
        f.min[1] < p.wetStructureBottom &&
        (f.min[1] < p.bearingBottom ||
          f.min[2] < -half ||
          f.max[2] > half ||
          !(
            f.max[0] <= p.westJoint + p.bearingLength || f.min[0] >= p.eastJoint - p.bearingLength
          )),
    )
  )
    return "WetBearing";

  // Full-volume street/deck clearance, not a handful of rays or a centerline. The prisms
  // use a common inclusive X end, so zero-thickness barriers at either shared joint count.
  // The same global prism for all owners also detects rails/walls reaching into a neighbor.
  const air = {
    min: [p.westStart, 0, -p.clearHalfWidth] as const,
    max: [p.eastEnd, p.headroom, p.clearHalfWidth] as const,
    omitUpperX: false,
  };
  if (faces.some((face) => obstructs(face, air))) return "Obstruction";

  const shells = boundary(
    [x0, owner === "deck" ? p.deckBottom : p.pavementBottom, -half],
    [x1, 0, half],
  );
  const bearings =
    owner === "deck"
      ? [p.westJoint, p.eastJoint - p.bearingLength].flatMap((start) =>
          boundary([start, p.bearingBottom, -half], [start + p.bearingLength, p.deckBottom, half]),
        )
      : [];
  for (const side of [...shells, ...bearings]) {
    signal?.throwIfAborted();
    const proof = covers(faces, side);
    if (proof !== "Covered") return proof === "Budget" ? "BudgetExceeded" : "MissingStructure";
  }
  return undefined;
}
