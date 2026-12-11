import { surfaceCellMetres } from "@scenurgy/contracts";
import type { ContactRenderLayers } from "@scenurgy/generation";
import type { ProtectedRect } from "../../../infrastructure/ground-approach";
import { covers } from "@scenurgy/generation/routes/coverage";
import { obstructs, readFaces, respectsPatchHeight } from "@scenurgy/generation/routes/mesh";
import type { Face, HorizontalPatch, Point } from "@scenurgy/generation/routes/mesh";
import { contains, strip } from "./contract";
import type { AccessPassage, AccessProof, AccessSurvey } from "./contract";
import { measureMaterialBounds } from "./proof";
import { inspectSite, levelBearing } from "./survey";

/** @param rect - Footprint in frame millimetres. @param origin - Tile origin in half-mm ticks.
 * @returns Rectangle in the same exact local coordinates as the decoded land, water and contact faces. */
function localPatch(rect: ProtectedRect, origin: Point): HorizontalPatch {
  return {
    x0: 2 * rect.minXmm - origin[0],
    x1: 2 * rect.maxXmm - origin[0],
    z0: 2 * rect.minZmm - origin[2],
    z1: 2 * rect.maxZmm - origin[2],
  };
}

/** @param faces - One actual indexed layer. @param rect - Full horizontal patch in local ticks.
 * @param plane - Signed elevation in half-mm. @param sign - Upward finish or downward bearing.
 * @returns Independent coplanar triangle coverage, preserving the work limit. */
function coverage(faces: readonly Face[], rect: HorizontalPatch, plane: number, sign: 1 | -1) {
  return covers(faces, {
    normal: 1,
    sign,
    plane,
    u: 0,
    v: 2,
    u0: rect.x0,
    u1: rect.x1,
    v0: rect.z0,
    v1: rect.z1,
  });
}

/** @param passage - Authorized level, straight route. @param survey - Complete land/water inventory.
 * @param proof - Provider's proposed datum, clear strip and ground contact rectangles.
 * @param mesh - Actual independent material and contact buffers. @param signal - Attempt lifetime.
 * @returns Physically checked strip and water clearance, or a bounded refusal. Neither the provider
 * ID nor advertised effects enter the calculation. Individual construction integrity remains the
 * registered materializer's readback responsibility; this check proves the shared spatial contract. */
export function measurePassageSurface(
  passage: AccessPassage,
  survey: AccessSurvey,
  proof: AccessProof,
  mesh: ContactRenderLayers,
  signal?: AbortSignal,
): { readonly crossesWater: boolean } | "IncompleteSupportProof" | "BudgetExceeded" {
  const failed = "IncompleteSupportProof";
  const origin: Point = [
    survey.tile.cell.x * surfaceCellMetres * 2000,
    0,
    survey.tile.cell.z * surfaceCellMetres * 2000,
  ];
  const corridor = strip(passage, proof.clearWidthMm);
  const goodRect = (r: ProtectedRect) =>
    [r.minXmm, r.maxXmm, r.minZmm, r.maxZmm].every(Number.isSafeInteger) &&
    r.minXmm < r.maxXmm &&
    r.minZmm < r.maxZmm;
  if (proof.bearings.length > 8) return "BudgetExceeded";
  if (
    proof.groundPin !== survey.tile.samplerDigest ||
    proof.cell.x !== survey.tile.cell.x ||
    proof.cell.z !== survey.tile.cell.z ||
    proof.lengthMm !== passage.endXmm - passage.startXmm ||
    ![proof.floorMm, proof.groundMm, proof.minYmm, proof.maxYmm].every(Number.isSafeInteger) ||
    proof.floorMm < proof.groundMm ||
    !goodRect(corridor) ||
    !contains(proof.footprint, corridor) ||
    proof.bearings.length === 0
  )
    return failed;
  const bounds = measureMaterialBounds(mesh, proof.footprint);
  if (
    !bounds ||
    proof.frame !== passage.frame ||
    bounds.minYmm !== proof.minYmm ||
    bounds.maxYmm !== proof.maxYmm ||
    (passage.envelope?.minYmm !== undefined && bounds.minYmm < passage.envelope.minYmm) ||
    (passage.envelope?.maxYmm !== undefined && bounds.maxYmm > passage.envelope.maxYmm)
  )
    return failed;
  const site = inspectSite(passage, proof.footprint, survey, signal);
  if (site.kind !== "Surveyed") return site.kind === "BudgetExceeded" ? "BudgetExceeded" : failed;
  if (
    proof.waterFootprints.length !== site.waters.length ||
    !site.waters.every(({ wet }, i) => {
      const claimed = proof.waterFootprints[i];
      return claimed && contains(wet, claimed) && contains(claimed, wet);
    })
  )
    return failed;
  // Each claimed bearing must really sit on a dry, level patch of this tile. Require both
  // ends of the clear strip to have ground support; extra intermediate supports are legal.
  let start = false,
    end = false;
  for (const b of proof.bearings) {
    if (!goodRect(b) || !contains(proof.footprint, b)) return failed;
    const level = levelBearing(site, b);
    if (typeof level !== "number")
      return level.kind === "BudgetExceeded" ? "BudgetExceeded" : failed;
    if (level !== proof.groundMm) return failed;
    if (b.minZmm <= corridor.minZmm && b.maxZmm >= corridor.maxZmm) {
      start ||= b.minXmm <= passage.startXmm && b.maxXmm > passage.startXmm;
      end ||= b.maxXmm >= passage.endXmm && b.minXmm < passage.endXmm;
    }
  }
  if (!start || !end) return failed;
  const route = localPatch(corridor, origin),
    footprint = localPatch(proof.footprint, origin);
  const floor = proof.floorMm * 2;
  if (!site.faces.every((face) => respectsPatchHeight(face, route, floor, "atMost"))) return failed;
  let crossesWater = false;
  for (const stream of [mesh.geometry, mesh.collision]) {
    signal?.throwIfAborted();
    const faces = readFaces(stream, origin);
    if (typeof faces === "string") return faces === "BudgetExceeded" ? faces : failed;
    const covered = coverage(faces, route, floor, 1);
    if (covered !== "Covered") return covered === "Budget" ? "BudgetExceeded" : failed;
    if (
      faces.some((f) =>
        obstructs(f, {
          min: [route.x0, floor, route.z0],
          max: [route.x1, bounds.maxYmm * 2 + 1, route.z1],
          omitUpperX: false,
        }),
      )
    )
      return failed;
    for (const b of proof.bearings) {
      // A flat dry patch under a floating candidate provides no physical support. Find a
      // downward face at or below that datum covering the proposed bearing in this stream.
      const rect = localPatch(b, origin);
      // A detached upper slab and a different buried slab can cover the same XZ patch.
      // A downward surface strictly between floor and substrate exposes their air gap.
      if (
        faces.some(
          (face) =>
            face.normal[1] < 0 &&
            obstructs(face, {
              min: [rect.x0, proof.groundMm * 2, rect.z0],
              max: [rect.x1, floor, rect.z1],
              omitUpperX: false,
            }),
        )
      )
        return failed;
      const bottoms = new Set(
        faces
          .filter(
            (f) =>
              f.normal[1] < 0 &&
              f.min[1] === f.max[1] &&
              f.max[1] <= proof.groundMm * 2 &&
              f.max[0] > rect.x0 &&
              f.min[0] < rect.x1 &&
              f.max[2] > rect.z0 &&
              f.min[2] < rect.z1,
          )
          .map((f) => f.min[1]),
      );
      if (bottoms.size > 16) return "BudgetExceeded";
      let touchesGround = false;
      for (const y of bottoms) {
        const covered = coverage(faces, rect, y, -1);
        if (covered === "Budget") return "BudgetExceeded";
        if (covered === "Covered") {
          touchesGround = true;
          break;
        }
      }
      if (!touchesGround) return failed;
    }
    for (const { wet, faces: water } of site.waters) {
      const r = localPatch(wet, origin);
      const overlap = {
        x0: Math.max(r.x0, footprint.x0),
        x1: Math.min(r.x1, footprint.x1),
        z0: Math.max(r.z0, footprint.z0),
        z1: Math.min(r.z1, footprint.z1),
      };
      if (overlap.x0 > overlap.x1 || overlap.z0 > overlap.z1) continue;
      // Lowest vertex of any potentially overlapping solid face is a conservative lower
      // bound for its height over this patch. A deep footing outside the water cannot count.
      let underside = Infinity;
      for (const f of faces)
        if (
          f.max[0] >= overlap.x0 &&
          f.min[0] <= overlap.x1 &&
          f.max[2] >= overlap.z0 &&
          f.min[2] <= overlap.z1
        )
          underside = Math.min(underside, f.min[1]);
      if (
        !Number.isFinite(underside) ||
        !water.every((f) => respectsPatchHeight(f, overlap, underside, "below"))
      )
        return failed;
      crossesWater ||= r.x0 <= route.x1 && r.x1 >= route.x0 && r.z0 <= route.z1 && r.z1 >= route.z0;
    }
  }
  return { crossesWater };
}
