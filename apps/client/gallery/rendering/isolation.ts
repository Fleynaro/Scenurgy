import type { AssetRig, GalleryMesh } from "@scenurgy/asset-sdk";

/** @param rig - Parent-first SDK joint order. @param index - Selected pivot.
 * @returns The subtree including its root. Undefined leaves the whole skin visible. */
export function subtree(rig: AssetRig, index: number) {
  if (!rig.joints[index]) throw RangeError("Unknown joint.");
  const branch = new Set([index]);
  rig.joints.forEach(({ parent }, i) => {
    if (branch.has(parent)) branch.add(i);
  });
  return branch;
}

/** @param source - One complete immutable draw. @param branch - Joint indices in the subtree.
 * @returns A topology-only mask for the inspection renderer. Ignore zero-weight slots.
 * Keep an entire triangle when any vertex is influenced, preserving the skinned transition
 * seam. Mixed-weight seams can therefore appear in two views of adjacent branches. */
export function influenced(source: GalleryMesh, branch: ReadonlySet<number>) {
  const { skin, indices } = source;
  const selected: number[] = [];
  if (!skin) return selected;
  /** @param index - Draw-local vertex. @returns Whether it moves under this chain. */
  function touches(index: number) {
    if (!skin) return false;
    for (let k = index * 4; k < index * 4 + 4; k++)
      if ((skin.weights[k] ?? 0) > 0 && branch.has(skin.indices[k] ?? -1)) return true;
    return false;
  }
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i] ?? 0,
      b = indices[i + 1] ?? 0,
      c = indices[i + 2] ?? 0;
    if (touches(a) || touches(b) || touches(c)) selected.push(a, b, c);
  }
  return selected;
}
