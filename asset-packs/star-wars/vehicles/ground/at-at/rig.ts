import { Draft, type V } from "@scenurgy/asset-sdk/skinned-mesh";
import type { AssetRig, RigJoint } from "@scenurgy/asset-sdk";
import { walkerClips } from "@scenurgy/animations-pack/animals";
import { bind, hipLine, roof } from "./stock";
import type { Controls } from "./parameters";

/** @param p - Admitted controls. @returns Continuous scale at the hip
 * plane. Four chain lengths and all skin vertices use the identical map. */
export function dimensions(p: Controls) {
  const upper = p.height / (hipLine * p.legs + roof - hipLine);
  const lower = p.legs * upper,
    x = (p.height / roof) * p.width,
    z = (p.height / roof) * p.length;
  const station = ([a, b, c]: V): V => [
    a * x,
    Math.min(hipLine, b) * lower + Math.max(0, b - hipLine) * upper,
    c * z,
  ];
  return { x, z, lower, upper, station };
}

/** @param p - Complete dimensions. @returns Authored articulation.
 * A rigid axle belongs to only one parent; the neighbouring casing turns
 * around its exact centre. No triangle can stretch across a hinge. */
export function createDraft(p: Controls) {
  const draft = new Draft(),
    { station } = dimensions(p);
  for (const [name, parent, at] of bind) draft.joint(name, parent, station(at));
  return draft;
}

/** @param joints - Palette. @param name - Stable role. @returns Asset space pivot. */
export function jointAt(joints: readonly RigJoint[], name: string) {
  const joint = joints.find((j) => j.id === name);
  if (!joint) throw Error("Absent walker axle " + name);
  return joint.at;
}

/** @param p - Physical proportions and gait. @param joints - Bind palette.
 * @returns Native SDK keys around the *built* pivots. The head focus is
 * the cabin centre, not the rear joint at the end of the flexible collar. */
export function play(p: Controls, joints: readonly RigJoint[]): AssetRig {
  const { station } = dimensions(p);
  const rig: AssetRig = {
    joints,
    stature: p.height,
    channels: [],
    expressions: [],
    clips: [],
    attention: { joint: "head", yaw: 0.15, pitch: 0.09 },
    focus: { joint: 3, at: station([0, 111, 93]), radius: p.height * 0.18 },
  };
  return { ...rig, clips: walkerClips(rig, p.period, p.stride, p.lift) };
}
