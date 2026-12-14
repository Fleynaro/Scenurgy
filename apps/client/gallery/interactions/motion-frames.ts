import { composePoses, type GalleryMotionParent, type LocalPose } from "@scenurgy/asset-sdk";
import type { MechanismManifest, MechanismControl } from "@scenurgy/asset-sdk/mechanisms";
import { mechanismAddressKey } from "@scenurgy/asset-sdk/mechanisms";
import type { MechanismPose } from "@scenurgy/asset-runtime/mechanisms";
import { routes } from "./continuity";

const identity: LocalPose = { position: [0, 0, 0], rotation: [0, 0, 0, 1] };

/** Build only explicitly linked rigid chains admitted by the worker. Do not
 * parent one Babylon mesh to another: hiding or isolating a painted carrier
 * would then also hide every descendant, and a change in draw order would
 * change the pose. A local delta is measured from the as-built mesh. */
export function motionFrames(
  links: readonly GalleryMotionParent[] | undefined,
  manifest: MechanismManifest | undefined,
) {
  if (!links?.length) return;
  const up = new Map<string, string>(),
    children = new Map<string, string[]>(),
    nodes = new Set<string>();
  for (const { part, parent } of links) {
    up.set(part, parent);
    nodes.add(part);
    nodes.add(parent);
    const list = children.get(parent) ?? [];
    list.push(part);
    children.set(parent, list);
  }
  const paths = new Map<string, string>();
  for (const control of manifest?.controls ?? []) {
    for (const [part, route] of routes(control))
      if (nodes.has(part))
        paths.set(part, JSON.stringify([mechanismAddressKey(control), control.initial, route]));
  }
  const local = new Map<string, LocalPose>(),
    dirty = new Set<string>();
  function invalidate(part: string) {
    if (dirty.has(part)) return;
    dirty.add(part);
    for (const child of children.get(part) ?? []) invalidate(child);
  }
  /** The worker rejects cycles and depths above eight. Computing only dirty
   * paths avoids visiting independent siblings during a single stroke. */
  function world(part: string): LocalPose {
    const parent = up.get(part),
      pose = local.get(part) ?? identity;
    return parent ? composePoses(world(parent), pose) : pose;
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
    stage(pose: MechanismPose) {
      if (!nodes.has(pose.part)) return false;
      local.set(pose.part, { position: pose.translation, rotation: pose.rotation });
      invalidate(pose.part);
      return true;
    },
    flush(place: (pose: MechanismPose) => void) {
      // Resolve after every changed actuator has been sampled for this tick:
      // updating the base before the child must give the same answer as after.
      for (const part of dirty) {
        const pose = world(part);
        place({ part, translation: pose.position, rotation: pose.rotation });
      }
      dirty.clear();
    },
  };
}
