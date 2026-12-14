import { applyPose, type GalleryModel } from "@scenurgy/asset-sdk";
import type { MechanismPose } from "@scenurgy/asset-runtime/mechanisms";

/** @param start - The real partitioned model used by the view, before movement.
 * @param poses - Retained renderer deltas at the desired tick.
 * @param end - Independently rebuilt geometry at the requested authored pose.
 * @returns Maximum coordinate error in metres across every indexed triangle,
 * including stationary members. These fixtures preserve topology when posing.
 * Refuse drift in ownership or triangle counts instead of comparing by bounds. */
export function rigidPoseError(
  start: GalleryModel,
  poses: readonly MechanismPose[],
  end: GalleryModel,
) {
  const motion = new Map(poses.map((pose) => [pose.part, pose]));
  if (start.meshes.length !== end.meshes.length) throw Error("Changed partitions");
  let error = 0;
  for (const [i, source] of start.meshes.entries()) {
    const oracle = end.meshes[i];
    if (!oracle || source.indices.length !== oracle.indices.length || source.part !== oracle.part)
      throw Error("Changed retained owner or triangle count");
    const pose = motion.get(source.surfaces?.[0]?.part ?? source.part);
    if (pose?.linear) throw Error("Expected rigid motion");
    for (let k = 0; k < source.indices.length; k++) {
      const index = 3 * Number(source.indices[k]),
        other = 3 * Number(oracle.indices[k]);
      const before = [
        Number(source.positions[index]),
        Number(source.positions[index + 1]),
        Number(source.positions[index + 2]),
      ] as const;
      const after = pose
        ? applyPose(before, { position: pose.translation, rotation: pose.rotation })
        : before;
      for (const j of [0, 1, 2] as const)
        error = Math.max(error, Math.abs(after[j] - Number(oracle.positions[other + j])));
    }
  }
  return error;
}

/** @param model - Real display model after partitioning.
 * @param part - Exact semantic owner (not necessarily the batch representative).
 * @param poses - Optional retained frame deltas.
 * @returns The member's indexed positions, after applying its actual rigid pose. */
export function retainedMember(
  model: GalleryModel,
  part: string,
  poses: readonly MechanismPose[] = [],
) {
  const pose = poses.find((o) => o.part === part);
  if (pose?.linear) throw Error("Expected rigid member");
  const points: (readonly [number, number, number])[] = [];
  for (const mesh of model.meshes) {
    const ranges = mesh.surfaces?.length
      ? mesh.surfaces
      : [{ part: mesh.part, firstIndex: 0, indexCount: mesh.indices.length }];
    for (const range of ranges) {
      if (range.part !== part) continue;
      const unique = new Set<number>();
      for (let i = range.firstIndex; i < range.firstIndex + range.indexCount; i++) {
        const index = 3 * Number(mesh.indices[i]);
        if (unique.has(index)) continue;
        unique.add(index);
        const p = mesh.positions;
        const xyz = [Number(p[index]), Number(p[index + 1]), Number(p[index + 2])] as const;
        points.push(
          pose ? applyPose(xyz, { position: pose.translation, rotation: pose.rotation }) : xyz,
        );
      }
    }
  }
  if (!points.length) throw Error("Missing surveyed geometry for " + part);
  return points;
}
