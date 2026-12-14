import {
  ContractFault,
  isSurfaceCell,
  parseDurableId,
  surfaceCellMetres,
  surfaceGridVersion,
} from "@scenurgy/contracts";
import type { SurfaceCell } from "@scenurgy/contracts";
import { terrainMeshVersion, verifyRiverReach } from "@scenurgy/nature-pack";
import type { RiverFootprint, RiverReachRequest } from "@scenurgy/nature-pack";
import type { ProtectedRect } from "../../../infrastructure/ground-approach";
import { covers } from "@scenurgy/generation/routes/coverage";
import { readFaces, respectsPatchHeight } from "@scenurgy/generation/routes/mesh";
import type { Face, HorizontalPatch, Point } from "@scenurgy/generation/routes/mesh";
import { contains, refuse } from "./contract";
import type { AccessPassage, AccessRefusal, AccessSurvey } from "./contract";

/** All horizontal geometry reads stay in tile-local half-mm. Only the outward-facing proof uses
 * signed frame millimetres. Moving a request must move the cell basis, not its source buffers. */
interface Site {
  readonly kind: "Surveyed";
  readonly faces: readonly Face[];
  readonly originXmm: number;
  readonly originZmm: number;
  readonly waters: readonly { readonly wet: RiverFootprint; readonly faces: readonly Face[] }[];
}
const tileMm = surfaceCellMetres * 1000;

/** Typed complete callers supply this information, but a detached or stale survey may no longer
 * have it. Keep absence distinct from an empty complete inventory; never turn a missing pin or
 * cell into an implied origin. Runtime narrowing here does not weaken the public request type. */
type SurveyIngress = Omit<Partial<AccessSurvey>, "waterComplete"> & {
  readonly waterComplete?: unknown;
};
type WaterEntry = AccessSurvey["waters"][number];
const addressed = (cell: SurfaceCell | null | undefined): boolean =>
  cell != null && isSurfaceCell(cell);
const installedTerrain = (tile: { readonly version?: string; readonly grid?: string }): boolean =>
  tile.version === terrainMeshVersion && tile.grid === surfaceGridVersion;

/** @param request - Possibly incomplete detached hydrology input. @returns Whether its ordered
 * station inventory is present. Exact contents are independently checked by the pack verifier. */
function hasGuide(request: Partial<RiverReachRequest> | undefined): boolean {
  return Array.isArray(request?.profile?.stations);
}

/** @param entry - A potentially missing inventory entry, never treated as an empty watercourse.
 * @returns Whether the required streams, address, bounds and guide exist for actual readback. */
function hasWaterEntry(entry: Partial<WaterEntry> | null | undefined): entry is WaterEntry {
  const mesh = entry?.mesh;
  return Boolean(
    mesh &&
      entry.wet &&
      hasGuide(entry.request) &&
      mesh.normals instanceof Float32Array &&
      mesh.indices instanceof Uint16Array &&
      addressed(mesh.cell),
  );
}

/** @param r - Closed, signed frame-space footprint in mm. @param site - Address of this terrain.
 * @returns The exact same half-mm coordinate system as readFaces; no Float32 pose snapping. */
const local = (r: ProtectedRect, site: Pick<Site, "originXmm" | "originZmm">): HorizontalPatch => ({
  x0: 2 * (r.minXmm - site.originXmm),
  x1: 2 * (r.maxXmm - site.originXmm),
  z0: 2 * (r.minZmm - site.originZmm),
  z1: 2 * (r.maxZmm - site.originZmm),
});

/** @param f - Actual upward surface triangle.
 * @returns Its XZ projection; coverage works even where the terrain falls away under a deck. */
function project(f: Face): Face {
  const flatten = (v: Point): Point => [v[0], 0, v[2]];
  const [a, b, c] = f.points;
  return {
    points: [flatten(a), flatten(b), flatten(c)],
    min: flatten(f.min),
    max: flatten(f.max),
    normal: [0, f.normal[1], 0],
  };
}

/** @param faces - Surveyed faces on one terrain or one water body. @param p - Tile-local XZ request.
 * @param h - One exact elevation in half-mm ticks, zero for projected coverage.
 * @returns Full triangle-union coverage, a real hole, or an explicit work bound. */
function covered(faces: readonly Face[], p: HorizontalPatch, h: number) {
  return covers(faces, {
    normal: 1,
    sign: 1,
    plane: h,
    u: 0,
    v: 2,
    u0: p.x0,
    u1: p.x1,
    v0: p.z0,
    v1: p.z1,
  });
}

/** @param a - First measured/granted rectangle. @param b - Second one in the exact same frame.
 * @returns True even on boundary or corner contact: a touching footing is not a dry footing. */
function touch(a: ProtectedRect, b: ProtectedRect): boolean {
  return (
    a.maxXmm >= b.minXmm && b.maxXmm >= a.minXmm && a.maxZmm >= b.minZmm && b.maxZmm >= a.minZmm
  );
}

/** @param p - Requested frame and endpoints. @param footprint - Entire candidate, including shoulders.
 * @param survey - Authoritative scoped inventory and actual indexed surface. @param signal - Optional abort.
 * @returns Complete ground coverage of this footprint plus independently verified water, never an
 * empty invented landscape. Malformed evidence and bounds spent on a detailed tile remain unknown. */
export function inspectSite(
  p: AccessPassage,
  footprint: ProtectedRect,
  survey: SurveyIngress | undefined,
  signal?: AbortSignal,
): Site | AccessRefusal {
  signal?.throwIfAborted();
  if (
    !p.frame ||
    ![p.startXmm, p.endXmm, p.centerZmm, p.minWidthMm].every(Number.isSafeInteger) ||
    !(p.startXmm < p.endXmm && p.minWidthMm > 0)
  )
    return refuse("Unknown", "RequestShape");
  try {
    parseDurableId(p.frame, "/access/frame");
  } catch (error) {
    if (error instanceof ContractFault) return refuse("Unknown", "Frame");
    throw error;
  }
  const tile = survey?.tile;
  if (!tile || tile.frame !== p.frame || !addressed(tile.cell)) return refuse("Unknown", "Frame");
  if (p.envelope && !contains(p.envelope, footprint))
    return refuse("Rejected", "ConstructionEnvelope");
  const originXmm = tile.cell.x * tileMm,
    originZmm = tile.cell.z * tileMm;
  if (
    !contains(
      {
        minXmm: originXmm,
        maxXmm: originXmm + tileMm,
        minZmm: originZmm,
        maxZmm: originZmm + tileMm,
      },
      footprint,
    )
  )
    return refuse("Unknown", "GroundCoverage");
  if (!installedTerrain(tile) || !/^[0-9a-f]{64}$/u.test(tile.samplerDigest))
    return refuse("Unknown", "GroundMesh");
  if (survey.waterComplete !== true || !Array.isArray(survey.waters))
    return refuse("Unknown", "WaterInventory");
  if (survey.waters.length > 8) return refuse("BudgetExceeded", "WaterInventory");
  const faces = readFaces(tile.geometry, [0, 0, 0]);
  if (typeof faces === "string")
    return refuse(faces === "BudgetExceeded" ? "BudgetExceeded" : "Unknown", "GroundMesh");
  // In this finite height-field contract a downward/vertical terrain triangle, even beside the
  // passage, invalidates the advertised surface. Do not read a rock wall as a second ground sheet.
  if (
    faces.some(
      (f) =>
        f.normal[1] <= 0 ||
        f.min[0] < 0 ||
        f.max[0] > 2 * tileMm ||
        f.min[2] < 0 ||
        f.max[2] > 2 * tileMm,
    )
  )
    return refuse("Unknown", "GroundMesh");
  const coverage = covered(faces.map(project), local(footprint, { originXmm, originZmm }), 0);
  if (coverage !== "Covered")
    return refuse(coverage === "Budget" ? "BudgetExceeded" : "Unknown", "GroundCoverage");

  const waters: { wet: RiverFootprint; faces: readonly Face[] }[] = [];
  const inventory: readonly (Partial<WaterEntry> | undefined)[] = survey.waters;
  for (const entry of inventory) {
    if (!hasWaterEntry(entry) || !(tile.geometry.indices instanceof Uint16Array))
      return refuse("Unknown", "WaterEvidence");
    signal?.throwIfAborted();
    const { mesh, wet, request } = entry;
    if (request.profile.stations.length > 32) return refuse("BudgetExceeded", "WaterEvidence");
    if (request.profile.stations.some((s: unknown) => s === null || typeof s !== "object"))
      return refuse("Unknown", "WaterEvidence");
    const waterFaces = readFaces(mesh, [0, 0, 0]);
    if (typeof waterFaces === "string")
      return refuse(
        waterFaces === "BudgetExceeded" ? "BudgetExceeded" : "Unknown",
        "WaterEvidence",
      );
    // Rebuild the bank view from the exact same arrays just measured, not from a parallel sampler
    // or the bounds submitted with the water. Hydrology also verifies contact/coverage and identity.
    const bank = {
      frame: tile.frame,
      cell: tile.cell,
      samplerDigest: tile.samplerDigest,
      positions: tile.geometry.positions,
      indices: tile.geometry.indices,
    };
    try {
      const actual = verifyRiverReach(bank, request, mesh, {
        maxStations: 32,
        maxBankTriangles: 2048,
      });
      if (actual.kind !== "Verified")
        return refuse(
          actual.kind === "BudgetExceeded" ? "BudgetExceeded" : "Unknown",
          "WaterEvidence",
        );
      const w = actual.footprint;
      if (
        w.minXmm !== wet.minXmm ||
        w.maxXmm !== wet.maxXmm ||
        w.minZmm !== wet.minZmm ||
        w.maxZmm !== wet.maxZmm
      )
        return refuse("Unknown", "WaterEvidence");
      waters.push({ wet: w, faces: waterFaces });
    } catch (error) {
      // A malformed detached *input* to hydrology cannot attest that a dry site exists. Do not
      // turn cancellation, bugs, or unexpected internal failures into a rejected alternative.
      if (error instanceof ContractFault) return refuse("Unknown", "WaterEvidence");
      throw error;
    }
  }
  return { kind: "Surveyed", faces, originXmm, originZmm, waters };
}

/** @param site - Independently joined land/water. @param rect - Entire proposed support footprint.
 * @returns The unique level, dry support elevation in mm, or an assignment-local refusal.
 * We prove real coplanar triangle coverage and independently reject overlapping sloped faces. */
export function levelBearing(site: Site, rect: ProtectedRect): number | AccessRefusal {
  if (site.waters.some((w) => touch(w.wet, rect))) return refuse("Rejected", "WetSupport");
  const p = local(rect, site);
  const heights = new Set<number>();
  for (const f of site.faces) {
    if (
      f.min[1] === f.max[1] &&
      f.min[0] < p.x1 &&
      f.max[0] > p.x0 &&
      f.min[2] < p.z1 &&
      f.max[2] > p.z0
    )
      heights.add(f.min[1]);
    if (heights.size > 16) return refuse("BudgetExceeded", "LevelSupport");
  }
  // Bounding boxes can nominate triangles that miss the true rectangle. One off-patch height
  // must not disqualify a different elevation that actually covers every point of this bearing.
  for (const h of heights) {
    if (!site.faces.every((f) => respectsPatchHeight(f, p, h, "level"))) continue;
    const c = covered(site.faces, p, h);
    if (c === "Budget") return refuse("BudgetExceeded", "LevelSupport");
    if (c === "Covered") return h / 2;
  }
  return refuse("Rejected", "LevelSupport");
}

/** @param site - Actual land and enumerated water. @param rect - Whole deck projection.
 * @param groundMm - Joint datum; any terrain above it intrudes into the admitted finish envelope.
 * @param suspendedBottomMm - Lowest suspended pack element from actual render AND contact readback.
 * @returns No refusal only when no terrain pierces the admitted top-plane margin and all overlapping
 * water is below the suspended structure. Buried dry ends do not imply a geotechnical/strength check. */
export function spanClearance(
  site: Site,
  rect: ProtectedRect,
  groundMm: number,
  suspendedBottomMm: number,
): AccessRefusal | undefined {
  const p = local(rect, site);
  if (!site.faces.every((f) => respectsPatchHeight(f, p, 2 * groundMm, "atMost")))
    return refuse("Rejected", "GroundEncroachment");
  for (const w of site.waters) {
    if (!touch(w.wet, rect)) continue;
    // Clip against the actual rectangle. Water can be higher upstream *outside* the span, and
    // no vertex need fall inside the bridge even when an affine triangle touches its underside.
    if (!w.faces.every((f) => respectsPatchHeight(f, p, 2 * suspendedBottomMm, "below")))
      return refuse("Rejected", "WaterClearance");
  }
  return undefined;
}
