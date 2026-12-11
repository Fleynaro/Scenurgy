import { canonicalHash } from "@scenurgy/contracts";
import type { WorldSeed } from "@scenurgy/contracts";
import {
  buildCottageShell,
  cottageShellProfile,
  verifyCottageShell,
  verifyFlushEntrance,
} from "@scenurgy/settlement-pack";
import type { CottageShell } from "@scenurgy/settlement-pack";
import {
  houseJoinProfile as walker,
  installedRiverHouseSite,
  riverSiteOffers as offers,
} from "../river-site-design";
import type { SitePair } from "../river-site-design";
import { referenceBounds } from "../../../reference-surveys/terraced-reach";
import { planRiverHouseSiting, verifyRiverHouseSiting } from "./river-house-siting";
import type { RiverHouseSiting } from "./river-house-siting";
import { constructRiverSite } from "../river-site-specialists";
import type { RiverSiteSurvey, SiteObserver } from "../river-site-specialists";

export interface HousePlacement {
  /** Grade-level pad and link from the matching road in the terrain frame. */
  readonly siting: RiverHouseSiting;
  /** Detached CPU buffers; not World events or native resident collision handles. */
  readonly shell: CottageShell;
  /** Hash over the actual geometric inputs, binding and editions for this house. */
  readonly witness: string;
  /** Verified unobstructed horizontal opening width, measured in metres. */
  readonly doorWidthM: number;
}

type GroundBuild = Awaited<ReturnType<typeof constructRiverSite>>;
type HouseBuild =
  | Exclude<GroundBuild, { kind: "Measured" }>
  | (Extract<GroundBuild, { kind: "Measured" }> & { readonly houses: readonly HousePlacement[] });

/** Trap a drift between the two providers' independent pins: a valid shell can still be too
 * large for this surveyed lot or the admitted 3D request scope.
 * @param site - Independently certified roof and support envelope, in millimetres.
 * @param shell - Both indexed representations after the shell verifier validated their layouts.
 * @returns True only when the visible roof covers its exact pinned XZ extent and all vertices fit. */
function insideEnvelope(site: RiverHouseSiting, shell: CottageShell): boolean {
  const { minXmm, maxXmm, minZmm, maxZmm } = site.roofBounds;
  const [x0, x1, z0, z1] = [minXmm / 1000, maxXmm / 1000, minZmm / 1000, maxZmm / 1000] as const;
  const { pad, pose } = site;
  const halfWallWidthMm = cottageShellProfile.wallWidthMm / 2;
  if (
    pad.minXmm !== pose.westMm ||
    pad.maxXmm !== pose.westMm + cottageShellProfile.wallDepthMm ||
    pad.minZmm !== pose.centerZmm - halfWallWidthMm ||
    pad.maxZmm !== pose.centerZmm + halfWallWidthMm
  )
    return false;
  let edges = 0;
  const layers = [shell.geometry.positions, shell.collision.positions] as const;
  for (const positions of layers) {
    for (let i = 0; i < positions.length; i += 3) {
      const x = positions[i],
        y = positions[i + 1],
        z = positions[i + 2];
      if (
        x === undefined ||
        y === undefined ||
        z === undefined ||
        !(
          x >= x0 &&
          x <= x1 &&
          z >= z0 &&
          z <= z1 &&
          y >= referenceBounds.min[1] &&
          y <= referenceBounds.max[1]
        )
      )
        return false;
      if (positions === shell.geometry.positions) {
        if (x === x0) edges |= 1;
        if (x === x1) edges |= 2;
        if (z === z0) edges |= 4;
        if (z === z1) edges |= 8;
      }
    }
  }
  return edges === 15;
}

/** Compare independently surveyed outside support with the shell's measured aperture and floor.
 * @param site - Full flat connector and directional entrance in the terrain's frame.
 * @param shell - Actual indexed render and collision buffers, not requested dimensions.
 * @param observe - Optional diagnostics for the shell validator.
 * @returns The measured clear door width in metres, or no evidence if the join is unusable. */
function proveJoin(
  site: RiverHouseSiting,
  shell: CottageShell,
  observe?: SiteObserver,
): number | undefined {
  const { pose, connector } = site;
  const measured = verifyCottageShell(pose, shell, observe ? { observe } : {});
  if (measured.kind !== "Verified" || shell.frame !== pose.frame || !insideEnvelope(site, shell))
    return undefined;
  // This historical shell fixes a west-wall port. The independent seam verifier works for
  // any cardinal shell/connector pair that supplies matching, measured boundary data.
  const clearWidthMm = verifyFlushEntrance({
    exteriorFrame: site.frame,
    connector,
    aperture: {
      frame: shell.frame,
      outward: "-x",
      threshold: { xMm: pose.westMm, yMm: pose.floorMm, zMm: pose.centerZmm },
      ...measured,
    },
    profile: {
      widthMm: walker.widthMm,
      heightMm: walker.heightMm,
      interiorReachMm: walker.radiusMm * 2,
    },
  });
  return clearWidthMm === undefined ? undefined : clearWidthMm / 1000;
}

/** Seal the actual indexed outputs as named immutable evidence. Typed arrays are not durable
 * JSON values; canonicalizing only a count or an aperture declaration would miss an inserted cap.
 * @param shell - Provider-owned CPU materialization.
 * @returns Plain bounded JSON holding the geometry, ordered attribution and collider data. */
function shellEvidence(shell: CottageShell) {
  const { geometry, collision } = shell;
  return {
    version: shell.version,
    frame: shell.frame,
    parts: shell.parts,
    geometry: {
      id: geometry.id,
      mapping:
        geometry.mapping.kind === "uv0"
          ? { kind: "uv0", uv: Array.from(geometry.mapping.uv) }
          : geometry.mapping,
      surfaces: geometry.surfaces,
      positions: Array.from(geometry.positions),
      normals: Array.from(geometry.normals),
      indices: Array.from(geometry.indices),
    },
    collision: {
      positions: Array.from(collision.positions),
      indices: Array.from(collision.indices),
      solids: collision.solids,
    },
  };
}

/** Keep exporter failures outside the authoritative geometry transaction.
 * @param observe - Host telemetry facade; both start and finish may be third-party callbacks.
 * @param phase - Fixed low-cardinality operation name.
 * @returns The optional span; an exporter outage must not affect F11 or cold restoration. */
function startObservation(observe: SiteObserver | undefined, phase: string) {
  try {
    return observe?.(phase);
  } catch {
    return undefined;
  }
}

/** Elaborate the same authorized parcels, with a geometric cottage and a verified grade-level
 * join for each. Losing even one authorized row is incomplete coverage, not a proof of absence.
 * At F11/recovery this reads fresh provider output instead of trusting the scheduler's digests.
 * @param seed - Original World seed; retries or schedule order must not move the building.
 * @param signal - Fences expensive work and the final return, including after async hashing.
 * @param verify - Check independent provider measurements at F11/recovery, not just plan candidates.
 * @param pairs - Ordered, host-authorized lot/road alternatives; each must be measured.
 * @param observe - Optional OpenTelemetry operation factory supplied by the coordinator.
 * @returns Geometry and detached evidence for all requested pairs, or a scoped incomplete/budget outcome. */
export async function constructRiverHouseSite(
  seed: WorldSeed,
  signal: AbortSignal,
  verify: boolean,
  pairs: readonly SitePair[],
  observe?: SiteObserver,
): Promise<HouseBuild> {
  signal.throwIfAborted();
  const span = startObservation(
    observe,
    verify ? "generation.river_house.verify" : "generation.river_house.survey",
  );
  let outcome: HouseBuild["kind"] = "IncompleteContext";
  const houses: HousePlacement[] = [];
  try {
    const ground = await constructRiverSite(seed, signal, verify, pairs, observe);
    outcome = ground.kind === "Measured" ? "IncompleteContext" : ground.kind;
    if (ground.kind !== "Measured") return ground;
    const { artifactDigest } = await installedRiverHouseSite();
    const rows = [];
    for (const placement of ground.placements) {
      signal.throwIfAborted();
      const siting = planRiverHouseSiting(ground.tile, placement, observe, signal);
      if (
        !siting ||
        (verify && !verifyRiverHouseSiting(ground.tile, placement, siting, observe, signal))
      )
        return { kind: "IncompleteContext" };
      const shell = buildCottageShell(siting.pose, observe ? { observe } : {});
      const doorWidthM = proveJoin(siting, shell, observe);
      if (doorWidthM === undefined) return { kind: "IncompleteContext" };
      const witness = await canonicalHash({
        edition: artifactDigest,
        choice: placement.pair.key,
        siting,
        shell: shellEvidence(shell),
        doorWidthM,
      });
      // Keep the plot reservation as the spatial exclusion owner. Its proof commits to every
      // physical feature in the compound while the house itself receives a distinct durable ID.
      rows.push({
        key: placement.pair.key,
        setbackM: placement.setbackM,
        house: { witness, doorWidthM },
        witness: await canonicalHash({ parcel: placement.witness, house: witness }),
      });
      houses.push({ siting, shell, witness, doorWidthM });
    }
    signal.throwIfAborted();
    outcome = "Measured";
    return { ...ground, houses, measures: { ...ground.measures, placements: rows } };
  } finally {
    try {
      span?.finish(
        signal.aborted ? "cancelled" : outcome === "Measured" ? "ok" : "error",
        outcome,
        {
          "scenurgy.generation.cottages_measured": houses.length,
        },
      );
    } catch {
      // A diagnostic export is never allowed to turn correct evidence into a rejected World.
    }
  }
}

export const surveyRiverHouseSite: RiverSiteSurvey = async (seed, signal, observe) => {
  const result = await constructRiverHouseSite(seed, signal, false, offers.pairs, observe);
  return result.kind === "Measured"
    ? result.measures
    : result.kind === "BudgetExceeded"
      ? { kind: "BudgetExceeded" }
      : undefined;
};
