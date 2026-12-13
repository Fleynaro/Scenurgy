import { applyPose, type LocalPose } from "@scenurgy/asset-sdk";
import type { Run, Socket } from "@scenurgy/levels-pack";
import { upright } from "../main-hangar-scene/placement";

/** A socket is measured in the finished ship frame; the owner binds it
 * to one actual occurrence, even where several identical rooms were reused. */
export interface Door {
  readonly owner: string;
  readonly socket: Socket;
}

/** @param source - A local room-facing Levels aperture. @param pose - SDK
 * upright installation. +Y quaternion rotates +X toward −Z; the Levels
 * bearing increases from +X toward +Z, hence the opposite angle sign. */
export function placeSocket(source: Socket, pose: LocalPose): Socket {
  const [x, y, z, w] = pose.rotation;
  if (x !== 0 || z !== 0 || !(Math.abs(Math.hypot(y, w) - 1) < 1e-8))
    throw RangeError("Expected upright ship placement");
  return { ...source, at: applyPose(source.at, pose), yaw: source.yaw - 2 * Math.atan2(y, w) };
}

/** @returns A non-stretched room placement, matching walking surfaces, not
 * volume centres: the General’s rear landing is above its main floor. No
 * rotation here: preserve the ship's true forward direction. The native
 * seam verifier subsequently checks dimensions, profile and full rotation. */
export function meet(local: Socket, target: Socket): LocalPose {
  const [x, y, z] = target.at;
  return upright([x - local.at[0], y - local.at[1], z - local.at[2]]);
}

/** @returns The same intrinsic arc in a different frame. Only its two
 * endpoint datums move. Do not infer one from the other during verification. */
export function placeRun(run: Run, pose: LocalPose): Run {
  return { ...run, a: placeSocket(run.a, pose), b: placeSocket(run.b, pose) };
}
