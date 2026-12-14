import {
  parseSymbol,
  type LocalId,
  type PackPin,
  type QualifiedSymbol,
  type Vec2,
} from "@scenurgy/contracts";
import type { BuiltAsset } from "./geometry";
import type { AssetRecipeRecord, PreparedAsset } from "./provider";

/** A right-handed seat with +Y up and +Z into the room. The recipient's
 * actual rear faces oppose +Z and are normalised to zero in its port frame. */
export const verticalBearing = parseSymbol("mount:vertical-bearing.v1", "");
export const verticalBearingRecipeField = parseSymbol("mount:rear-window.v1", "");

export interface VerticalPatch {
  /** Positive XY rectangle in the chosen local frame, in metres. */
  readonly min: Vec2;
  readonly max: Vec2;
}

/** One native assembly and its two independent tiers. This descriptor
 * does not grant a relationship, support lease, placement or real light. */
export interface VerticalMountCandidate {
  readonly recipe: PreparedAsset;
  readonly near: BuiltAsset;
  readonly far: BuiltAsset;
  readonly port: LocalId;
  readonly bearing: VerticalPatch;
}

/** Exact reference output alongside the two independent port-preserving tiers. */
export interface VerticalMountReference extends VerticalMountCandidate {
  readonly reference: BuiltAsset;
}

/** Trusted provider-owned reconstruction of its exact pinned recipe. This is
 * not script or geometry supplied by the Director and grants no World writes. */
export interface VerticalMountMaterializer {
  readonly provider: QualifiedSymbol;
  readonly output: QualifiedSymbol;
  readonly pin: PackPin;
  reopen(
    recipe: AssetRecipeRecord,
    signal?: AbortSignal,
  ): Promise<VerticalMountReference | undefined>;
}
