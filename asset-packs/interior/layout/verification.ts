import { applyPose, rotateVector, validateLocalPose } from "@scenurgy/asset-sdk";
import type { AssetBounds, LocalPose } from "@scenurgy/asset-sdk";
import { canonicalJson } from "@scenurgy/contracts";
import type { LocalId, Vec2 } from "@scenurgy/contracts";
import type { FloorLayout, FloorRect } from "./placement";

/** Each observation must come from a real support probe in the requested frame at this pose. */
export interface FloorMeasurement {
  readonly pose: LocalPose;
  /** Reference mesh extrema, not the proposed planning envelope. */
  readonly measured: AssetBounds;
}

// Mesh positions originated as Float32 metres. Contact and containment checks at the
// floor are independently owned by measureStaticPlacement, this band covers envelope projection.
const epsilon = 0.00001;
const axes = [0, 1] as const;

/**
 * @param box - Local prepared all-level envelope.
 * @param pose - Rigid pose being verified.
 * @returns World XZ bounds from the actual transformed corners, independently of planning math.
 */
function project(box: AssetBounds, pose: LocalPose): FloorRect {
  const corners = [box.min[0], box.max[0]].flatMap((x) =>
    [box.min[2], box.max[2]].map((z) => applyPose([x, 0, z], pose)),
  );
  const xs = corners.map((v) => v[0]),
    zs = corners.map((v) => v[2]);
  return { min: [Math.min(...xs), Math.min(...zs)], max: [Math.max(...xs), Math.max(...zs)] };
}

/** @param a - First interval box. @param b - Second interval box.
 * @returns True for positive area overlap beyond quaternion roundoff. */
function overlap(a: FloorRect, b: FloorRect): boolean {
  return axes.every((i) => a.min[i] < b.max[i] - 1e-10 && b.min[i] < a.max[i] - 1e-10);
}

/** @param a - Candidate. @param b - Known coverage. @returns Whether the entire footprint is covered. */
function inside(a: FloorRect, b: FloorRect): boolean {
  return axes.every((i) => a.min[i] >= b.min[i] - 1e-10 && a.max[i] <= b.max[i] + 1e-10);
}

/**
 * Reconstruct the occupied and usable regions without repeating the candidate enumeration.
 * Reject unsupported yaw, floating/missing geometry, rewired stations, obstructed approaches
 * and bad gaps. This checks relationships, not the existence of a route to each approach.
 * @param plan - Independently retained observation and demands from a validated plan.
 * @param observed - Exact checked poses and mesh extrema keyed by the original bindings.
 * @returns Whether every physical adjacency and separation holds simultaneously.
 */
export function verifyFloorLayout(
  plan: FloorLayout,
  observed: ReadonlyMap<LocalId, FloorMeasurement>,
): boolean {
  if (!plan.protected || observed.size !== plan.items.length) return false;
  const occupied = new Map<LocalId, FloorRect>();
  const clear = (box: FloorRect) =>
    inside(box, plan.floor) &&
    !plan.protected?.some((zone) => overlap(box, zone)) &&
    ![...occupied.values()].some((other) => overlap(box, other));
  for (const item of plan.items) {
    const result = observed.get(item.key);
    if (!result || occupied.has(item.key)) return false;
    const { pose, measured } = result;
    validateLocalPose(pose, "/layout/pose");
    if (item.fixed && canonicalJson(item.fixed) !== canonicalJson(pose)) return false;
    // Refuse arbitrary yaw and tilt. A rectangular AABB at 45° cannot witness a parallel edge.
    const [qx, qy, qz, qw] = pose.rotation;
    if (
      qx !== 0 ||
      qz !== 0 ||
      Math.abs(qy * qy + qw * qw - 1) > 1e-12 ||
      Math.abs(2 * qy * qw * (1 - 2 * qy * qy)) > 1e-12
    )
      return false;
    const box = project(item.bounds, pose);
    const top = pose.position[1] + item.bounds.max[1];
    if (
      !clear(box) ||
      (!item.fixed && plan.placement && !inside(box, plan.placement)) ||
      !(
        Math.abs(measured.min[1] - plan.height) < epsilon &&
        Math.abs(pose.position[1] + item.bounds.min[1] - plan.height) < epsilon &&
        measured.max[1] > measured.min[1] &&
        measured.max[1] <= top + epsilon
      )
    )
      return false;
    for (const i of axes) {
      const axis = i * 2,
        lo = measured.min[axis],
        hi = measured.max[axis];
      if (
        lo === undefined ||
        hi === undefined ||
        !(hi > lo && lo >= box.min[i] - epsilon && hi <= box.max[i] + epsilon)
      )
        return false;
    }
    occupied.set(item.key, box);
  }
  for (const { key, use, fixed } of plan.items) {
    if (!use) continue;
    const member = occupied.get(key),
      target = occupied.get(use.station);
    const actual = observed.get(key),
      station = observed.get(use.station);
    if (!member || !target || !actual || !station || use.station === key) return false;
    const forward = rotateVector([0, 0, use.facing === "toward" ? 1 : -1], actual.pose.rotation);
    const normal = Math.abs(forward[0]) > 0.5 ? 0 : 1;
    const tangent = normal === 0 ? 1 : 0;
    const direction = normal === 0 ? forward[0] : forward[2];
    const sign = direction > 0 ? 1 : -1;
    const edge = sign > 0 ? member.max[normal] : member.min[normal];
    const near = sign > 0 ? target.min[normal] : target.max[normal];
    if (
      Math.abs((near - edge) * sign - use.gap) > epsilon ||
      member.min[tangent] < target.min[tangent] - epsilon ||
      member.max[tangent] > target.max[tangent] + epsilon
    )
      return false;
    // Planning solids alone cannot prove adjacency. Compare the independently emitted
    // reference extents as well. Up to 5 mm accounts for the supported rounded stock.
    const a = normal === 0 ? 0 : 2;
    const distance =
      sign > 0
        ? station.measured.min[a] - actual.measured.max[a]
        : actual.measured.min[a] - station.measured.max[a];
    if (Math.abs(distance - use.gap) > 0.005) return false;
    if (use.approach > 0) {
      const far = sign > 0 ? member.min[normal] : member.max[normal];
      const point = (side: "min" | "max", value: number): Vec2 =>
        normal === 0 ? [value, member[side][1]] : [member[side][0], value];
      const strip = {
        min: point("min", far - (sign > 0 ? use.approach : 0)),
        max: point("max", far + (sign < 0 ? use.approach : 0)),
      };
      if (!clear(strip) || (!fixed && plan.placement && !inside(strip, plan.placement)))
        return false;
    }
  }
  return true;
}
