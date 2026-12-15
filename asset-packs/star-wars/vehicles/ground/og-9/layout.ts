import type { MotionVec as V, RigJoint } from "@scenurgy/asset-sdk";
import { bind, floor, mast } from "./stock";
import type { Controls } from "./parameters";

/** Source bone 2 starts the first 12-bone leg; subsequent chains have
 * identical order. A fore pad and the opposite aft pad alternate, with
 * the second pair offset by half a lap. Indexing is independent of LOD. */
export const legs = [
  { root: 2, offset: 0.25 },
  { root: 14, offset: 0 },
  { root: 26, offset: 0.75 },
  { root: 38, offset: 0.5 },
] as const;
/** @param p - Admitted physical controls.
 * @returns Shared change of basis for skin, supports, proxies and skeleton.
 * Half-turn about Y: +Z is forward in the editor, −Z in the original skin.
 * Two sign changes preserve triangle winding; Y zero is the pad plane. */
export function layout(p: Controls) {
  const y = p.height / (mast - floor),
    x = y * p.width,
    z = y * p.length;
  const at = ([a, b, c]: V): V => [-a * x, (b - floor) * y, -c * z];
  const joints: RigJoint[] = bind.map(([id, parent, v]) => ({ id, parent, at: at(v) }));
  return { x, y, z, at, joints };
}
