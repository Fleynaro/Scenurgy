import type { AssetRecipeRecord, LocalPose } from "@scenurgy/asset-sdk";
import type { DurableId } from "@scenurgy/contracts";

/** Initial asset placement and exact recipe accepted by the World writer. */
export interface AssetBinding {
  /** Persistence format of the binding, separate from the provider recipe version. */
  readonly schemaVersion: 1;
  /** Stable logical entity whose construction owns these local parts. */
  readonly owner: DurableId;
  /** Reference frame in which the initial placement was checked. */
  readonly frame: DurableId;
  /** Asset-to-frame transform in metres and a unit XYZW quaternion. */
  readonly pose: LocalPose;
  /** Complete pinned preparation, including the provider's native recipe fields. */
  readonly recipe: AssetRecipeRecord;
}

/** Exact asset publication permission issued by the host for a fenced intent. */
export interface AssetBindingGrant {
  /** Entity eligible for its initial construction binding. */
  readonly owner: DurableId;
  /** Frame in which the host allows the placement to be verified. */
  readonly frame: DurableId;
  /** Provider operation eligible for verification and publication. */
  readonly provider: AssetRecipeRecord["provider"];
  /** Exact installed package for the authorized operation. */
  readonly packageDigest: string;
}
