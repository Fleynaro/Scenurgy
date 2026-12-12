import type { MotionFrame, MotionRequest } from "@scenurgy/asset-sdk";
import type { ModelBounds } from "./bounds";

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
  for (const { positions, props: poses } of frames) {
    const origin = positions[0];
    if (!origin) throw Error("Motion has no root.");
    /** Project into a frame following horizontal translation only. */
    function include(x: number, y: number, z: number) {
      const at = [x - (origin?.[0] ?? 0), y, z - (origin?.[2] ?? 0)] as const;
      for (const i of [0, 1, 2] as const) {
        min[i] = Math.min(min[i], at[i]);
        max[i] = Math.max(max[i], at[i]);
      }
    }
    for (const point of positions) include(...point);
    for (const {
      id,
      at: [x, y, z],
    } of poses) {
      const prop = props?.find((p) => p.id === id);
      if (prop?.shape === "actor") {
        include(x - stature * 0.19, y, z - stature * 0.19);
        include(x + stature * 0.19, y + stature, z + stature * 0.19);
      } else if (prop && Math.hypot(x - origin[0], y - origin[1], z - origin[2]) < stature * 0.72) {
        const r = Math.min(stature * 0.13, Math.max(...prop.size) / 2);
        include(x - r, y - r, z - r);
        include(x + r, y + r, z + r);
      }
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
    for (const { id, at } of poses)
      if (actors.has(id)) {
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
