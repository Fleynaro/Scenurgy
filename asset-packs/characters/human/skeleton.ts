import type { RigJoint } from "@scenurgy/asset-sdk";
import { joints } from "./generated";

/** Bind a separately authored humanoid to the same parent-first 61 channels as Ara.
 * The registration exposes only anatomy names and parents, never body vertices,
 * vertex weights or a mesh. @param pivot Absolute metre pivot for each requested
 * joint. @returns New, independently owned native skeleton. */
export function bindHumanoidSkeleton(pivot: (id: string) => RigJoint["at"]): RigJoint[] {
  const slots = new Map<string, number>();
  return joints.map(([id, parent], i) => {
    const index = parent === null ? -1 : slots.get(parent);
    const at = pivot(id);
    if (index === undefined || slots.has(id) || at.some((n) => !Number.isFinite(n)))
      throw new Error("Unbound humanoid joint " + id);
    slots.set(id, i);
    return { id, parent: index, at };
  });
}
