import { Draft } from "@scenurgy/asset-sdk/skinned-mesh";
import { defaults, resolveSpecies } from "./parameters";
import { Anatomy } from "./anatomy";
import { bind } from "./rig";
/** Return the real neutral Ara 61-joint hierarchy, in the same order used
 * by an animated human. No render geometry or imported GLB is needed. */
export function neutralHumanoidJoints() {
  const d = new Draft([]);
  bind(d, new Anatomy(resolveSpecies(defaults)));
  return d.joints;
}
