import type { AssetBounds, AssetConstruction, BuiltAsset } from "@scenurgy/asset-sdk";
import type { MechanismManifest, MechanismOutput } from "@scenurgy/asset-sdk/mechanisms";
import type { Vec3 } from "@scenurgy/contracts";

type Rigid = Exclude<MechanismOutput, { kind: "axialScale" }>;
const axes = [0, 1, 2] as const;

/** Bound the full trajectory of a point, plus the optional radius of its
 * native body. A hinge traces a circle about the nearest point on its axis.
 * Project that circle onto each dimension, not just the two endpoint poses.
 * Using its complete orbit deliberately overestimates a partial opening. */
function contained(bounds: AssetBounds, motion: Rigid, point: Vec3, radius: number) {
  if (motion.kind === "translate") {
    // The rest position may already include a partially opened drawer.
    // The maximum remaining displacement in either direction is one stroke.
    for (const i of axes) {
      const excursion = Math.abs(motion.delta[i]) + radius;
      if (point[i] - excursion < bounds.min[i] || point[i] + excursion > bounds.max[i])
        return false;
    }
    return true;
  }
  const { axis, pivot } = motion;
  const x = point[0] - pivot[0],
    y = point[1] - pivot[1],
    z = point[2] - pivot[2];
  const projection = x * axis[0] + y * axis[1] + z * axis[2];
  const radial = Math.hypot(
    x - projection * axis[0],
    y - projection * axis[1],
    z - projection * axis[2],
  );
  for (const i of axes) {
    const centre = pivot[i] + projection * axis[i];
    const excursion = radial * Math.sqrt(Math.max(0, 1 - axis[i] * axis[i])) + radius;
    if (centre - excursion < bounds.min[i] || centre + excursion > bounds.max[i]) return false;
  }
  return true;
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
  const motions = new Map<string, Rigid>();
  for (const control of mechanisms.controls) {
    let structural = false;
    for (const output of control.outputs) {
      // Compound axes and scaling require a different independent travel proof.
      if (motions.has(output.part) || output.kind === "axialScale") return false;
      motions.set(output.part, output);
      const body = colliders.get(output.part);
      if (!body) continue;
      const part = parts.get(body.part);
      // Workshop groups are identity frames; per-board orientation is stored
      // on the box, whose origin stays at the structural member's centre.
      if (
        !part ||
        body.response !== "solid" ||
        body.shape.kind !== "box" ||
        body.pose.position.some((v) => v !== 0) ||
        !contained(scope, output, part.position, Math.hypot(...body.shape.size) / 2)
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
