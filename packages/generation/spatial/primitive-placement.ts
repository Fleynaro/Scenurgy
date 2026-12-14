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

/** Ephemeral probe for an explicitly load-bearing upward functional interface. */
export interface SolidTopProbe {
  /** Exact nominal use point in the authorized frame. */ readonly point: Vec3;
  /** At least one measurable solid of this exact part was examined. */ seen: boolean;
  /** Some owning solid reaches the plane from below. */ backed: boolean;
  /** Some owning solid reaches immediately into the usable region above. */ blocked: boolean;
}

/** @param p - Specific support point projected to the independently measured floor.
 * @param shape - One explicit solid primitive of that same construction part.
 * @param pose - Collider-to-floor transform after the full ancestry.
 * @param epsilon - Static-measurement numerical tolerance, not the port's logical tolerance.
 * @returns Whether the analytic solid reaches that point. With nonpenetration
 * independently established, containment on the floor is a contact witness. */
function reachesPoint(p: Vec3, shape: PrimitiveShape, pose: LocalPose, epsilon: number): boolean {
  const [x, y, z] = pose.position;
  const [qx, qy, qz, qw] = pose.rotation;
  const local = rotateVector([p[0] - x, p[1] - y, p[2] - z], [-qx, -qy, -qz, qw]);
  if (shape.kind === "box")
    return axes.every((axis) => Math.abs(local[axis]) <= shape.size[axis] / 2 + epsilon);
  // A capsule is a distance from its local Y centre segment; a sphere is the
  // same calculation with a zero-length segment. No rounded AABB authority.
  const half = shape.kind === "capsule" ? shape.segmentLength / 2 : 0;
  const vertical = Math.max(0, Math.abs(local[1]) - half);
  return Math.hypot(local[0], vertical, local[2]) <= shape.radius + epsilon;
}

/** @param parts - Known part frames of the verified retained construction.
 * @param colliders - Exact colliders authorized by its recipe.
 * @param placement - Host's finite world box and optional covered floor.
 * @param epsilon - Tolerance used at the visible contact boundary.
 * @param spend - Shared bounded evidence work and cancellation point.
 * @param supportPoints - Required floor points grouped by their exact construction part.
 * @param solidTops - Opt-in functional surface probes. Same-part solids update their evidence;
 * one unbacked alternative cannot reject other possible sample points on this object.
 * Absent entries add no support requirements to visible-only stock.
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
  supportPoints?: ReadonlyMap<LocalId, readonly Vec3[]>,
  solidTops?: ReadonlyMap<LocalId, readonly SolidTopProbe[]>,
): PrimitiveRefusal | undefined {
  const cached = new Map<LocalId, LocalPose>();
  const pending = new Map(
    [...(supportPoints ?? [])].map(([part, points]) => [part, new Set(points)]),
  );
  const measured = new Set<LocalId>();
  const unmeasured = new Set<LocalId>();
  let incomplete = false;
  for (const collider of colliders) {
    if (!spend()) return exhausted;
    if (collider.response !== "solid") continue;
    if (collider.shape.kind === "mesh") {
      unmeasured.add(collider.part);
      incomplete = true;
      continue;
    }
    const mounted = placedPart(collider.part, parts, cached, pose, spend);
    if (mounted === undefined) return exhausted;
    const world = composePoses(mounted, collider.pose);
    const { half, lowest } = primitiveExtents(collider.shape, world);
    const [x, y, z] = world.position;
    if (![...world.position, ...half, ...lowest].every(Number.isFinite)) {
      unmeasured.add(collider.part);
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
    const probes = pending.get(collider.part);
    if (probes?.size) {
      measured.add(collider.part);
      for (const point of probes) {
        if (!spend()) return exhausted;
        if (reachesPoint(point, collider.shape, world, epsilon)) probes.delete(point);
      }
    }
    for (const probe of solidTops?.get(collider.part) ?? []) {
      if (!spend()) return exhausted;
      probe.seen = true;
      if (probe.blocked) continue;
      const [x, y, z] = probe.point;
      // Use the same numerical scale as floor contact, not the broad
      // semantic tolerance of the port. A hit on a bottom or inside
      // the solid does not leave an upward accessible plane.
      const offset = 4 * epsilon;
      if (reachesPoint([x, y + offset, z], collider.shape, world, epsilon)) {
        probe.blocked = true;
      } else if (
        reachesPoint(probe.point, collider.shape, world, epsilon) &&
        reachesPoint([x, y - offset, z], collider.shape, world, epsilon)
      )
        probe.backed = true;
    }
  }
  for (const [part, points] of pending) {
    if (!points.size) continue;
    // A definite miss requires available solid evidence for this exact owner.
    // Unknown mesh support or no solid data cannot be borrowed from neighbors.
    if (!measured.has(part) || unmeasured.has(part)) incomplete = true;
    else return { kind: "RejectedAssignment", reason: "MissingContact" };
  }
  return incomplete ? { kind: "Unknown", reason: "IncompleteContext" } : undefined;
}
