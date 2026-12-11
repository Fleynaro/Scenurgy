import type { DurableId } from "@scenurgy/contracts";
import type { OperationObservation } from "@scenurgy/telemetry";
import type {
  GridHeading,
  GroundHeightGrid,
  ProtectedRect,
  SurveyedStation,
} from "../infrastructure/ground-approach";
import { certifyParcel } from "./parcel-proof";

/** Changing metric, boundary ownership or surface interpolation requires a fresh provider pin. */
export const parcelSiteVersion = "settlement:surveyed-parcel/v1";

/**
 * Single framed, host-pinned ground and exclusion snapshot. Use triangulatedCells ONLY
 * after the host verifies two affine triangles using exactly the four grid corners per
 * cell. Either diagonal works. Point samples, holes and unverified topology are not proof.
 * A complete exclusion list includes every conservative water/manual envelope intersecting
 * this closed survey, even if an object's canonical owner is outside it.
 */
export interface ParcelGroundSurvey extends GroundHeightGrid {
  readonly surface: "triangulatedCells" | "unverified";
}

/** One exact lot assignment, not an exhaustive description of all buildable land. */
export interface ParcelSiteRequest {
  /** Scope and digest refer to the independently accepted immutable survey. */
  readonly frame: DurableId;
  readonly sourceDigest: string;
  /** Closed XZ boundary in frame-local integer millimetres, on surveyed grid lines. */
  readonly footprint: ProtectedRect;
  /** Outward normal of the one requested entrance, not direction of incoming travel. */
  readonly frontage: GridHeading;
  /** Centre of the opening, at a surveyed node on the requested edge. */
  readonly accessXmm: number;
  readonly accessZmm: number;
  /** Positive half-width along that edge; the whole opening must fit, including endpoints. */
  readonly accessHalfWidthMm: number;
  /** Minimum Euclidean distance to the closed protected envelopes; even zero forbids touching. */
  readonly minSetbackMm: number;
  /** Largest allowed elevation range over the entire closed footprint, in millimetres. */
  readonly maxReliefMm: number;
}

/** Geometry offered to another specialist. This is not a building, driveway or reservation. */
export interface ParcelSite {
  readonly frame: DurableId;
  readonly sourceDigest: string;
  readonly footprint: ProtectedRect;
  /** Height belongs to the measured ground node in the same survey as the footprint. */
  readonly access: SurveyedStation & {
    readonly outward: GridHeading;
    readonly halfWidthMm: number;
  };
}

/** Both independent hard ceilings and these caller limits apply before touching bulk survey data. */
export interface ParcelSiteLimits {
  /** Number of grid vertex slots admitted, including those outside the candidate. */
  readonly maxSamples: number;
  /** Number of closed water or manual exclusion envelopes admitted. */
  readonly maxProtected: number;
  /** One bounded terminal observation per plan/check, never one per lattice node. */
  readonly observe?: (
    name: "settlement.parcel.plan" | "settlement.parcel.verify",
  ) => Pick<OperationObservation, "finish">;
}

/** A rejection applies only to this exact rectangle, access assignment and pinned context. */
export type ParcelSiteResult =
  | {
      readonly kind: "Verified";
      readonly site: ParcelSite;
      /** Exact extrema over all affine faces in this footprint; not structural bearing strength. */
      readonly minHeightMm: number;
      readonly maxHeightMm: number;
      /** Squared mm to the nearest listed envelope as an exact unsigned decimal. Null means none listed, not infinite global clearance. */
      readonly listedClearanceSquaredMm2: string | null;
    }
  | {
      readonly kind: "Rejected";
      readonly reason: "Geometry" | "Frontage" | "Setback" | "Relief" | "AccessHeight";
    }
  | {
      readonly kind: "Unknown";
      readonly reason:
        | "Provenance"
        | "Coverage"
        | "Reservations"
        | "Surface"
        | "Resolution"
        | "Heights";
    }
  | { readonly kind: "BudgetExceeded"; readonly reason: "Samples" | "Reservations" };

/**
 * Prepare one provisional rectangular footprint and measured access port, without writing World.
 * @param grid - Complete, scoped ground/obstruction evidence or an explicit gap.
 * @param request - One assigned site hypothesis and the hard acceptance criteria.
 * @param limits - Host bounds and optional parented OpenTelemetry hook.
 * @returns Owned geometry and measured extrema, or a scoped non-success.
 */
export function planParcelSite(
  grid: ParcelGroundSurvey,
  request: ParcelSiteRequest,
  limits: ParcelSiteLimits,
): ParcelSiteResult {
  return certifyParcel("plan", grid, request, undefined, limits);
}

/**
 * Read back the actual geometry offered by a builder before the coordinator accepts a site.
 * Does not consume planner metrics, hidden candidate state or a previous success flag.
 * @param grid - The independently accepted current survey, not data selected by the candidate.
 * @param request - Authoritative hard bounds, chosen assignment and expected survey pin.
 * @param candidate - Final framed footprint and access geometry to check against those inputs.
 * @param limits - Host limits; no partial witness on exhaustion.
 * @returns A freshly measured, detached witness; a moved boundary or forged port cannot pass.
 */
export function verifyParcelSite(
  grid: ParcelGroundSurvey,
  request: ParcelSiteRequest,
  candidate: ParcelSite,
  limits: ParcelSiteLimits,
): ParcelSiteResult {
  return certifyParcel("verify", grid, request, candidate, limits);
}
