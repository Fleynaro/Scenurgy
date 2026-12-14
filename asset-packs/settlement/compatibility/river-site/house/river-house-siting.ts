import { canonicalJson, ContractFault } from "@scenurgy/contracts";
import type { DurableId } from "@scenurgy/contracts";
import type { TerrainTile } from "@scenurgy/nature-pack";
import {
  frontagePlacementVersion,
  planFrontagePlacement,
  verifyFrontagePlacement,
} from "@scenurgy/settlement-pack";
import type {
  FrontageConnector,
  FrontagePlacementOptions,
  FrontagePlacementRequest,
  ProtectedRect,
} from "@scenurgy/settlement-pack";
import {
  riverHouseSitingProfile as policy,
  riverHouseSitingVersion,
} from "./river-house-siting-profile";
import { riverSiteOffers as offers } from "../river-site-design";
import { measureRiverSiteGround } from "../../../reference-surveys/terraced-reach";
import type { SiteObserver, SitePlacement } from "../river-site-specialists";

export { riverHouseSitingProfile, riverHouseSitingVersion } from "./river-house-siting-profile";

/** Historical name for the shared framed geometric connector representation. */
export type HouseGroundConnector = FrontageConnector;

/** Pinned, deterministic placement backed by actual road/land geometry. This complements the
 * upstream river-site proof; it does not itself survey water or authorize a World reservation. */
export interface RiverHouseSiting {
  readonly version: typeof riverHouseSitingVersion;
  /** All coordinates, including the shell anchor, use this surface's frame. */
  readonly frame: DurableId;
  /** Compound river/ground/parcel survey, selecting neither an arbitrary tile nor a new plot. */
  readonly sourceDigest: string;
  /** Actual reference tile pin and upstream certified placement; both enter the joined witness. */
  readonly terrainDigest: string;
  readonly siteWitness: string;
  /** West wall anchor (not building centre) and finished floor datum in millimetres. */
  readonly pose: {
    readonly frame: DurableId;
    readonly westMm: number;
    readonly floorMm: number;
    readonly centerZmm: number;
  };
  /** Closed bearing footprint for all four outer walls and the flush, embedded floor. */
  readonly pad: ProtectedRect;
  /** Roof may cantilever outside the walls, but even the eaves must stay inside the chosen parcel. */
  readonly roofBounds: ProtectedRect;
  readonly connector: HouseGroundConnector;
}

type Refusal = "InconsistentSite" | "MissingGround" | "UnprovedPlacement" | "GeometryMismatch";
type Measurement = RiverHouseSiting | Refusal;
const validPin = (s: string) => s.length === 64 && /^[0-9a-f]{64}$/u.test(s);

/** @param a - One emitted rectangle. @param b - Required closed rectangle in the same frame.
 * @returns Exact integer equality (tolerance would admit millimetre-wide gaps at a seam). */
const sameRect = (a: ProtectedRect, b: ProtectedRect): boolean =>
  a.minXmm === b.minXmm && a.maxXmm === b.maxXmm && a.minZmm === b.minZmm && a.maxZmm === b.maxZmm;

/** @param tile - The emitted reference tile, not the sampler recipe or a synthetic height list.
 * @param placement - One already surveyed river-site offer (water/occupancy authority stays upstream).
 * @param options - Optional cancellable builder read and diagnostic bridge.
 * @param candidate - Already canonicalized historical witness, present only during F11/readback.
 * @returns Detached geometry at the measured elevation, or a bounded diagnostic classification. */
function measure(
  tile: TerrainTile,
  placement: SitePlacement,
  options: FrontagePlacementOptions,
  candidate?: Readonly<Record<string, unknown>>,
): Measurement {
  const { pair, parcel } = placement,
    port = parcel.access;
  const installed = offers.pairs.find((v) => v.key === pair.key);
  if (
    !installed ||
    installed.plot !== pair.plot ||
    installed.road !== pair.road ||
    installed.westMm !== pair.westMm ||
    parcel.frame !== tile.frame ||
    !validPin(parcel.sourceDigest) ||
    !validPin(placement.witness) ||
    !validPin(tile.samplerDigest) ||
    !sameRect(parcel.footprint, {
      minXmm: pair.westMm,
      maxXmm: pair.westMm + offers.widthMm,
      minZmm: offers.southMm,
      maxZmm: offers.northMm,
    }) ||
    port.outward !== policy.frontage ||
    port.xMm !== pair.westMm ||
    port.zMm !== offers.entryZmm ||
    port.halfWidthMm !== offers.entryHalfWidthMm ||
    !Number.isSafeInteger(port.yMm)
  )
    return "InconsistentSite";
  // An extrema pair alone cannot prove there is no hole in the slab support. This read-back first
  // proves both native triangles exist in every interior cell and agree on their corner heights.
  const ground = measureRiverSiteGround(tile);
  if (!ground) return "MissingGround";
  // This lock restricts the candidate domain to the recorded inset. The same placement
  // builder can search other insets and orientations for a new, explicitly admitted site.
  const request: FrontagePlacementRequest = {
    frame: tile.frame,
    terrainDigest: tile.samplerDigest,
    sourceDigest: parcel.sourceDigest,
    parcel,
    approach: placement.approach,
    footprints: placement.footprints,
    start: { xMm: offers.startXmm, yMm: port.yMm, zMm: offers.entryZmm },
    profile: {
      depthMm: policy.shellDepthMm,
      halfWidthMm: policy.shellHalfWidthMm,
      overhangMm: policy.roofOverhangMm,
      openingHalfWidthMm: policy.doorHalfWidthMm,
    },
    insetsMm: [policy.westInsetMm],
  };
  let result;
  if (candidate) {
    const pose = candidate.pose;
    if (!isRecord(pose)) return "GeometryMismatch";
    // Map the detached exact candidate, not a fresh preferred pose, into the builder's
    // projection. The complete historical payload is compared again after readback.
    result = verifyFrontagePlacement(
      ground.grid,
      request,
      {
        version: frontagePlacementVersion,
        frame: candidate.frame,
        terrainDigest: candidate.terrainDigest,
        sourceDigest: candidate.sourceDigest,
        insetMm: policy.westInsetMm,
        outward: policy.frontage,
        threshold: { xMm: pose.westMm, yMm: pose.floorMm, zMm: pose.centerZmm },
        pad: candidate.pad,
        roofBounds: candidate.roofBounds,
        connector: candidate.connector,
      },
      options,
    );
  } else {
    result = planFrontagePlacement(ground.grid, request, options);
  }
  if (result.kind !== "Placed") return candidate ? "GeometryMismatch" : "UnprovedPlacement";
  const { threshold, pad, roofBounds, connector } = result.placement;
  // Preserve the v1 witness shape and field meanings. Solver-only details such as the
  // search rank and original domain are not part of the published historical payload.
  return {
    version: riverHouseSitingVersion,
    frame: tile.frame,
    sourceDigest: parcel.sourceDigest,
    terrainDigest: tile.samplerDigest,
    siteWitness: placement.witness,
    pose: {
      frame: tile.frame,
      westMm: threshold.xMm,
      floorMm: threshold.yMm,
      centerZmm: threshold.zMm,
    },
    pad,
    roofBounds,
    connector,
  };
}

/** @param phase - Stable operation, without coordinates/IDs in labels.
 * @param observe - Optional OTel bridge from the parent generation context.
 * @param run - Bounded synchronous measurement or publication readback.
 * @returns Exactly its answer even if a diagnostics exporter is absent or refuses data. */
function observed(
  phase: "plan" | "verify",
  observe: SiteObserver | undefined,
  run: () => Measurement,
): Measurement {
  let span: ReturnType<SiteObserver> | undefined;
  try {
    span = observe?.(`settlement.house.siting.${phase}`);
  } catch {
    /* Diagnostics are optional. */
  }
  let result: Measurement | undefined;
  try {
    result = run();
    return result;
  } finally {
    try {
      span?.finish(
        result === undefined ? "error" : "ok",
        result === undefined ? "Failed" : typeof result === "string" ? result : "Surveyed",
        { "scenurgy.house.connector.triangles": typeof result === "object" ? 2 : 0 },
      );
    } catch {
      /* Siting must not depend on an available collector. */
    }
  }
}

/** @param tile - Actual framed ground output for the site whose water/occupancy was accepted.
 * @param placement - Proposed parcel plus its terminal road, not a free-floating XYZ.
 * @param observe - Optional bounded diagnostics.
 * @param signal - Cooperative lifetime of the detached attempt.
 * @returns A provisional physical envelope or no
 * evidence; absence is NOT a proof that no house can be placed elsewhere. */
export function planRiverHouseSiting(
  tile: TerrainTile,
  placement: SitePlacement,
  observe?: SiteObserver,
  signal?: AbortSignal,
): RiverHouseSiting | undefined {
  const result = observed("plan", observe, () =>
    measure(tile, placement, {
      ...(observe ? { observe } : {}),
      ...(signal ? { signal } : {}),
    }),
  );
  return typeof result === "string" ? undefined : result;
}

/** @param value - Detached plain JSON from the bounded codec. @returns A non-array record. */
const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

/** @param tile - Fresh authoritative terrain. @param placement - Matching upstream river proof.
 * @param candidate - Framed locator and final emitted connector offered for publication.
 * @param observe - Optional OTel bridge.
 * @param signal - Exact authorized attempt lifetime.
 * @returns Whether a bounded complete readback matches the
 * measured geometry exactly. A correct-looking port cannot excuse a folded face, gap, raised edge,
 * omitted vertex, moved roof or mismatched underlying tile. Shell aperture is verified separately. */
export function verifyRiverHouseSiting(
  tile: TerrainTile,
  placement: SitePlacement,
  candidate: unknown,
  observe?: SiteObserver,
  signal?: AbortSignal,
): boolean {
  const result = observed("verify", observe, () => {
    // Parse only after a bounded accessor-free canonicalization. The resulting trusted data
    // container can be projected safely without ever executing a detached worker's properties.
    const limits = {
      maxBytes: 4096,
      maxDepth: 4,
      maxNodes: 96,
      maxArrayItems: 12,
      maxObjectFields: 12,
    };
    try {
      const offered = canonicalJson(candidate, limits);
      const value: unknown = JSON.parse(offered);
      if (!isRecord(value)) return "GeometryMismatch";
      const measured = measure(
        tile,
        placement,
        {
          ...(observe ? { observe } : {}),
          ...(signal ? { signal } : {}),
        },
        value,
      );
      if (typeof measured === "string") return measured;
      return canonicalJson(measured, limits) === offered ? measured : "GeometryMismatch";
    } catch (error) {
      if (error instanceof ContractFault) return "GeometryMismatch";
      throw error;
    }
  });
  return typeof result !== "string";
}
