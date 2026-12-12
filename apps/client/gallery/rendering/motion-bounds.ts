import {
  applyPose,
  type MotionFrame,
  type LocalPose,
  type MotionProp,
  type MotionVec,
  type MotionRequest,
} from "@scenurgy/asset-sdk";
import type { ModelBounds } from "./bounds";

/** @param frame - Sample, including partner-local joint centres.
 * @returns Horizontal tracking reference. Moving actors can cross and
 * continue past each other. Following the centroid keeps their screen
 * separation symmetric and avoids panning with just the first performer. */
export function trackingPoint(frame: MotionFrame): MotionVec {
  const root = frame.positions[0];
  if (!root) throw Error("Motion has no root.");
  let x = root[0],
    z = root[2],
    count = 1;
  for (const p of frame.props) {
    const local = p.actorPose?.positions[0];
    if (!local) continue;
    const point = applyPose(local, { position: p.at, rotation: p.rotation });
    x += point[0];
    z += point[2];
    count++;
  }
  return count === 1 ? root : [x / count, root[1], z / count];
}

/** @param frames - Bounded survey of the score including both endpoints.
 * @param props - Preview descriptors, used to include scene partners in the fit.
 * @param stature - Height of the built model in metres.
 * @returns A fixed aperture about the moving root. Ignore distant scenery when framing
 * a person. Include all joint centres, head/foot margins and partner origins. The
 * floor stays in scene coordinates even as the aperture follows long paths. */
export function motionBounds(
  frames: readonly MotionFrame[],
  props: MotionRequest["props"],
  stature: number,
): ModelBounds {
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  // Each actor owns a separate prop namespace. Never use a primary
  // descriptor for an identically named part in a guest's local frame.
  const lookup = (items: MotionRequest["props"]) => new Map(items?.map((p) => [p.id, p]));
  const lead = lookup(props);
  const guests = new Map(props?.filter((p) => p.actor).map((p) => [p.id, lookup(p.actor?.props)]));
  for (const frame of frames) {
    const { positions, props: poses } = frame;
    const origin = trackingPoint(frame);
    /** Project into a frame following horizontal translation only. */
    function include(x: number, y: number, z: number) {
      const at = [x - origin[0], y, z - origin[2]] as const;
      for (const i of [0, 1, 2] as const) {
        min[i] = Math.min(min[i], at[i]);
        max[i] = Math.max(max[i], at[i]);
      }
    }
    /** @param prop - Local preview description.
     * @param at - Local centre, metres. @param root - The owner’s hips.
     * @param parent - Transform from an optional second stage to the main one.
     * Keep short effects in the aperture even if the eleven-sample survey
     * misses the lit instant. Their frames exist during dark samples too.
     * A group centroid is not a useful distance cutoff for a wide cast. */
    function nearby(
      prop: MotionProp | undefined,
      at: MotionVec,
      root: MotionVec | undefined,
      parent?: LocalPose,
    ) {
      if (!prop || !root) return;
      const distance = Math.hypot(at[0] - root[0], at[1] - root[1], at[2] - root[2]);
      // A flash or carried accent can be beyond arm's length. Bound
      // scenery more tightly so a background set cannot dwarf the cast.
      const radius = prop.emission !== undefined ? 1.1 : 0.72;
      if (distance >= stature * radius) return;
      const [x, y, z] = parent ? applyPose(at, parent) : at;
      const r = Math.min(stature * 0.13, Math.max(...prop.size) / 2);
      include(x - r, y - r, z - r);
      include(x + r, y + r, z + r);
    }
    for (const point of positions) include(...point);
    for (const { id, at, rotation, actorPose } of poses) {
      const [x, y, z] = at;
      const prop = lead.get(id);
      if (prop?.shape === "actor") {
        if (actorPose?.positions.length) {
          const transform = { position: at, rotation };
          for (const point of actorPose.positions) include(...applyPose(point, transform));
          const children = guests.get(id);
          if (children)
            for (const child of actorPose.props)
              nearby(children.get(child.id), child.at, actorPose.positions[0], transform);
          continue;
        }
        include(x - stature * 0.19, y, z - stature * 0.19);
        include(x + stature * 0.19, y + stature, z + stature * 0.19);
      } else nearby(prop, at, positions[0]);
    }
  }
  const size: [number, number, number] = [0, 0, 0],
    center: [number, number, number] = [0, 0, 0];
  // A head pivot is below the crown. Allow slightly more clearance above than below.
  max[1] += stature * 0.06;
  for (const i of [0, 1, 2] as const) {
    size[i] = max[i] - min[i] + stature * 0.14;
    center[i] = (min[i] + max[i]) / 2;
  }
  return { center, size, span: Math.max(...size) };
}

/** @param frames - Camera survey. @param props - Distinguish actors from scenery.
 * @param preferred - Default azimuth from +X toward +Z.
 * @returns For interacting performers, maximize projected separation over the
 * survey. Minimize sum of squared depth offsets, the quadratic form of the
 * horizontal second moment. Choose the equivalent direction looking from +Z.
 * An isotropic group or a solo performer keeps the ordinary review angle. */
export function ensembleAngle(
  frames: readonly MotionFrame[],
  props: MotionRequest["props"],
  preferred: number,
) {
  const actors = new Set(props?.filter((p) => p.shape === "actor").map((p) => p.id));
  if (!actors.size) return preferred;
  let xx = 0,
    zz = 0,
    xz = 0;
  for (const { positions, props: poses } of frames) {
    const root = positions[0];
    if (!root) continue;
    for (const p of poses)
      if (actors.has(p.id)) {
        const local = p.actorPose?.positions[0];
        const at = local ? applyPose(local, { position: p.at, rotation: p.rotation }) : p.at;
        const x = at[0] - root[0],
          z = at[2] - root[2];
        xx += x * x;
        zz += z * z;
        xz += x * z;
      }
  }
  if (Math.hypot(xx - zz, 2 * xz) < 1e-6) return preferred;
  return 0.5 * Math.atan2(2 * xz, xx - zz) + Math.PI / 2;
}
