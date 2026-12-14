import type { DurableId, SurfaceCell } from "@scenurgy/contracts";
import type {
  RiverFootprint,
  RiverReachMesh,
  RiverReachRequest,
  TerrainTile,
} from "@scenurgy/nature-pack";
import type { ProtectedRect } from "../../../infrastructure/ground-approach";
import type { OperationObservation } from "@scenurgy/telemetry";

/** The pins identify the complete materializer + support survey, not just the pack's mesh recipe. */
export const supportedPavementAccessVersion = "spatial:supported-pavement-access/v1";
export const spanningDeckAccessVersion = "spatial:spanning-deck-access/v1";

/** A requested straight passage in frame millimetres. No scenario, selected material or provider
 * name is part of an access requirement. These editions support increasing X, not general paths. */
export interface AccessPassage {
  readonly frame: DurableId;
  readonly startXmm: number;
  readonly endXmm: number;
  readonly centerZmm: number;
  /** Width of the continuous unobstructed strip, excluding guard rails and shoulders. */
  readonly minWidthMm: number;
  /** Optional closed horizontal limit on the *whole* construction, not just its traversable strip.
   * If absent, result geometry is still only a proposal; it carries no construction authorization. */
  readonly envelope?: ProtectedRect & {
    /** Optional signed vertical limits, including buried foundations and the tops of the guards. */
    readonly minYmm?: number;
    readonly maxYmm?: number;
  };
}

/** The terrain and inventory come from one authoritative scoped read. A boolean describes survey
 * completeness, never whether the passage is wet. Submitted exclusions are not accepted without
 * independent readback of their own water triangles against this same terrain. */
export interface AccessSurvey {
  readonly tile: TerrainTile;
  /** All water that can affect the complete addressed tile has been enumerated. */
  readonly waterComplete: boolean;
  readonly waters: readonly {
    readonly mesh: RiverReachMesh;
    readonly wet: RiverFootprint;
    readonly request: RiverReachRequest;
  }[];
}

/** Measured, finite static geometry only. This says nothing about undisclosed obstacles, loads,
 * off-tile connectivity, future water levels, native residency or a character's traversal. */
export interface AccessProof {
  /** Exact installed algorithm and readback edition, including independent packs. */
  readonly providerVersion: string;
  readonly frame: DurableId;
  readonly cell: SurfaceCell;
  readonly groundPin: string;
  readonly startXmm: number;
  readonly endXmm: number;
  readonly centerZmm: number;
  readonly clearWidthMm: number;
  readonly groundMm: number;
  readonly floorMm: number;
  /** Extrema read directly from both the verified material and separately indexed contact mesh. */
  readonly minYmm: number;
  readonly maxYmm: number;
  readonly lengthMm: number;
  /** Includes every shoulder, footing and rail. Do not reserve only the walkable width. */
  readonly footprint: ProtectedRect;
  /** One continuous substrate for paving, or the two full-width dry deck bearings. */
  readonly bearings: readonly ProtectedRect[];
  /** Closed water exclusions independently joined to the same terrain and tile. */
  readonly waterFootprints: readonly RiverFootprint[];
}

export type AccessReason =
  | "RequestShape"
  | "ConstructionEnvelope"
  | "Frame"
  | "GroundMesh"
  | "GroundCoverage"
  | "LevelSupport"
  | "WaterInventory"
  | "WaterEvidence"
  | "WetSupport"
  | "WaterClearance"
  | "GroundEncroachment"
  | "ProviderDomain"
  | "MaterialOrContact";
export interface AccessRefusal {
  /** Rejected excludes only this assignment. Unknown or a spent bound is not a physical cut. */
  readonly kind: "Unknown" | "Rejected" | "BudgetExceeded";
  readonly reason: AccessReason;
}
export type AccessResult<Mesh> =
  | AccessRefusal
  | { readonly kind: "Verified"; readonly proof: AccessProof; readonly mesh: Mesh };
export type AccessObserver = (operation: string) => Pick<OperationObservation, "finish">;

/** @param kind - Which fact can be concluded for this *one* candidate.
 * @param reason - Low-cardinality diagnostic; it cannot create semantic facts.
 * @returns A refusal carrying no stale or partially built geometry. */
export const refuse = (kind: AccessRefusal["kind"], reason: AccessReason): AccessRefusal => ({
  kind,
  reason,
});

/** @param passage - Origin and axis in the named world frame. @param widthMm - Whole physical width.
 * @param start - Assigned start of this part. @param end - Assigned end.
 * @returns The closed XZ projection, in signed frame millimetres. */
export function strip(
  passage: AccessPassage,
  widthMm: number,
  start = passage.startXmm,
  end = passage.endXmm,
): ProtectedRect {
  return {
    minXmm: start,
    maxXmm: end,
    minZmm: passage.centerZmm - widthMm / 2,
    maxZmm: passage.centerZmm + widthMm / 2,
  };
}

/** @param outer - Authoritative granted or surveyed closed bounds. @param inner - Actual part.
 * @returns Complete inclusion; an invalid envelope must never become permission. */
export function contains(outer: ProtectedRect, inner: ProtectedRect): boolean {
  return (
    [outer.minXmm, outer.maxXmm, outer.minZmm, outer.maxZmm].every(Number.isSafeInteger) &&
    outer.minXmm <= inner.minXmm &&
    inner.maxXmm <= outer.maxXmm &&
    outer.minZmm <= inner.minZmm &&
    inner.maxZmm <= outer.maxZmm
  );
}
