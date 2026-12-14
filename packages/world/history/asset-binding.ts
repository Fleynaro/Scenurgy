import { applyPose, validatePreparedAsset } from "@scenurgy/asset-sdk";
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

/** @param binding - Immutable initial construction and rigid asset-to-frame pose.
 * @returns Conservative metre-space extrema in the named frame. A tilted asset's local Y axis
 * can contribute to both horizontal extents, so all eight corners participate in this transform. */
export function occupiedAssetBounds(binding: AssetBinding) {
  const { min, max } = validatePreparedAsset(binding.recipe).construction.bounds;
  const corners = [min[0], max[0]].flatMap((x) =>
    [min[1], max[1]].flatMap((y) =>
      [min[2], max[2]].map((z) => applyPose([x, y, z], binding.pose)),
    ),
  );
  const interval = (axis: 0 | 1 | 2): readonly [number, number] => {
    const values = corners.map((point) => point[axis]);
    // Finite package coordinates and a valid unit quaternion can still overflow intermediate
    // products or the final translation. A NaN interval would compare clear against every
    // neighbor. Protect the full finite axis while retaining bounds on the axes we can measure.
    return values.every(Number.isFinite)
      ? [Math.min(...values), Math.max(...values)]
      : [-Number.MAX_VALUE, Number.MAX_VALUE];
  };
  const x = interval(0),
    y = interval(1),
    z = interval(2);
  return { min: [x[0], y[0], z[0]] as const, max: [x[1], y[1], z[1]] as const };
}
