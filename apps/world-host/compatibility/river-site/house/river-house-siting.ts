import { canonicalJson, ContractFault } from "@scenurgy/contracts";
import type { DurableId } from "@scenurgy/contracts";
import type { TerrainTile } from "@scenurgy/nature-pack";
import { parcelApproachVersion } from "@scenurgy/settlement-pack";
import type { ProtectedRect, SurveyedStation } from "@scenurgy/settlement-pack";
import {
  riverHouseSitingProfile as policy,
  riverHouseSitingVersion,
} from "./river-house-siting-profile";
import { riverSiteOffers as offers } from "../river-site-design";
import { measureRiverSiteGround } from "../../../reference-surveys/terraced-reach";
import { hasFlatRoadSupport } from "../river-site-specialists";
import type { SiteObserver, SitePlacement } from "../river-site-specialists";

export { riverHouseSitingProfile, riverHouseSitingVersion } from "./river-house-siting-profile";

/** A rectangular static ground skin, not a supplemental collider or a "reachable" label.
 * Both edges are at the measured site datum. The shared frontage and threshold are closed:
 * no gap, dilation under a wall, hidden shortcut or transition action is implied. */
export interface HouseGroundConnector {
  /** Includes both edges along Z and stops at the outer west wall plane. */
  readonly footprint: ProtectedRect;
  /** Edge midpoints; both are frame-local integer millimetres. */
  readonly from: SurveyedStation;
  readonly to: SurveyedStation;
  /** Lateral extent either side of the connector centre in millimetres. */
  readonly halfWidthMm: number;
  /** Four owned XYZ vertices, in the same millimetres as the approach, not terrain-buffer metres. */
  readonly positionsMm: readonly number[];
  /** Two upward-facing triangles; never submit coordinates or faces selected by a renderer. */
  readonly indices: readonly number[];
}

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

type Refusal =
  | "InconsistentSite"
  | "MissingGround"
  | "DisconnectedApproach"
  | "UnsupportedSurface"
  | "GeometryMismatch";
type Measurement = RiverHouseSiting | Refusal;
const validPin = (s: string) => s.length === 64 && /^[0-9a-f]{64}$/u.test(s);

/** @param a - One emitted rectangle. @param b - Required closed rectangle in the same frame.
 * @returns Exact integer equality (tolerance would admit millimetre-wide gaps at a seam). */
const sameRect = (a: ProtectedRect, b: ProtectedRect): boolean =>
  a.minXmm === b.minXmm && a.maxXmm === b.maxXmm && a.minZmm === b.minZmm && a.maxZmm === b.maxZmm;

/** @param inner - Candidate part, including overhang where applicable.
 * @param outer - Selected parcel's closed bounds in the same XZ frame.
 * @returns Whether all four corners of this positive-area, axis-aligned part are owned by the lot. */
const contains = (outer: ProtectedRect, inner: ProtectedRect): boolean =>
  outer.minXmm <= inner.minXmm &&
  inner.maxXmm <= outer.maxXmm &&
  outer.minZmm <= inner.minZmm &&
  inner.maxZmm <= outer.maxZmm;

/** Read the real inbound strip, including its support width, not just a direction tag or final point.
 * This edition admits only the straight, zero-grade bench ending at a west-facing frontage.
 * @param placement - Geometry produced by the upstream site; no bulk input is assumed small.
 * @param spacingMm - Lattice spacing independently read from the native ground.
 * @returns Its whole closed sweep, or no usable frontage when faces, heights or pins disagree. */
function readApproach(placement: SitePlacement, spacingMm: number): ProtectedRect | undefined {
  const { parcel, approach, footprints } = placement,
    p = parcel.access;
  const w = approach.halfWidthMm,
    n = approach.stations.length;
  if (
    approach.version !== parcelApproachVersion ||
    approach.frame !== parcel.frame ||
    approach.sourceDigest !== parcel.sourceDigest ||
    w !== policy.doorHalfWidthMm ||
    w > p.halfWidthMm ||
    n < 2 ||
    n > 32 ||
    footprints.length !== n - 1 ||
    offers.startXmm + (n - 1) * spacingMm !== p.xMm
  )
    return undefined;
  for (let i = 0; i < n; i++) {
    const station = approach.stations[i],
      xMm = offers.startXmm + i * spacingMm;
    if (!station || station.xMm !== xMm || station.yMm !== p.yMm || station.zMm !== p.zMm)
      return undefined;
    if (i === 0) continue;
    // Internal joins have two square caps. The last cap is trimmed at the actual plot edge:
    // an approach that merely points the right way (or pokes under the cottage) is not joined.
    const emitted = footprints[i - 1];
    if (
      !emitted ||
      !sameRect(emitted, {
        minXmm: xMm - spacingMm - w,
        maxXmm: xMm + (i === n - 1 ? 0 : w),
        minZmm: p.zMm - w,
        maxZmm: p.zMm + w,
      })
    )
      return undefined;
  }
  return { minXmm: offers.startXmm - w, maxXmm: p.xMm, minZmm: p.zMm - w, maxZmm: p.zMm + w };
}

/** @param port - Independently read frontage station, at the same level as the finished floor.
 * @param westMm - Certified west face of the future shell in frame-local millimetres.
 * @returns A real indexed connector: opposite corners of each triangle determine its planar support. */
function makeConnector(port: SurveyedStation, westMm: number): HouseGroundConnector {
  const { xMm: x, yMm: y, zMm: z } = port,
    w = policy.doorHalfWidthMm;
  return {
    footprint: { minXmm: x, maxXmm: westMm, minZmm: z - w, maxZmm: z + w },
    from: { xMm: x, yMm: y, zMm: z },
    to: { xMm: westMm, yMm: y, zMm: z },
    halfWidthMm: w,
    // In right-handed XYZ, the projection below is clockwise in XZ when viewed as a 2D graph;
    // the corresponding 3D cross product points up. Each shared edge is present exactly once per face.
    positionsMm: [x, y, z - w, x, y, z + w, westMm, y, z + w, westMm, y, z - w],
    indices: [0, 1, 2, 0, 2, 3],
  };
}

/** @param tile - The emitted reference tile, not the sampler recipe or a synthetic height list.
 * @param placement - One already surveyed river-site offer (water/occupancy authority stays upstream).
 * @returns Detached geometry at the measured elevation, or a bounded diagnostic classification. */
function measure(tile: TerrainTile, placement: SitePlacement): Measurement {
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
  const road = readApproach(placement, ground.grid.spacingMm);
  if (!road) return "DisconnectedApproach";

  const west = port.xMm + policy.westInsetMm,
    center = port.zMm;
  const pad = {
    minXmm: west,
    maxXmm: west + policy.shellDepthMm,
    minZmm: center - policy.shellHalfWidthMm,
    maxZmm: center + policy.shellHalfWidthMm,
  };
  const eave = policy.roofOverhangMm;
  const roofBounds = {
    minXmm: pad.minXmm - eave,
    maxXmm: pad.maxXmm + eave,
    minZmm: pad.minZmm - eave,
    maxZmm: pad.maxZmm + eave,
  };
  const connector = makeConnector(port, west);
  if (!contains(parcel.footprint, roofBounds) || !contains(parcel.footprint, connector.footprint))
    return "InconsistentSite";
  // At zero step the surface and the finished floor must meet across the ENTIRE landing and
  // terminal strip. Four equal corner heights bound every point of the two affine cell faces.
  // Requiring the entire touched grid cell to be flat is conservative, not a general slope solver.
  if (!hasFlatRoadSupport(ground.grid, [road, connector.footprint, pad], port.yMm))
    return "UnsupportedSurface";
  return {
    version: riverHouseSitingVersion,
    frame: tile.frame,
    sourceDigest: parcel.sourceDigest,
    terrainDigest: tile.samplerDigest,
    siteWitness: placement.witness,
    pose: { frame: tile.frame, westMm: west, floorMm: port.yMm, centerZmm: center },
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
 * @param observe - Optional bounded diagnostics. @returns A provisional physical envelope or no
 * evidence; absence is NOT a proof that no house can be placed elsewhere. */
export function planRiverHouseSiting(
  tile: TerrainTile,
  placement: SitePlacement,
  observe?: SiteObserver,
): RiverHouseSiting | undefined {
  const result = observed("plan", observe, () => measure(tile, placement));
  return typeof result === "string" ? undefined : result;
}

/** @param tile - Fresh authoritative terrain. @param placement - Matching upstream river proof.
 * @param candidate - Framed locator and final emitted connector offered for publication.
 * @param observe - Optional OTel bridge. @returns Whether a bounded complete readback matches the
 * measured geometry exactly. A correct-looking port cannot excuse a folded face, gap, raised edge,
 * omitted vertex, moved roof or mismatched underlying tile. Shell aperture is verified separately. */
export function verifyRiverHouseSiting(
  tile: TerrainTile,
  placement: SitePlacement,
  candidate: unknown,
  observe?: SiteObserver,
): boolean {
  const result = observed("verify", observe, () => {
    const measured = measure(tile, placement);
    if (typeof measured === "string") return measured;
    // Compare only the admitted representation of this edition. Canonicalization also rejects
    // accessors, cycles, non-finite vertices and unknown oversized input before serialization.
    const limits = {
      maxBytes: 4096,
      maxDepth: 4,
      maxNodes: 96,
      maxArrayItems: 12,
      maxObjectFields: 12,
    };
    const expected = canonicalJson(measured, limits);
    try {
      return expected === canonicalJson(candidate, limits) ? measured : "GeometryMismatch";
    } catch (error) {
      if (error instanceof ContractFault) return "GeometryMismatch";
      throw error;
    }
  });
  return typeof result !== "string";
}
