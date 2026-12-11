import { isSurfaceCell, surfaceCellMetres } from "@scenurgy/contracts";
import { covers, maxCoverFaces } from "@scenurgy/generation/routes/coverage";
import { meshLimits, readFaces } from "@scenurgy/generation/routes/mesh";
import type { Face, Point } from "@scenurgy/generation/routes/mesh";
import { crossingRouteProfile as p } from "./route-contract";
import type { CrossingRouteInput, CrossingRouteRefusal } from "./route-contract";

/** Stale materializations can omit the water, address or footprint even though a complete
 * producer has non-optional fields. Refuse incomplete data before reading any buffers. */
type Water = CrossingRouteInput["water"];
interface WaterJoin {
  readonly anchor: CrossingRouteInput["anchor"];
  readonly water?: Omit<Water, "cell"> & Partial<Pick<Water, "cell">>;
  readonly wet?: CrossingRouteInput["wet"];
}

/** @param face - An actual, validated, upward water triangle.
 * @returns Its projection on the local horizontal plane for planar coverage. Reusing the
 * positive area from the original cross product avoids treating a vertical face as water. */
function projected(face: Face): Face {
  const flat = (v: Point): Point => [v[0], 0, v[2]],
    [a, b, c] = face.points;
  return {
    points: [flat(a), flat(b), flat(c)],
    min: flat(face.min),
    max: flat(face.max),
    normal: [0, face.normal[1], 0],
  };
}

/** @param input - The *same* water/verified footprint pair used in the ground survey.
 * @param origin - Structures' frame anchor in half-mm ticks; river X/Z, unlike its Y, are cell-local.
 * @returns Measured water width in metres, or a conservative refusal. This is a join, not proof
 * of bank cover, depth, downstream passive flow or any water outside this reach. */
export function surveyCrossedWater(input: WaterJoin, origin: Point): number | CrossingRouteRefusal {
  const { water, wet } = input,
    ticks = meshLimits.ticksPerMetre;
  if (!water || water.frame !== input.anchor.frame || !water.cell || !isSurfaceCell(water.cell))
    return "InvalidFrame";
  if (!wet || ![wet.minXmm, wet.maxXmm, wet.minZmm, wet.maxZmm].every(Number.isSafeInteger))
    return "WetFootprint";
  const x0 = 2 * wet.minXmm - origin[0],
    x1 = 2 * wet.maxXmm - origin[0],
    z0 = 2 * wet.minZmm - origin[2],
    z1 = 2 * wet.maxZmm - origin[2];
  // Positive open wet span, with both edges strictly clear of the ENTIRE closed bearing and
  // crossing both shoulders. Grazing a bank at one corner or reaching the end of the finite
  // river strip is not the bank-to-bank relationship submitted for this cardinal reference.
  if (!(x0 < x1 && z0 < -p.deckHalfWidth && z1 > p.deckHalfWidth)) return "WetFootprint";
  if (x0 <= p.westJoint + p.bearingLength || x1 >= p.eastJoint - p.bearingLength)
    return "WetBearing";
  const faces = readFaces(water, [
    origin[0] - water.cell.x * surfaceCellMetres * ticks,
    origin[1],
    origin[2] - water.cell.z * surfaceCellMetres * ticks,
  ]);
  if (typeof faces === "string") return faces;
  // Check before allocating any second face array. The stricter cap is part of this edition's
  // proof budget, not a statement that a more detailed river would be physically impossible.
  if (faces.length > maxCoverFaces) return "BudgetExceeded";
  if (
    faces.some(
      (f) => f.normal[1] <= 0 || f.min[0] < x0 || f.max[0] > x1 || f.min[2] < z0 || f.max[2] > z1,
    )
  )
    return "WetFootprint";
  const cover = covers(faces.map(projected), {
    normal: 1,
    sign: 1,
    plane: 0,
    u: 0,
    v: 2,
    u0: x0,
    u1: x1,
    v0: z0,
    v1: z1,
  });
  if (cover !== "Covered") return cover === "Budget" ? "BudgetExceeded" : "WetFootprint";
  // The maximum height of a linear triangle is a vertex height. A whole-face upper bound may
  // decline a steep reach near the ends, but it cannot silently accept water touching a beam.
  // Dry supports may descend below this limit because their *closed* projections are disjoint.
  if (
    faces.some(
      (f) =>
        f.max[2] >= -p.deckHalfWidth &&
        f.min[2] <= p.deckHalfWidth &&
        f.max[1] >= p.wetStructureBottom,
    )
  )
    return "WaterClearance";
  return (x1 - x0) / ticks;
}
