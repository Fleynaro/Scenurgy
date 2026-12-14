import type { GalleryMotionParent } from "@scenurgy/asset-sdk";
import type { MechanismManifest, MechanismControl } from "@scenurgy/asset-sdk/mechanisms";
import { mechanismAddressKey } from "@scenurgy/asset-sdk/mechanisms";
import { createRigidPoseHierarchy } from "@scenurgy/asset-runtime/mechanisms";
import { routes } from "./continuity";

/** Build only explicitly linked rigid chains admitted by the worker. Do not
 * parent one Babylon mesh to another: hiding or isolating a painted carrier
 * would then also hide every descendant, and a change in draw order would
 * change the pose. A local delta is measured from the as-built mesh. */
export function motionFrames(
  links: readonly GalleryMotionParent[] | undefined,
  manifest: MechanismManifest | undefined,
) {
  if (!links?.length) return;
  const up = new Map(links.map(({ part, parent }) => [part, parent] as const));
  const nodes = new Set(links.flatMap(({ part, parent }) => [part, parent]));
  const state = createRigidPoseHierarchy(links);
  const paths = new Map<string, string>();
  for (const control of manifest?.controls ?? []) {
    for (const [part, route] of routes(control))
      if (nodes.has(part))
        paths.set(part, JSON.stringify([mechanismAddressKey(control), control.initial, route]));
  }
  return {
    signature(control: MechanismControl) {
      // A handoff must not carry a child's pose onto a different moving frame.
      const dependencies: string[] = [];
      for (const { part } of control.outputs) {
        const path: string[] = [];
        for (let id = up.get(part); id; id = up.get(id))
          path.push(JSON.stringify([id, paths.get(id)]));
        if (path.length) dependencies.push(JSON.stringify([part, ...path]));
      }
      return dependencies.sort();
    },
    stage: state.stage,
    flush: state.flush,
  };
}
