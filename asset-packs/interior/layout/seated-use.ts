import { above, distance, near } from "@scenurgy/spatial-solver";
import { applyPose, composePoses, rotateVector } from "@scenurgy/asset-sdk";
import type { AssetBounds, AssetConstruction, LocalPose } from "@scenurgy/asset-sdk";
import type { LocalId, Vec3 } from "@scenurgy/contracts";

/** Installed seated-work profile in metres. The normal gap and withdrawal aisle are separate constraints. */
const epsilon = 1e-8;
const profile = { minRise: 0.15, maxRise: 0.45, reach: 0.55, contactInset: 0.01 } as const;

/** Functional contact in the asset frame. Part identity is retained for independent triangle testing. */
export interface FloorUsePort {
  readonly part: LocalId;
  readonly pose: LocalPose;
  /** Usable area in the original port's axes. Only a work surface requires a planar patch. */
  readonly patch?: AssetBounds;
}
interface PlacedPorts {
  readonly ports: readonly FloorUsePort[];
  readonly pose: LocalPose;
}
interface Sample {
  readonly part: LocalId;
  readonly point: Vec3;
}

/** @param construction - Validated construction in its local frame. @param use - Required interface in the directed pair.
 * @returns Version-matched functional contacts transformed through every ancestor of the owning part. */
export function floorUsePorts(
  construction: AssetConstruction,
  use: "seat" | "work",
): FloorUsePort[] {
  const parts = new Map(construction.parts.map((part) => [part.id, part]));
  const ports =
    use === "seat"
      ? construction.attachments.filter(
          (port) => port.version === 1 && port.contract === "interior:seatedPose",
        )
      : construction.supports.filter(
          (port) =>
            port.version === 1 &&
            port.mode === "supports" &&
            port.contract === "interior:tabletopSupport",
        );
  return ports.map((port) => {
    let pose = port.pose;
    for (let part = parts.get(port.part); part; part = part.parent && parts.get(part.parent))
      pose = composePoses(part.pose, pose);
    return { part: port.part, pose, ...(port.clearance && { patch: port.clearance }) };
  });
}

/** @param stock - Offered work surfaces and the proposed station pose. @param user - Offered seating contacts and member pose.
 * @param checkReach - The floor preflight has a fixed floor height but no horizontal placement yet.
 * @returns Compatible pairs of points requiring independent upward-face samples on the named parts.
 * An unobserved alternative remains unresolved when no complete candidate can be established. */
export function seatedUseSamples(stock: PlacedPorts, user: PlacedPorts, checkReach = true) {
  if (!user.ports.length || !stock.ports.length) return "IncompleteContext";
  if (user.ports.length * stock.ports.length > 128) return "BudgetExceeded";
  const tops = stock.ports.map((port) => ({ ...port, pose: composePoses(stock.pose, port.pose) }));
  const candidates: { seat: Sample; top: Sample }[] = [];
  let incomplete = false;
  for (const seat of user.ports) {
    const pose = composePoses(user.pose, seat.pose);
    if (rotateVector([0, 1, 0], pose.rotation)[1] < 1 - 1e-8) continue;
    for (const top of tops) {
      const patch = top.patch;
      if (!patch) {
        incomplete = true;
        continue;
      }
      if (rotateVector([0, 1, 0], top.pose.rotation)[1] < 1 - 1e-8) continue;
      const [qx, qy, qz, qw] = top.pose.rotation;
      const position = pose.position,
        origin = top.pose.position;
      const local = rotateVector(
        [position[0] - origin[0], position[1] - origin[1], position[2] - origin[2]],
        [-qx, -qy, -qz, qw],
      );
      // A provider can describe the 2D contact domain directly in the port's
      // Y=0 plane. This is not a collider and says nothing about space above it.
      // A non-planar clearance claim must still extend to the usable side.
      const minY = patch.min[1],
        maxY = patch.max[1];
      const planar = minY === 0 && maxY === 0;
      // Choose a point inside the claimed patch. The final reference mesh must still
      // have an upward face of its named part at that point, even near the edge.
      if (
        ([0, 2] as const).some(
          (axis) => patch.max[axis] - patch.min[axis] <= 2 * profile.contactInset,
        ) ||
        minY > 0 ||
        (!planar && maxY <= 0)
      )
        continue;
      const closest = (axis: 0 | 2) =>
        Math.max(
          patch.min[axis] + profile.contactInset,
          Math.min(local[axis], patch.max[axis] - profile.contactInset),
        );
      const point = applyPose([closest(0), 0, closest(2)], top.pose);
      const upper = { kind: "point", position: point } as const;
      const lower = { kind: "point", position } as const;
      if (
        !above(upper, lower, profile.minRise, epsilon) ||
        point[1] - position[1] > profile.maxRise + epsilon ||
        (checkReach &&
          !near(
            distance(
              { kind: "point", position: [point[0], point[2]] },
              { kind: "point", position: [position[0], position[2]] },
              { metric: "euclidean", unit: "m" },
            ),
            profile.reach,
            epsilon,
          ))
      )
        continue;
      candidates.push({
        seat: { part: seat.part, point: position },
        top: { part: top.part, point },
      });
    }
  }
  return candidates.length
    ? { candidates, incomplete }
    : incomplete
      ? "IncompleteContext"
      : "RejectedAssignment";
}
