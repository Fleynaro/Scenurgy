import { applyPose, composePoses } from "@scenurgy/asset-sdk";
import type { AssetBounds, AssetConstruction, LocalPose } from "@scenurgy/asset-sdk";
import type { DurableId, LocalId, Vec2, Vec3 } from "@scenurgy/contracts";
import type { RestPort, RestReference } from "./port";

/** This first occupation edition uses small articulated kinematic actors, not
 * a deferred character generator, a visual marker or a physics ragdoll. Each
 * spawn is a host-issued measured foot position in the port's horizontal axes. */
export interface RestActor {
  readonly id: DurableId;
  readonly waiting: Vec2;
}

export interface RestCapsule {
  readonly id: string;
  readonly from: Vec3;
  readonly to: Vec3;
  readonly radius: number;
}
export interface RestPose {
  readonly id: DurableId;
  readonly capsules: readonly RestCapsule[];
}

/** Walk to a point in front, back into alignment, then rotate both thighs
 * around the planted knees. Egress runs the same verified corridor backwards. */
export const restMotionTicks = 96;
const approach = 40,
  align = 60;
const thigh = 0.43,
  radius = 0.06,
  hip = 0.078,
  front = 0.8;
const axes = [0, 1, 2] as const;

/** @returns Articulated proxy in the placement frame, clamped at the exact
 * starting and contact poses. No procedural mesh is allocated or modified. */
export function restPose(port: RestPort, floor: number, actor: RestActor, step: number): RestPose {
  const [x0, z0] = actor.waiting;
  const walk = Math.min(1, Math.max(0, step / approach));
  const line = Math.min(1, Math.max(0, (step - approach) / (align - approach)));
  const bend = Math.min(1, Math.max(0, (step - align) / (restMotionTicks - align)));
  const x = x0 * (1 - walk),
    z = z0 * (1 - walk) + front * walk + (thigh - front) * line;
  // Exact endpoints prevent false penetration when a restored sitting pose
  // is tested for contact with the patch and the grounded stance.
  const angle = (bend * Math.PI) / 2;
  const hipY = radius + (bend === 1 ? 0 : thigh * Math.cos(angle));
  const hipZ = bend === 1 ? 0 : z - thigh * Math.sin(angle);
  const capsules: RestCapsule[] = [];
  const put = (id: string, a: Vec3, b: Vec3, r: number) => {
    capsules.push({
      id,
      from: applyPose(a, port.placed),
      to: applyPose(b, port.placed),
      radius: r,
    });
  };
  for (const side of [-1, 1]) {
    const sx = x + side * hip,
      suffix = side < 0 ? "L" : "R";
    const knee: Vec3 = [sx, radius, z];
    put("shin" + suffix, [sx, floor - port.placed.position[1] + radius, z], knee, radius);
    put("thigh" + suffix, knee, [sx, hipY, hipZ], radius);
  }
  put("pelvis", [x - hip, hipY, hipZ], [x + hip, hipY, hipZ], radius);
  put("torso", [x, hipY + 0.06, hipZ], [x, hipY + 0.53, hipZ], 0.11);
  const head: Vec3 = [x, hipY + 0.72, hipZ];
  put("head", head, head, 0.1);
  return { id: actor.id, capsules };
}

function extrema(points: readonly Vec3[]): AssetBounds {
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (const p of points)
    for (const i of axes) {
      min[i] = Math.min(min[i], p[i]);
      max[i] = Math.max(max[i], p[i]);
    }
  return { min, max };
}
function transformed(box: AssetBounds, pose: LocalPose): AssetBounds {
  const { min: a, max: b } = box;
  return extrema(
    [a[0], b[0]].flatMap((x) =>
      [a[1], b[1]].flatMap((y) => [a[2], b[2]].map((z) => applyPose([x, y, z], pose))),
    ),
  );
}
function overlaps(a: AssetBounds, b: AssetBounds) {
  return axes.every((i) => a.min[i] < b.max[i] - 1e-7 && a.max[i] > b.min[i] + 1e-7);
}

/** Enclose every labelled visible part in every tier, independently of the
 * contact proxies. The same fitted boxes on a tilted backrest and its
 * perched cushion are reconstructed from their own parent chains. */
function obstacles({ prepared, levels }: RestReference) {
  const c: AssetConstruction = prepared.construction;
  const parts = new Map(c.parts.map((p) => [p.id, p]));
  const slots = new Map(c.slots.map((s) => [s.id, s.part]));
  const boxes: AssetBounds[] = [];
  for (const item of c.colliders) {
    if (item.response !== "solid") continue;
    if (item.shape.kind !== "box") return;
    let pose = item.pose,
      key: LocalId | undefined = item.part;
    while (key !== undefined) {
      const part = parts.get(key);
      if (!part) return;
      pose = composePoses(part.pose, pose);
      key = part.parent;
    }
    const [x, y, z] = item.shape.size;
    boxes.push(transformed({ min: [-x / 2, -y / 2, -z / 2], max: [x / 2, y / 2, z / 2] }, pose));
  }
  for (const built of levels) {
    const rows = new Map<
      LocalId,
      { min: [number, number, number]; max: [number, number, number] }
    >();
    for (const batch of built.geometry)
      for (const r of batch.surfaces) {
        const part = slots.get(r.slot);
        if (!part) return;
        let row = rows.get(part);
        if (!row) {
          row = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
          rows.set(part, row);
        }
        for (let i = r.firstIndex; i < r.firstIndex + r.indexCount; i++) {
          const idx = (batch.indices[i] ?? -1) * 3;
          for (const axis of axes) {
            const v = batch.positions[idx + axis];
            if (v === undefined) return;
            row.min[axis] = Math.min(row.min[axis], v);
            row.max[axis] = Math.max(row.max[axis], v);
          }
        }
      }
    boxes.push(...rows.values());
  }
  return boxes;
}

/** The first two legs of the approach are affine translations. During the
 * fold only hip Y and Z change and both decrease monotonically. Thus these
 * conservative support-local boxes cover *all* intermediate poses, including
 * between fixed ticks. Split above and below the seat, not one actor AABB
 * that penetrates the very solid on which the actor is supposed to rest. */
function swept([x, z]: Vec2, height: number) {
  const lane = (x0: number, z0: number, x1: number, z1: number): AssetBounds => ({
    min: [Math.min(x0, x1) - 0.14, -height, Math.min(z0, z1) - 0.11],
    max: [Math.max(x0, x1) + 0.14, 1.32, Math.max(z0, z1) + 0.11],
  });
  return {
    standing: lane(x, z, x, z),
    path: [
      lane(x, z, 0, front),
      lane(0, front, 0, thigh),
      { min: [-0.14, 0, -0.11], max: [0.14, 1.32, thigh + 0.11] },
    ] as readonly AssetBounds[],
  };
}

/** @param port - Verified world-space support.
 * @param floor - Ground height measured in the same frame.
 * @param actors - The exact admitted participant lanes.
 * @returns Read-only display bounds derived from the same conservative
 * sweeps as the obstruction checks. Even a cold seated recovery therefore
 * includes the entire trip back to the actor's original waiting position. */
export function restTravelBounds(port: RestPort, floor: number, actors: readonly RestActor[]) {
  const height = port.placed.position[1] - floor;
  return extrema(
    actors.flatMap(({ waiting }) =>
      swept(waiting, height).path.flatMap((box) => {
        const bounds = transformed(box, port.placed);
        return [bounds.min, bounds.max];
      }),
    ),
  );
}

/** Check an entire isolated installation. A larger host must supply additional
 * evidence for other obstacles and actors; this edition never infers an empty
 * lane from an unloaded World. The caller first verifies the typed contact.
 */
export function clearRestLanes(
  port: RestPort,
  ref: RestReference,
  actors: readonly RestActor[],
): boolean {
  const { scope, floor } = ref;
  const height = port.placed.position[1] - floor.height;
  if (
    !actors.length ||
    actors.length > 8 ||
    new Set(actors.map((a) => a.id)).size !== actors.length ||
    port.posture !== "seated" ||
    port.patch[0] < 2 * (hip + radius) ||
    port.patch[1] < radius * 2 ||
    height < 0.4 ||
    height > 0.56 ||
    actors.some(
      (a) =>
        a.id === port.address.owner ||
        !a.waiting.every(Number.isFinite) ||
        a.waiting[1] < front ||
        a.waiting[1] > 1.8 ||
        Math.abs(a.waiting[0]) > 1,
    )
  )
    return false;
  const stock = obstacles(ref);
  if (!stock) return false;
  const lanes = actors.map((a) => swept(a.waiting, height));
  return lanes.every((lane) =>
    lane.path.every((box) => {
      const world = transformed(box, port.placed);
      if (
        !axes.every(
          (i) => world.min[i] >= scope.min[i] - 1e-8 && world.max[i] <= scope.max[i] + 1e-8,
        ) ||
        world.min[0] < floor.min[0] ||
        world.max[0] > floor.max[0] ||
        world.min[2] < floor.min[1] ||
        world.max[2] > floor.max[1]
      )
        return false;
      const local = transformed(box, port.asset);
      return (
        !stock.some((s) => overlaps(s, local)) &&
        !lanes.some((peer) => peer !== lane && overlaps(peer.standing, box))
      );
    }),
  );
}
