import { canonicalHash } from "@scenurgy/contracts";
import type { WorldSeed } from "@scenurgy/contracts";
import { buildRiverReach, verifyRiverReach } from "@scenurgy/nature-pack";
import type { RiverReachRequest, RiverReachMesh, TerrainTile } from "@scenurgy/nature-pack";
import {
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
} from "@scenurgy/settlement-pack";
import type { OperationObservation } from "@scenurgy/telemetry";
import {
  buildRiverSiteGround,
  measureRiverSiteGround,
  siteGroundProfile,
} from "./river-site-ground";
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

/** Zero-grade evidence includes both shoulders and the square start cap, not only the sampled
 * centerline. Every triangle in every grid cell crossed by the positive-area pavement must be
 * at the path datum. Corner extrema suffice because measureRiverSiteGround proved both affine
 * triangles actually exist. This conservative test does not claim general cambered/sloped roads. */
export function hasFlatRoadSupport(
  grid: Pick<
    ParcelGroundSurvey,
    "surface" | "columns" | "rows" | "spacingMm" | "originXmm" | "originZmm" | "heightsMm"
  >,
  footprints: readonly ProtectedRect[],
  heightMm: number,
): boolean {
  const { columns, rows, spacingMm, originXmm, originZmm } = grid;
  if (
    !footprints.length ||
    footprints.length > 32 ||
    grid.surface !== "triangulatedCells" ||
    !Number.isSafeInteger(heightMm)
  )
    return false;
  for (const r of footprints) {
    const x0 = (r.minXmm - originXmm) / spacingMm,
      x1 = (r.maxXmm - originXmm) / spacingMm;
    const z0 = (r.minZmm - originZmm) / spacingMm,
      z1 = (r.maxZmm - originZmm) / spacingMm;
    if (!(x0 >= 0 && x1 <= columns - 1 && x0 < x1 && z0 >= 0 && z1 <= rows - 1 && z0 < z1))
      return false;
    // The interior of the final crossed cell can end on a grid line. Its closed faces already
    // include that line; the undemanded cell on the opposite side need not also be flat.
    for (let z = Math.floor(z0); z < Math.ceil(z1); z++)
      for (let x = Math.floor(x0); x < Math.ceil(x1); x++) {
        const i = z * columns + x;
        if (
          [i, i + 1, i + columns, i + columns + 1].some(
            (index) => grid.heightsMm[index] !== heightMm,
          )
        )
          return false;
      }
  }
  return true;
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
  const diagnostics = observe ? { observe } : {},
    p = siteGroundProfile;
  const { tile, bank, sourceMm, outletMm } = await buildRiverSiteGround(seed, diagnostics);
  signal.throwIfAborted();
  const ground = measureRiverSiteGround(tile);
  if (!ground) return { kind: "IncompleteContext" };
  const request: RiverReachRequest = {
    profile: {
      frame: bank.frame,
      sourceDigest: bank.samplerDigest,
      complete: true,
      sourceMm,
      outletMm,
      minGradePermille: p.waterDropMmPerMetre,
      maxGradePermille: p.waterDropMmPerMetre,
      stations: [
        {
          xMm: p.centerX * 1000,
          zMm: p.startZ * 1000,
          window: { minMm: sourceMm, maxMm: sourceMm },
        },
        { xMm: p.centerX * 1000, zMm: p.endZ * 1000, window: { minMm: outletMm, maxMm: outletMm } },
      ],
    },
    halfWidthMm: p.halfWidth * 1000,
    bankMarginMm: p.collarWidth * 1000,
    minCenterDepthMm: offers.requiredDepthMm,
  };
  const waterLimits = { maxBankTriangles: 2048, maxStations: 2, ...diagnostics };
  const reach = buildRiverReach(bank, request, waterLimits);
  if (reach.kind !== "Witness") return failure(reach);
  const proof = verify ? verifyRiverReach(bank, request, reach.mesh, waterLimits) : reach;
  if (proof.kind !== "Verified" && proof.kind !== "Witness") return failure(proof);
  // Only verified bounds of this very reach become the no-go shape used by BOTH parcel and road.
  // Read ownership requires a virgin World (guarded in the coordinator). A later occupied region
  // cannot be surveyed by merely declaring these to be its complete World reservations.
  const wet = proof.footprint,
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
      !hasFlatRoadSupport(grid, road.footprints, elevation)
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
