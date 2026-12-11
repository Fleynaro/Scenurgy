import { freezeData } from "@scenurgy/contracts";
import type { WorldSeed } from "@scenurgy/contracts";
import { riverReachVersion } from "@scenurgy/nature-pack";
import type { RiverFootprint, RiverReachMesh, TerrainTile } from "@scenurgy/nature-pack";
import { levelPavementVersion, materializeLevelPavement } from "@scenurgy/settlement-pack";
import type { LevelPavement, ProtectedRect } from "@scenurgy/settlement-pack";
import type { OperationObservation } from "@scenurgy/telemetry";
import {
  buildRiverSiteGround,
  measureRiverSiteGround,
  siteGroundProfile,
  surveyTerracedReach,
} from "@scenurgy/settlement-pack/reference-terrace";
import { covers } from "@scenurgy/generation/routes/coverage";
import { readFaces, respectsPatchHeight } from "@scenurgy/generation/routes/mesh";
import type { HorizontalPatch } from "@scenurgy/generation/routes/mesh";

/** One installed straight crossing offer, not universal dimensions or a hardcoded director intent.
 * All coordinates are in the shared frame's integer millimetres; no earthworks are authorized. */
export const crossingSiteProfile = freezeData({
  version: "settlement:two-bank-crossing-site/v1",
  ground: siteGroundProfile,
  water: riverReachVersion,
  pavement: levelPavementVersion,
  centerZmm: 32_000,
  westMm: 2000,
  eastMm: 30_000,
  startMm: 500,
  endMm: 36_000,
  roadHalfWidthMm: 1500,
  bearingHalfWidthMm: 1750,
  bearingLengthMm: 2000,
  pavementThicknessMm: 125,
  requiredDepthMm: 1000,
} as const);
const p = crossingSiteProfile;
type Observe = (phase: string) => Pick<OperationObservation, "finish">;
type SiteFailure = {
  readonly kind: "IncompleteContext" | "BudgetExceeded";
  readonly reason:
    | "GroundMesh"
    | "WetFootprint"
    | "Bearing"
    | "Approach"
    | "TerrainEncroachment"
    | "Hydrology"
    | "Paving";
};
const missing = (reason: SiteFailure["reason"]): SiteFailure => ({
  kind: "IncompleteContext",
  reason,
});
const budget = (reason: SiteFailure["reason"]): SiteFailure => ({ kind: "BudgetExceeded", reason });

/** @param minXmm - First point of the protected bed or bearing. @param maxXmm - Far end.
 * @param halfWidthMm - Side distance from the shared crossing axis.
 * @returns Closed rectangle in frame millimetres. Sharing a joint includes the exact transverse line. */
const strip = (minXmm: number, maxXmm: number, halfWidthMm: number): ProtectedRect => ({
  minXmm,
  maxXmm,
  minZmm: p.centerZmm - halfWidthMm,
  maxZmm: p.centerZmm + halfWidthMm,
});
const streets = freezeData({
  west: strip(p.startMm, p.westMm, p.roadHalfWidthMm),
  east: strip(p.eastMm, p.endMm, p.roadHalfWidthMm),
});
const bearings = freezeData({
  west: strip(p.westMm, p.westMm + p.bearingLengthMm, p.bearingHalfWidthMm),
  east: strip(p.eastMm - p.bearingLengthMm, p.eastMm, p.bearingHalfWidthMm),
});
const spanRect = strip(p.westMm, p.eastMm, p.bearingHalfWidthMm);

/** Convert a measured or edition-granted mm footprint into the exact same ticks as readFaces.
 * @param r - Rectangle in frame millimetres. @returns Its 0.5 mm oriented survey bounds. */
const inTicks = (r: ProtectedRect): HorizontalPatch => ({
  x0: 2 * r.minXmm,
  x1: 2 * r.maxXmm,
  z0: 2 * r.minZmm,
  z1: 2 * r.maxZmm,
});

/** @param tile - Actual reference land buffers. No terrain height formula enters this survey.
 * @param wet - Closed wet projection obtained from the passive reach's verified water mesh.
 * @param signal - Checked between bounded face passes; cancellation is not missing evidence.
 * @returns Common measured ground datum, full tile range and both support patches, or a finite
 * refusal. This checks the whole surface footprint of each footing, not buried soil strength,
 * structural loads, subsurface geology or permit to perform cut-and-fill. */
export function verifyDryCrossingGround(
  tile: TerrainTile,
  wet: RiverFootprint,
  signal?: AbortSignal,
) {
  signal?.throwIfAborted();
  // A shared axis alone is insufficient: the wet reach must pass *between* both banks across
  // the entire bridge width, including its shoulders. Grazing a dry footing counts as wet.
  if (
    ![wet.minXmm, wet.maxXmm, wet.minZmm, wet.maxZmm].every(Number.isSafeInteger) ||
    !(
      bearings.west.maxXmm < wet.minXmm &&
      wet.minXmm < wet.maxXmm &&
      wet.maxXmm < bearings.east.minXmm &&
      wet.minZmm <= spanRect.minZmm &&
      spanRect.maxZmm <= wet.maxZmm
    )
  )
    return missing("WetFootprint");
  // These ceilings precede decoding/allocation. The pinned terrain proof also rejects a changed
  // frame/cell or a detached or nonsurveyable mesh; none of those refutations bans another site.
  if (tile.geometry.positions.length > 4096 || tile.geometry.indices.length > 8192)
    return budget("GroundMesh");
  const ground = measureRiverSiteGround(tile);
  if (!ground) return missing("GroundMesh");
  const faces = readFaces(tile.geometry, [0, 0, 0]);
  if (typeof faces === "string")
    return faces === "BudgetExceeded" ? budget("GroundMesh") : missing("GroundMesh");
  if (faces.some((f) => f.normal[1] <= 0)) return missing("GroundMesh");

  // Select a candidate elevation out of the actual west-bank substrate. A single sample or this
  // bounding-box lookup alone proves nothing: coverage and coincident height must still hold over
  // both complete approaches AND both wider abutment rectangles, including the subdivided tile edge.
  const first = inTicks(streets.west);
  const bed = faces.find(
    (f) =>
      f.max[0] > first.x0 &&
      f.min[0] < first.x1 &&
      f.max[2] > first.z0 &&
      f.min[2] < first.z1 &&
      f.min[1] === f.max[1],
  );
  if (!bed) return missing("Approach");
  const h = bed.min[1];
  for (const [rect, reason] of [
    [streets.west, "Approach"],
    [streets.east, "Approach"],
    [bearings.west, "Bearing"],
    [bearings.east, "Bearing"],
  ] as const) {
    signal?.throwIfAborted();
    const a = inTicks(rect);
    // Union coverage of correctly wound faces rejects missing triangles even when redundant ones
    // mask their area. Separately reject an overlaid face at a different height (or a detached
    // neighboring slope touching only the perimeter) that the coplanar union by itself would miss.
    const coverage = covers(faces, {
      normal: 1,
      sign: 1,
      plane: h,
      u: 0,
      v: 2,
      u0: a.x0,
      u1: a.x1,
      v0: a.z0,
      v1: a.z1,
    });
    if (coverage === "Budget") return budget(reason);
    if (coverage !== "Covered" || !faces.every((f) => respectsPatchHeight(f, a, h, "level")))
      return missing(reason);
  }
  // Between abutments the channel is *supposed* to fall away. Do not demand a filled-in road
  // under a bridge. Do require that no terrain rises through its finished surface or hides a
  // head-high spur halfway across a nominally empty span.
  const span = inTicks(spanRect);
  if (!faces.every((f) => respectsPatchHeight(f, span, h, "atMost")))
    return missing("TerrainEncroachment");
  signal?.throwIfAborted();
  return {
    kind: "Surveyed",
    groundMm: h / 2,
    groundPin: tile.samplerDigest,
    reliefM: (ground.highMm - ground.lowMm) / 1000,
    bearings,
  } as const;
}

/** CPU-only, reconstructible geometry. The two independently indexed street layers do not
 * grant authority, allocate native bodies, or insert partial entities into the World. */
export interface MeasuredCrossingSite {
  readonly kind: "Measured";
  readonly tile: TerrainTile;
  readonly water: RiverReachMesh;
  readonly wet: RiverFootprint;
  readonly west: LevelPavement;
  readonly east: LevelPavement;
  readonly bearings: Readonly<Record<"west" | "east", ProtectedRect>>;
  readonly groundMm: number;
  /** Both street finishes and the bridge provider's top port; NOT the datum of the terrain. */
  readonly deckMm: number;
  readonly groundPin: string;
  readonly reliefM: number;
}
export type CrossingSiteResult = MeasuredCrossingSite | SiteFailure;

/** @param seed - Pinned World seed; the seed varies the vertical datum and bed depth, not role IDs.
 * @param signal - Aborted calls never yield even partially usable site evidence.
 * @param observe - Optional parented OpenTelemetry/log facade; failures never change generation.
 * @returns Exact ground and passive water, two level dry bearings and two actual closed paving
 * solids meeting the requested deck finish. Subsequent route/deck verification and an
 * authoritative transaction are separate; this is not proof of native actor readiness. */
export async function constructCrossingSite(
  seed: WorldSeed,
  signal: AbortSignal,
  observe?: Observe,
): Promise<CrossingSiteResult> {
  let span: Pick<OperationObservation, "finish"> | undefined;
  try {
    span = observe?.("settlement.crossing.survey_site");
  } catch {
    /* Diagnostics are never authority. */
  }
  let result: CrossingSiteResult | undefined;
  try {
    signal.throwIfAborted();
    const diagnostics = observe ? { observe } : {};
    const surface = await buildRiverSiteGround(seed, diagnostics);
    signal.throwIfAborted();
    // Both checks consume the same final arrays. A split view, with authentic bank data but a
    // different rendered/collidable terrain, must not inherit a channel or dry support certificate.
    if (
      surface.bank.positions !== surface.tile.geometry.positions ||
      surface.bank.indices !== surface.tile.geometry.indices ||
      surface.bank.frame !== surface.tile.frame ||
      surface.bank.samplerDigest !== surface.tile.samplerDigest ||
      surface.bank.cell.x !== surface.tile.cell.x ||
      surface.bank.cell.z !== surface.tile.cell.z
    )
      return (result = missing("GroundMesh"));
    const reach = surveyTerracedReach(surface, p.requiredDepthMm, true, diagnostics);
    signal.throwIfAborted();
    if (reach.kind !== "Witness")
      return (result =
        reach.kind === "BudgetExceeded" ? budget("Hydrology") : missing("Hydrology"));
    const ground = verifyDryCrossingGround(surface.tile, reach.wet, signal);
    if (ground.kind !== "Surveyed") return (result = ground);
    const pave = (footprint: ProtectedRect) =>
      materializeLevelPavement({
        footprint,
        frame: surface.tile.frame,
        groundMm: ground.groundMm,
        thicknessMm: p.pavementThicknessMm,
      });
    const west = pave(streets.west),
      east = pave(streets.east);
    if (!west || !east) return (result = missing("Paving"));
    signal.throwIfAborted();
    return (result = {
      ...ground,
      kind: "Measured",
      tile: surface.tile,
      water: reach.mesh,
      wet: reach.wet,
      west,
      east,
      deckMm: ground.groundMm + p.pavementThicknessMm,
    });
  } finally {
    try {
      span?.finish(
        signal.aborted ? "cancelled" : result?.kind === "Measured" ? "ok" : "error",
        signal.aborted
          ? "Cancelled"
          : result?.kind === "Measured"
            ? "Measured"
            : (result?.reason ?? "InternalError"),
        result?.kind === "Measured"
          ? {
              "scenurgy.crossing.banks": 2,
              "scenurgy.crossing.terrain_triangles": result.tile.geometry.indices.length / 3,
            }
          : {},
      );
    } catch {
      /* An exporter outage cannot publish or revoke a crossing. */
    }
  }
}
