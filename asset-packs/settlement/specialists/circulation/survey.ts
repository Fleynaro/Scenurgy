import type { WorldSeed } from "@scenurgy/contracts";
import type { OperationObservation } from "@scenurgy/telemetry";
import type { ProtectedRect } from "../../infrastructure/ground-approach";
import { checkLevelSupport } from "../../parcels/level-support";
import {
  buildRiverSiteGround,
  measureRiverSiteGround,
  surveyTerracedReach,
} from "../../reference-surveys/terraced-reach";
import type { AccessSurvey } from "../access/geometry";

export type SurveyObserver = (phase: string) => Pick<OperationObservation, "finish">;
export type ConstructionSurvey = NonNullable<Awaited<ReturnType<typeof surveyConstruction>>>;

/** Read the shared 64 m terrain cell and its water inventory without requesting land, a river,
 * or a bridge as new entities. The same read supports a dry house, a parcel or a wet crossing.
 * @param seed - Captured World seed. @param signal - Delivery cancellation.
 * @param observe - Optional aggregate geometry traces. @returns Actual contact evidence. */
export async function surveyConstruction(
  seed: WorldSeed,
  signal: AbortSignal,
  observe?: SurveyObserver,
) {
  signal.throwIfAborted();
  const options = observe ? { observe } : {};
  const terrain = await buildRiverSiteGround(seed, options);
  signal.throwIfAborted();
  const channel = surveyTerracedReach(terrain, 1000, true, options);
  const ground = measureRiverSiteGround(terrain.tile);
  if (channel.kind !== "Witness" || !ground) return;
  const survey: AccessSurvey = {
    tile: terrain.tile,
    waterComplete: true,
    waters: [{ mesh: channel.mesh, wet: channel.wet, request: channel.request }],
  };
  return {
    access: survey,
    grid: { ...ground.grid, protected: [channel.wet], protectedComplete: true },
  };
}

/** Find a tentative datum from the first touched cell, then verify every corner of every cell
 * covered by the footprint. The real terrain can slope or contain holes despite a valid centre.
 * @param survey - Current measured triangulation. @param rect - Closed millimetre footprint.
 * @param signal - Cancellation. @returns Level substrate elevation, in millimetres. */
export function levelDatum(
  survey: ConstructionSurvey,
  rect: ProtectedRect,
  signal: AbortSignal,
): number | undefined {
  const g = survey.grid;
  const x = Math.floor((rect.minXmm - g.originXmm) / g.spacingMm);
  const z = Math.floor((rect.minZmm - g.originZmm) / g.spacingMm);
  const h = g.heightsMm[z * g.columns + x];
  if (
    typeof h !== "number" ||
    checkLevelSupport(g, rect, h, { limit: g.columns * g.rows, visited: 0, signal }) !== "Level"
  )
    return;
  return h;
}

/** @param a - First closed plan rect in frame mm. @param b - Second rect in that frame.
 * @returns Exact squared Euclidean separation for this bounded integer survey. Overlap or
 * touching has zero separation. Physical inclusion and dry bearing are tested independently. */
export function gapSquared(a: ProtectedRect, b: ProtectedRect): number {
  const x = Math.max(0, a.minXmm - b.maxXmm, b.minXmm - a.maxXmm);
  const z = Math.max(0, a.minZmm - b.maxZmm, b.minZmm - a.maxZmm);
  return x * x + z * z;
}
