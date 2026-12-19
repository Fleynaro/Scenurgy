import type { MotionFrame, RigJoint } from "@scenurgy/asset-sdk";
import { compileGait, levelStride } from "./gait";
import { sub } from "./geometry";
import { Kinematics } from "./solver";

/** @param joints - Installed human bind palette, even if clips were stripped.
 * @param run - Jog rather than walk.
 * @param pace - Optional nominal game pace, metres per second.
 * @returns The same in-place cycle for previews and distance-driven actors.
 * Solve the middle of three strides so the route never clamps a plant to
 * an endpoint, subtracting travel exactly once. Only local sway remains.
 * No solver or capture data is needed during playback.
 * @param joints - Standing, parent-first native joint palette.
 * @param run - Select the running rather than walking convention.
 * @param pace - Optional stride velocity in metres per second.
 * @param minimumStanceWidth - Minimum sole centre separation, in metres; zero preserves the standard plant.
 * @returns A reusable cycle sampled in place, with native metre root sway and joint rotations. */
export function compileLevelStride(joints: readonly RigJoint[], run: boolean, pace?: number, minimumStanceWidth = 0) {
  const height = (id: string) => joints.find((j) => j.id === id)?.at[1];
  const leg = (height("leftThigh") ?? 0) - (height("leftFoot") ?? 0);
  if (!(leg > 0)) throw RangeError("Expected a standing biped");
  const { step, duration, controls } = levelStride(leg, run, pace);
  // Optional physical width is in metres between sole centres, not an angle added after foot planting.
  const gaitControls = minimumStanceWidth > controls.width ? { ...controls, width: minimumStanceWidth } : controls;
  const path = compileGait(3 * duration, () => gaitControls);
  const solver = new Kinematics({ joints, channels: [] });
  type Pose = Pick<MotionFrame, "rotations" | "translations" | "face">;
  const frames = Array.from({ length: 32 }, (_, i): Pose => {
    const time = duration * (1 + i / 32),
      gait = path(time);
    const frame = solver.solve({ time, tracks: [{ kind: "gait", id: "stride", gait }] });
    return {
      rotations: frame.rotations,
      translations: frame.translations.map((v, index) =>
        joints[index]?.parent === -1 ? sub(v, gait.root.position) : v,
      ),
      face: {},
    };
  });
  return { frames, step, duration };
}
