import type { AssetBounds } from "@scenurgy/asset-sdk";
import type { OpticalTriangle } from "./geometry";

/** Static reference BVH. Leaf bounds enclose actual triangles; they never establish blocking. */
export type PatchNode =
  | {
      readonly bounds: AssetBounds;
      readonly kind: "leaf";
      readonly triangles: readonly OpticalTriangle[];
    }
  | {
      readonly bounds: AssetBounds;
      readonly kind: "branch";
      readonly left: PatchNode;
      readonly right: PatchNode;
    };

/**
 * Build a balanced median split along the largest measured axis; coincident
 * centroids still split by count, keeping depth logarithmic. Scope and input
 * triangle limits are enforced at capture, not inferred from a camera frustum.
 * @param triangles - Detached, finite optical triangles in the common frame.
 * @returns Root of the private broad phase; no nodes for a known empty patch set.
 */
export function buildPatchIndex(triangles: readonly OpticalTriangle[]): PatchNode | undefined {
  if (triangles.length === 0) return undefined;
  const build = (rows: OpticalTriangle[]): PatchNode => {
    const min: [number, number, number] = [Infinity, Infinity, Infinity],
      max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
    for (const row of rows)
      for (const axis of [0, 1, 2] as const) {
        min[axis] = Math.min(min[axis], row.bounds.min[axis]);
        max[axis] = Math.max(max[axis], row.bounds.max[axis]);
      }
    if (rows.length <= 8) return { kind: "leaf", bounds: { min, max }, triangles: rows };
    let axis: 0 | 1 | 2 = 0;
    for (const other of [1, 2] as const)
      if (max[other] - min[other] > max[axis] - min[axis]) axis = other;
    rows.sort(
      (a, b) => a.bounds.min[axis] + a.bounds.max[axis] - b.bounds.min[axis] - b.bounds.max[axis],
    );
    const middle = Math.floor(rows.length / 2);
    return {
      kind: "branch",
      bounds: { min, max },
      left: build(rows.slice(0, middle)),
      right: build(rows.slice(middle)),
    };
  };
  return build([...triangles]);
}
