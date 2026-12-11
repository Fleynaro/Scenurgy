import { canonicalHash } from "@scenurgy/contracts";
import type { WorldSeed } from "@scenurgy/contracts";
import type { RiverReachMesh, TerrainTile } from "@scenurgy/nature-pack";
import {
  checkLevelSupport,
  planParcelSite,
  verifyParcelSite,
  planParcelApproach,
  verifyParcelApproach,
} from "@scenurgy/settlement-pack";
import type {
  ParcelSite,
  ParcelSiteRequest,
  ParcelGroundSurvey,
  ParcelApproachGeometry,
  ProtectedRect,
  LevelSupportGrid,
} from "@scenurgy/settlement-pack";
import type { OperationObservation } from "@scenurgy/telemetry";
import {
  buildRiverSiteGround,
  measureRiverSiteGround,
  surveyTerracedReach,
} from "../../reference-surveys/terraced-reach";
import { riverSiteOffers as offers, installedRiverSite } from "./river-site-design";
import type { SitePair } from "./river-site-design";
import type { SiteMeasures } from "./river-site-requirements";

export type SiteObserver = (name: string) => Pick<OperationObservation, "finish">;
export interface SitePlacement {
  readonly pair: SitePair;
  readonly parcel: ParcelSite;
  readonly approach: ParcelApproachGeometry;
  readonly footprints: readonly ProtectedRect[];
  /** Actual horizontal separation between the closed, projected parcel and this wetted reach. */
  readonly setbackM: number;
  /** Digest over the complete reconstructible placement, not the director's constraint or request ID. */
  readonly witness: string;
}
interface BuiltSite {
  readonly kind: "Measured";
  readonly tile: TerrainTile;
  readonly water: RiverReachMesh;
  readonly measures: SiteMeasures;
  readonly placements: readonly SitePlacement[];
}
type SiteBuild = BuiltSite | { readonly kind: "IncompleteContext" | "BudgetExceeded" };
const failure = (r: { readonly kind: string }): SiteBuild => ({
  kind: r.kind === "BudgetExceeded" ? "BudgetExceeded" : "IncompleteContext",
});

/** @param grid - Already verified terrain cells in the installed reference frame.
 * @param footprints - Complete owned road strips, including shoulders and terminal bounds.
 * @param heightMm - Exact required datum. @param signal - Attempt-wide cooperative cancellation.
 * @returns A conservative support witness only if every required strip is proved by the pack. */
function hasFlatRoadSupport(
  grid: LevelSupportGrid,
  footprints: readonly ProtectedRect[],
  heightMm: number,
  signal: AbortSignal,
): boolean {
  if (!footprints.length || footprints.length > 32) return false;
  // One budget covers all strips, rather than starting a fresh allowance at each join.
  const work = { limit: 65536, visited: 0, signal };
  return footprints.every((bounds) => checkLevelSupport(grid, bounds, heightMm, work) === "Level");
}

/** Reconstruct one finite site from immutable World seed and design pins. Planning offers small
 * measured rows. Publication/recovery independently check emitted geometry, rather than trusting
 * those rows or a worker's positive label. Geometry never enters the durable journal. */
export async function constructRiverSite(
  seed: WorldSeed,
  signal: AbortSignal,
  verify: boolean,
  pairs: readonly SitePair[],
  observe?: SiteObserver,
): Promise<SiteBuild> {
  signal.throwIfAborted();
  const diagnostics = observe ? { observe } : {};
  const { tile, bank, sourceMm, outletMm } = await buildRiverSiteGround(seed, diagnostics);
  signal.throwIfAborted();
  const ground = measureRiverSiteGround(tile);
  if (!ground) return { kind: "IncompleteContext" };
  const reach = surveyTerracedReach(
    { bank, sourceMm, outletMm },
    offers.requiredDepthMm,
    verify,
    diagnostics,
  );
  if (reach.kind !== "Witness") return failure(reach);
  // Only the footprint read from this water mesh can exclude parcel or route construction.
  const { wet, request } = reach,
    installed = await installedRiverSite();
  const sourceDigest = await canonicalHash({
    ground: bank.samplerDigest,
    edition: installed.artifactDigest,
    wet,
    request,
  });
  const grid: ParcelGroundSurvey = {
    ...ground.grid,
    sourceDigest,
    protected: [wet],
    protectedComplete: true,
  };
  const limits = {
    maxSamples: 225,
    maxProtected: 1,
    maxExpansions: 512,
    maxStations: 32,
    ...diagnostics,
  };
  const route = {
    start: {
      x: (offers.startXmm - grid.originXmm) / grid.spacingMm,
      z: (offers.entryZmm - grid.originZmm) / grid.spacingMm,
    },
    departure: "+x",
    halfWidthMm: offers.roadHalfWidthMm,
    maxGradePermille: offers.maxGradePermille,
  } as const;
  const placements: SitePlacement[] = [];
  for (const pair of pairs) {
    signal.throwIfAborted();
    const lot: ParcelSiteRequest = {
      frame: grid.frame,
      sourceDigest,
      footprint: {
        minXmm: pair.westMm,
        maxXmm: pair.westMm + offers.widthMm,
        minZmm: offers.southMm,
        maxZmm: offers.northMm,
      },
      frontage: "-x",
      accessXmm: pair.westMm,
      accessZmm: offers.entryZmm,
      accessHalfWidthMm: offers.entryHalfWidthMm,
      // Each plot must be flat and disjoint. The user's larger *river-specific* setback is measured
      // below; it is not a claim about every unrelated object in an unbounded surrounding halo.
      minSetbackMm: 0,
      maxReliefMm: 0,
    };
    const lotPlan = planParcelSite(grid, lot, limits);
    if (lotPlan.kind !== "Verified") return failure(lotPlan);
    const parcel = verify ? verifyParcelSite(grid, lot, lotPlan.site, limits) : lotPlan;
    if (parcel.kind !== "Verified") return failure(parcel);
    const alignment = planParcelApproach(grid, route, parcel.site, limits);
    if (alignment.kind !== "Bound") return failure(alignment);
    const road = verify
      ? verifyParcelApproach(grid, route, parcel.site, alignment.geometry, limits)
      : alignment;
    if (road.kind !== "Bound") return failure(road);
    const elevation = road.geometry.stations[0]?.yMm;
    if (
      elevation === undefined ||
      road.geometry.stations.some((s) => s.yMm !== elevation) ||
      !hasFlatRoadSupport(grid, road.footprints, elevation, signal)
    )
      return { kind: "IncompleteContext" };
    const footprint = parcel.site.footprint,
      gap = footprint.minXmm - wet.maxXmm;
    if (
      gap <= 0 ||
      footprint.maxZmm < wet.minZmm ||
      footprint.minZmm > wet.maxZmm ||
      parcel.listedClearanceSquaredMm2 !== (BigInt(gap) ** 2n).toString()
    )
      return { kind: "IncompleteContext" };
    const witness = await canonicalHash({
      edition: installed.artifactDigest,
      sourceDigest,
      choice: pair.key,
      riverFootprint: wet,
      // A claim is backed by the actual measured contact, projected water triangles and ordered
      // road stations, not by ids alone. The seed pins every reference ground and shading sample.
      water: {
        positions: Array.from(reach.mesh.positions),
        indices: Array.from(reach.mesh.indices),
      },
      site: parcel.site,
      minHeightMm: parcel.minHeightMm,
      maxHeightMm: parcel.maxHeightMm,
      clearanceSquaredMm2: parcel.listedClearanceSquaredMm2,
      approach: road.geometry,
      contact: road.contact,
      footprints: road.footprints,
    });
    placements.push({
      pair,
      parcel: parcel.site,
      approach: road.geometry,
      footprints: road.footprints,
      setbackM: gap / 1000,
      witness,
    });
  }
  signal.throwIfAborted();
  return {
    kind: "Measured",
    tile,
    water: reach.mesh,
    placements,
    measures: {
      groundPin: bank.samplerDigest,
      reliefM: (ground.highMm - ground.lowMm) / 1000,
      placements: placements.map(({ pair, setbackM, witness }) => ({
        key: pair.key,
        setbackM,
        witness,
      })),
    },
  };
}

/** Optional host scheduler seam. It returns small detached facts, not handles to mutable World state.
 * Incomplete worker coverage cannot acquire a mutex, publish a receipt or prove no alternative exists. */
export type RiverSiteSurvey = (
  seed: WorldSeed,
  signal: AbortSignal,
  observe?: SiteObserver,
) => Promise<SiteMeasures | { readonly kind: "BudgetExceeded" } | undefined>;
export const surveyRiverSite: RiverSiteSurvey = async (seed, signal, observe) => {
  const result = await constructRiverSite(seed, signal, false, offers.pairs, observe);
  return result.kind === "Measured"
    ? result.measures
    : result.kind === "BudgetExceeded"
      ? { kind: "BudgetExceeded" }
      : undefined;
};
