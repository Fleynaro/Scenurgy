import type { AssetBounds, AssetConstruction, BuiltAsset } from "@scenurgy/asset-sdk";
import {
  compileRigidStroke,
  type RigidStroke,
  type MechanismManifest,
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
export function fitsJoineryScope(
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
  const parts = new Map(construction.parts.map((part) => [part.id, part.pose]));
  const colliders = new Map(
    construction.colliders.map((collider) => [String(collider.part), collider]),
  );
  const motions = new Map<string, RigidStroke>();
  for (const control of mechanisms.controls) {
    let structural = false;
    const chains = new Map<string, MechanismOutput[]>();
    for (const output of control.outputs) {
      const chain = chains.get(output.part);
      if (chain) chain.push(output);
      else chains.set(output.part, [output]);
    }
    for (const [owner, chain] of chains) {
      const stroke = compileRigidStroke(chain, control.initial);
      if (!stroke || motions.has(owner)) return false;
      motions.set(owner, stroke);
      const body = colliders.get(owner);
      if (!body) continue;
      const part = parts.get(body.part);
      // Workshop groups are identity frames; per-board orientation is stored
      // on the box, whose origin stays at the structural member's centre.
      if (
        !part ||
        body.response !== "solid" ||
        body.shape.kind !== "box" ||
        body.pose.position.some((v) => v !== 0) ||
        !contained(scope, stroke, part.position, Math.hypot(...body.shape.size) / 2)
      )
        return false;
      structural = true;
    }
    if (!structural) return false;
  }
  const slots = new Map(construction.slots.map((slot) => [slot.id, slot.part]));
  const measured = new Set<string>();
  for (const draw of built.geometry) {
    for (const surface of draw.surfaces) {
      const part = slots.get(surface.slot);
      if (!part) return false;
      const motion = motions.get(part);
      if (!motion) continue;
      // Furniture batches emit disjoint runs per member. Collect the eight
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
          for (const z of [lo[2], hi[2]]) if (!contained(scope, motion, [x, y, z], 0)) return false;
      measured.add(part);
    }
  }
  return measured.size === motions.size;
}
