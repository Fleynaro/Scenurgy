import { composePoses, type LocalPose } from "@scenurgy/asset-sdk";
import {
  isMechanismFraction,
  mechanismAddressKey,
  validateMechanismManifest,
  type MechanismManifest,
  type MechanismOutput,
} from "@scenurgy/asset-sdk/mechanisms";
import { compileMechanismParts, type MechanismPose } from "./pose";

/** A relation between installed model-space delta frames. The owner of a
 * frame is independent of whether the current LOD has a draw for it. */
export interface MechanismParentLink {
  readonly part: string;
  readonly parent: string;
}

const identity: LocalPose = { position: [0, 0, 0], rotation: [0, 0, 0, 1] };

function hierarchy(links: readonly MechanismParentLink[]) {
  if (links.length > 4096) throw Error("Too many mechanism parent links");
  const parents = new Map<string, string>();
  const children = new Map<string, string[]>();
  const nodes = new Set<string>();
  for (const { part, parent } of links) {
    if (
      typeof part !== "string" ||
      typeof parent !== "string" ||
      !part ||
      !parent ||
      part.length > 512 ||
      parent.length > 512 ||
      parents.has(part)
    )
      throw Error("Invalid mechanism parent link");
    parents.set(part, parent);
    nodes.add(part);
    nodes.add(parent);
    const siblings = children.get(parent) ?? [];
    siblings.push(part);
    children.set(parent, siblings);
  }
  for (const node of nodes) {
    const seen = new Set([node]);
    for (let parent = parents.get(node); parent !== undefined; parent = parents.get(parent)) {
      if (seen.has(parent) || seen.size > 8) throw Error("Invalid mechanism hierarchy");
      seen.add(parent);
    }
  }
  return { parents, children, nodes };
}

/** Bounded retained topology shared by renderer and game hosts. Local poses
 * are as-built deltas expressed in model coordinates, not mesh pivots. */
export function createRigidPoseHierarchy(links: readonly MechanismParentLink[]) {
  const { parents, children, nodes } = hierarchy(links);
  const local = new Map<string, LocalPose>();
  const dirty = new Set<string>();
  function invalidate(part: string) {
    if (dirty.has(part)) return;
    dirty.add(part);
    for (const child of children.get(part) ?? []) invalidate(child);
  }
  function world(part: string): LocalPose {
    const parent = parents.get(part);
    const pose = local.get(part) ?? identity;
    return parent === undefined ? pose : composePoses(world(parent), pose);
  }
  return {
    stage(pose: MechanismPose) {
      if (!nodes.has(pose.part)) return false;
      if (pose.linear) throw Error("Rigid motion hierarchy cannot contain an axial scale");
      local.set(pose.part, { position: pose.translation, rotation: pose.rotation });
      invalidate(pose.part);
      return true;
    },
    flush(place: (pose: MechanismPose) => void) {
      for (const part of dirty) {
        const pose = world(part);
        place({ part, translation: pose.position, rotation: pose.rotation });
      }
      dirty.clear();
    },
  };
}

/** Compile once per admitted asset instance. The authoritative host supplies
 * resolved channel values from its own fixed tick, measured travel or physics.
 * This is a pure pose sampling interface, not permission to bypass named
 * destinations or to mutate World. It does not rebuild or drive contact. */
export function compileDirectMechanismRig(
  manifest: MechanismManifest,
  links: readonly MechanismParentLink[] = [],
) {
  validateMechanismManifest(manifest);
  const frames = createRigidPoseHierarchy(links);
  const chainParts = new Set(links.flatMap(({ part, parent }) => [part, parent]));
  const controls = new Map<
    string,
    { initial: number; parts: readonly ((f: number) => MechanismPose)[] }
  >();
  for (const c of manifest.controls) {
    const outputs = new Map<string, MechanismOutput[]>();
    for (const op of c.outputs) {
      if (op.kind === "axialScale" && chainParts.has(op.part))
        throw Error("Rigid motion hierarchy cannot contain an axial scale");
      const sequence = outputs.get(op.part) ?? [];
      sequence.push(op);
      outputs.set(op.part, sequence);
    }
    controls.set(mechanismAddressKey(c), {
      initial: c.initial,
      parts: compileMechanismParts(outputs, c.initial),
    });
  }
  return {
    sample(fractions: ReadonlyMap<string, number>): readonly MechanismPose[] {
      for (const [key, fraction] of fractions) {
        if (!controls.has(key)) throw Error("Unknown mechanism address " + key);
        if (!isMechanismFraction(fraction)) throw Error("Invalid sampled fraction");
      }
      const result: MechanismPose[] = [];
      for (const [key, control] of controls)
        for (const at of control.parts) {
          const pose = at(fractions.get(key) ?? control.initial);
          if (!frames.stage(pose)) result.push(pose);
        }
      frames.flush((pose) => result.push(pose));
      return result;
    },
  };
}

/** Signed cumulative turns to a positive full rotation fraction. Derive
 * turns as travelled metres / circumference, or by dividing radians by τ.
 * Only a declared periodic 2π output may wrap without a visible jump. */
export function cyclicMechanismFraction(turns: number): number {
  if (!Number.isFinite(turns)) throw Error("Invalid cumulative turns");
  const phase = turns % 1;
  return phase < 0 ? (1 + phase) % 1 : Math.abs(phase);
}
