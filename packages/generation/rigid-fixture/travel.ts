import {
  composePoses,
  type AssetBounds,
  type AssetConstruction,
  type AssetPart,
  type BuiltAsset,
  type LocalPose,
} from "@scenurgy/asset-sdk";
import {
  compileRigidStroke,
  type RigidStroke,
  type MechanismManifest,
  type MechanismControl,
  type MechanismOutput,
} from "@scenurgy/asset-sdk/mechanisms";
import type { Vec3 } from "@scenurgy/contracts";

const axes = [0, 1, 2] as const;

/** The same swept point proof covers a native body's bounding sphere and
 * each corner of a leaf's rest box. Pointwise containment is sufficient
 * since a rigid motion takes any convex combination to that combination
 * of the transformed points at the same time. */
function contained(bounds: AssetBounds, stroke: RigidStroke, point: Vec3, radius: number) {
  const { min, max } = stroke(point);
  return axes.every((i) => min[i] - radius >= bounds.min[i] && max[i] + radius <= bounds.max[i]);
}

/**
 * An isolated World may lease only a fully measured moving installation.
 * Require real output faces for every driven leaf and a solid box for each
 * joint; detail trim need not acquire an independent body. Reuse a single
 * slot lookup and visit each indexed range once on build/restore, not per tick.
 */
export function fitsFixtureScope(
  {
    prepared,
    built,
  }: {
    readonly prepared: {
      readonly mechanisms: MechanismManifest;
      readonly construction: AssetConstruction;
    };
    readonly built: BuiltAsset;
  },
  scope: AssetBounds,
) {
  const { construction, mechanisms } = prepared;
  if (
    !mechanisms.controls.length ||
    axes.some(
      (i) => construction.bounds.min[i] < scope.min[i] || construction.bounds.max[i] > scope.max[i],
    )
  )
    return false;
  const motions = new Map<string, { stroke: RigidStroke; control: MechanismControl }>();
  for (const control of mechanisms.controls) {
    const chains = new Map<string, MechanismOutput[]>();
    for (const output of control.outputs) {
      const chain = chains.get(output.part);
      if (chain) chain.push(output);
      else chains.set(output.part, [output]);
    }
    for (const [owner, chain] of chains) {
      const stroke = compileRigidStroke(chain, control.initial);
      if (!stroke || motions.has(owner)) return false;
      motions.set(owner, { stroke, control });
    }
  }

  // Replay construction poses rather than assuming a root-centred, axis-
  // aligned cabinet. A joint may move angled rails, each with its own box,
  // or have several off-centre contact proxies below the controlled member.
  const parts = new Map<string, AssetPart>(construction.parts.map((part) => [part.id, part]));
  interface Frame {
    readonly pose: LocalPose;
    readonly driver: string | undefined;
  }
  const frames = new Map<string, Frame>();
  const structural = new Set<MechanismControl>();
  for (const body of construction.colliders) {
    if (body.response === "none") continue;
    let key: string | undefined = body.part;
    const path: AssetPart[] = [];
    while (key !== undefined && !frames.has(key)) {
      const member = parts.get(key);
      if (!member || path.length >= parts.size) return false;
      path.push(member);
      key = member.parent;
    }
    let parent = key === undefined ? undefined : frames.get(key);
    for (const part of path.reverse()) {
      const moving = motions.has(part.id);
      // Multiple moving ancestors would apply unrelated rest-frame deltas
      // to the same box; this fixture contract has no such composition.
      if (moving && parent?.driver !== undefined) return false;
      parent = {
        pose: parent ? composePoses(parent.pose, part.pose) : part.pose,
        driver: moving ? part.id : parent?.driver,
      };
      frames.set(part.id, parent);
    }
    if (!parent?.driver) continue;
    const motion = motions.get(parent.driver);
    if (
      !motion ||
      body.response !== "solid" ||
      body.shape.kind !== "box" ||
      !contained(
        scope,
        motion.stroke,
        composePoses(parent.pose, body.pose).position,
        Math.hypot(...body.shape.size) / 2,
      )
    )
      return false;
    structural.add(motion.control);
  }
  if (structural.size !== mechanisms.controls.length) return false;
  const slots = new Map(construction.slots.map((slot) => [slot.id, slot.part]));
  const measured = new Set<string>();
  for (const draw of built.geometry) {
    for (const surface of draw.surfaces) {
      const part = slots.get(surface.slot);
      if (!part) return false;
      const motion = motions.get(part);
      if (!motion) continue;
      // Fixture batches emit disjoint runs per member. Collect the eight
      // corners of its measured rest AABB to cover every face and bevel.
      const lo: [number, number, number] = [Infinity, Infinity, Infinity];
      const hi: [number, number, number] = [-Infinity, -Infinity, -Infinity];
      for (
        let offset = surface.firstIndex;
        offset < surface.firstIndex + surface.indexCount;
        offset++
      ) {
        const index = draw.indices[offset];
        if (index === undefined) return false;
        for (const i of axes) {
          const value = draw.positions[index * 3 + i];
          if (value === undefined || !Number.isFinite(value)) return false;
          lo[i] = Math.min(lo[i], value);
          hi[i] = Math.max(hi[i], value);
        }
      }
      for (const x of [lo[0], hi[0]])
        for (const y of [lo[1], hi[1]])
          for (const z of [lo[2], hi[2]])
            if (!contained(scope, motion.stroke, [x, y, z], 0)) return false;
      measured.add(part);
    }
  }
  return measured.size === motions.size;
}
