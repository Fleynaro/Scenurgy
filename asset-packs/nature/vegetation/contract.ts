import type { DurableId, SurfaceCell, WorldSeed, surfaceGridVersion } from "@scenurgy/contracts";
import type { OperationObservation } from "@scenurgy/telemetry";

/** All four keyed draws, whole-metre quantization and the competition rule belong to this version. */
export const vegetationVersion = "nature:vegetation-scatter/v1";

/** A reusable proposal policy, not a committed tree count or a target canopy percentage. */
export interface VegetationRecipe {
  readonly frame: DurableId;
  readonly seed: WorldSeed;
  /** World-relative distribution name. Changing the instance frame changes identity, not variation. */
  readonly featureKey: string;
  /** Inclusive trunk radius range; v1 supports 1..32,000 integer millimetres. */
  readonly minRadiusMm: number;
  readonly maxRadiusMm: number;
  /** Minimum centre distance; the sum of both trunk radii is also enforced. */
  readonly minSpacingMm: number;
  /** Maximum supported integer rise/run in parts per thousand. Zero admits only level ground. */
  readonly maxSlopePermille: number;
}

/** A result describes the whole closed trunk disc for exclusions, the centre for height/slope. */
export type VegetationGroundSample =
  | { readonly kind: "Supported"; readonly heightMm: number; readonly slopePermille: number }
  | { readonly kind: "Wet" | "Protected" | "Unsupported" };

/** Worker-local read projection of authoritative, finalized inputs, never a World writer. */
export interface VegetationGround {
  readonly frame: DurableId;
  /** SHA-256 pin covering density, finalized height/support and all exclusions, including empty queries. */
  readonly digest: string;
  /** @param cell - Owner or halo cell. @returns 0..64 attempts, or undefined if density is unknown. */
  attempts(cell: SurfaceCell): number | undefined;
  /** @param xM - Frame-space whole metres. @param zM - Frame-space whole metres.
   * @param radiusMm - Closed trunk footprint radius. @returns Undefined if context is missing, not dry ground.
   */
  sample(xM: number, zM: number, radiusMm: number): VegetationGroundSample | undefined;
}

/** Emitted proposal: identity survives density edits, surface edits, request order, LOD and residency. */
export interface VegetationCandidate {
  /** Pinned distribution-scope digest plus signed owner X/Z and source ordinal, not the random priority. */
  readonly key: string;
  readonly ordinal: number;
  /** Centre in the result's frame; never tile-relative or floating presentation coordinates. */
  readonly xM: number;
  readonly zM: number;
  readonly heightMm: number;
  readonly radiusMm: number;
  readonly priority: number;
}

/** Worker-produced candidates and version pins. IDs are not authority to spawn entities. */
export interface VegetationTile {
  readonly version: typeof vegetationVersion;
  readonly grid: typeof surfaceGridVersion;
  readonly frame: DurableId;
  readonly owner: SurfaceCell;
  readonly recipeDigest: string;
  readonly groundDigest: string;
  readonly candidates: readonly VegetationCandidate[];
}

/** Host-reconstructed transport binding, never data supplied by the received tile. */
export interface VegetationTileBinding
  extends Pick<VegetationTile, "frame" | "owner" | "recipeDigest" | "groundDigest"> {
  /** Exact distribution namespace. A different named distribution can produce a
   * correctly shaped feature key with the same signed coordinates and ordinal. */
  readonly featureScope: string;
}

/** Independent host caps; no failed job returns partial results or silently weakens spacing. */
export interface VegetationOptions {
  /** Includes both accepted and ineligible attempts in the halo. Absolute v1 ceiling: 9 × 64. */
  readonly maxAttempts?: number;
  /** Upper bound on owner × eligible-neighbor scans. Absolute v1 ceiling: 64 × 576. */
  readonly maxComparisons?: number;
  readonly observe?: (
    phase: "nature.vegetation.distribute",
  ) => Pick<OperationObservation, "finish">;
}

/** Identifies the missing bounded read so the host can acquire it or defer, never infer infeasibility. */
export type MissingVegetationRead =
  | { readonly kind: "Density"; readonly cell: SurfaceCell }
  | {
      readonly kind: "Footprint";
      readonly xM: number;
      readonly zM: number;
      readonly radiusMm: number;
    };

/** A missing snapshot read is not a malformed recipe, a known exclusion or an empty tile. */
export class VegetationContextMissing extends Error {
  /** @param read - Location of the first unavailable read in deterministic visit order. */
  public constructor(public readonly read: MissingVegetationRead) {
    super("Vegetation ground projection does not cover the requested read");
    this.name = "VegetationContextMissing";
  }
}
