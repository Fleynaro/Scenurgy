import { composePoses, rotateVector } from "@scenurgy/asset-sdk";
import type { AssetPart, ColliderRecipe, LocalPose, PrimitiveShape } from "@scenurgy/asset-sdk";
import type { LocalId, Vec3 } from "@scenurgy/contracts";
import type { PlacementEvidence, StaticPlacement } from "./static-placement";

type PrimitiveRefusal = Exclude<PlacementEvidence, { kind: "Witness" }>;
const axes = [0, 1, 2] as const;
const basis: readonly [Vec3, Vec3, Vec3] = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
];
const exhausted = { kind: "Unknown", reason: "BudgetExceeded" } as const;

interface PrimitiveExtents {
  readonly half: Vec3;
  /** A point on the convex solid attaining the exact minimum world Y. */
  readonly lowest: Vec3;
}

/** Compose each ancestral part at most once in the placement frame.
 * @param owner - Collider's authoritatively validated part.
 * @param parts - Checked construction hierarchy.
 * @param cached - Poses already resolved for this placement only.
 * @param placement - Whole instance pose.
 * @param spend - Debit from the same probe budget as the visible triangles.
 * @returns Resolved owner or undefined on exhaustion. */
function placedPart(
  owner: LocalId,
  parts: ReadonlyMap<LocalId, AssetPart>,
  cached: Map<LocalId, LocalPose>,
  placement: LocalPose,
  spend: () => boolean,
): LocalPose | undefined {
  const unresolved: AssetPart[] = [];
  let mounted = placement;
  for (let id: LocalId | undefined = owner; id !== undefined; ) {
    const known = cached.get(id);
    if (known !== undefined) {
      mounted = known;
      break;
    }
    if (!spend()) return;
    const part = parts.get(id);
    if (part === undefined) throw Error("Checked collider has no part");
    unresolved.push(part);
    id = part.parent;
  }
  for (const part of unresolved.reverse()) {
    mounted = composePoses(mounted, part.pose);
    cached.set(part.id, mounted);
  }
  return mounted;
}

/** @param geometry - Declared actual solid, not a render AABB.
 * @param pose - Collider-to-World transform already composed in hierarchy order.
 * @returns Analytic bounds support and a concrete lowest point. */
function primitiveExtents(geometry: PrimitiveShape, pose: LocalPose): PrimitiveExtents {
  const half: [number, number, number] = [0, 0, 0];
  const lowest: [number, number, number] = [...pose.position];
  if (geometry.kind === "box") {
    for (const i of axes) {
      const direction = rotateVector(basis[i], pose.rotation);
      const width = geometry.size[i] / 2;
      for (const j of axes) {
        half[j] += Math.abs(direction[j]) * width;
        lowest[j] -= Math.sign(direction[1]) * direction[j] * width;
      }
    }
  } else {
    const direction = rotateVector(basis[1], pose.rotation);
    const segment = geometry.kind === "capsule" ? geometry.segmentLength / 2 : 0;
    for (const j of axes) {
      half[j] = geometry.radius + Math.abs(direction[j]) * segment;
      lowest[j] -= Math.sign(direction[1]) * direction[j] * segment;
    }
    lowest[1] -= geometry.radius;
  }
  return { half, lowest };
}

/** @param parts - Known part frames of the verified retained construction.
 * @param colliders - Exact colliders authorized by its recipe.
 * @param placement - Host's finite world box and optional covered floor.
 * @param epsilon - Tolerance used at the visible contact boundary.
 * @param spend - Shared bounded evidence work and cancellation point.
 * @returns A physical refusal, or undefined when no unchecked primitive remains.
 * Trigger and explicit non-solid recipes do not occupy solid space. An opaque
 * mesh digest needs its own indexed-resource reader; a merely intersecting XZ
 * bound cannot prove the ground has been pierced by a rotated narrow proxy. */
export function checkPrimitivePlacement(
  parts: ReadonlyMap<LocalId, AssetPart>,
  colliders: readonly ColliderRecipe[],
  { floor, scope, pose }: StaticPlacement,
  epsilon: number,
  spend: () => boolean,
): PrimitiveRefusal | undefined {
  const cached = new Map<LocalId, LocalPose>();
  let incomplete = false;
  for (const collider of colliders) {
    if (!spend()) return exhausted;
    if (collider.response !== "solid") continue;
    if (collider.shape.kind === "mesh") {
      incomplete = true;
      continue;
    }
    const mounted = placedPart(collider.part, parts, cached, pose, spend);
    if (mounted === undefined) return exhausted;
    const world = composePoses(mounted, collider.pose);
    const { half, lowest } = primitiveExtents(collider.shape, world);
    const [x, y, z] = world.position;
    if (![...world.position, ...half, ...lowest].every(Number.isFinite)) {
      incomplete = true;
      continue;
    }
    const intersectsBelow =
      floor &&
      y - half[1] < floor.height - epsilon &&
      x + half[0] >= floor.min[0] &&
      x - half[0] <= floor.max[0] &&
      z + half[2] >= floor.min[1] &&
      z - half[2] <= floor.max[1];
    if (intersectsBelow) {
      if (
        lowest[1] < floor.height - epsilon &&
        lowest[0] >= floor.min[0] &&
        lowest[0] <= floor.max[0] &&
        lowest[2] >= floor.min[1] &&
        lowest[2] <= floor.max[1]
      )
        return { kind: "RejectedAssignment", reason: "FloorPenetration" };
      incomplete = true;
    }
    if (
      axes.some(
        (i) =>
          world.position[i] - half[i] < scope.min[i] - epsilon ||
          world.position[i] + half[i] > scope.max[i] + epsilon,
      )
    )
      return { kind: "RejectedAssignment", reason: "OutsideScope" };
  }
  return incomplete ? { kind: "Unknown", reason: "IncompleteContext" } : undefined;
}
