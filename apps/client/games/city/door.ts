import type { MotionVec } from "@scenurgy/asset-sdk";
import type { DriveGround, GroundBlock } from "../drive/contact";
import { footSpeed, stepWalk, type WalkPose } from "./walk";

/** The installed hinge and actual leaf ends, not a global "left" convention. */
export interface DoorSpan {
  readonly sillX: number;
  readonly rear: number;
  readonly front: number;
  readonly readyZ: number;
}

export interface Approach {
  readonly index: number;
  readonly points: readonly Destination[];
  at: number;
}

type Destination = Pick<WalkPose, "x" | "z">;

/** @param local - Sole in the car's local frame.
 * @param door - Installed driver-side port. @returns Either front-side
 * approach, including the hinge at the mirror and the rear edge at the latch.
 * The opposite side is an invitation to walk round, not a second entrance. */
export function frontDoor([x, y, z]: MotionVec, door: DoorSpan) {
  if (Math.abs(y) > 0.64 || Math.abs(x) < Math.abs(door.sillX) - 0.1) return;
  const gap = Math.abs(x) - Math.abs(door.sillX);
  const reach = Math.hypot(gap, Math.max(0, door.rear - z, z - door.front));
  if (reach <= 1.48) return { passenger: x * door.sillX < 0, reach };
  return undefined;
}

/** @param from - Live soles. @param to - One exterior waypoint.
 * @returns Horizontal Euclidean distance in metres. */
export function distance(from: Destination, to: Destination) {
  return Math.hypot(to.x - from.x, to.z - from.z);
}

/** @param ground - Current committed support. @param walker - Live soles.
 * @param car - Parked envelope in the same frame as walking contacts.
 * @param door - Which flank actually has the wheel. @param passenger - Wrong flank.
 * @param solids - All parked walking contacts, including this car.
 * @returns Empty array for an unobstructed driver-side clip, exterior path for
 * the opposite side, or undefined if the approach is obstructed. Only called on F.
 * Validate both corners against the ordinary pedestrian solver, including
 * narrow scenery between endpoints, kerbs, gaps and streamed terrain. */
export function planApproach(
  ground: DriveGround,
  walker: WalkPose,
  car: GroundBlock,
  door: DoorSpan,
  passenger: boolean,
  solids: readonly GroundBlock[],
): readonly Destination[] | undefined {
  const c = Math.cos(car.yaw),
    s = Math.sin(car.yaw);
  const side = Math.sign(door.sillX);
  const at = (x: number, z: number) => ({
    x: car.x + x * c + z * s,
    z: car.z + z * c - x * s,
  });
  // Keep clear of the walking capsule even when a hinge is inset.
  const flank = side * (car.halfWidth + 0.38);
  const ready = at(side * Math.max(car.halfWidth + 0.34, Math.abs(door.sillX) + 0.44), door.readyZ);
  function clear(points: readonly Destination[]) {
    let from = walker;
    for (const target of points) {
      const length = distance(from, target);
      const yaw = Math.atan2(target.x - from.x, target.z - from.z);
      // The walking solver caps coarse requests at a second. Split long
      // vans into multiple sweeps with exactly the same collision checks.
      const count = Math.ceil(length / footSpeed.run);
      for (let i = 0; i < count; i++) {
        const next = stepWalk(
          ground,
          from,
          { yaw, right: 0, forward: 1, running: true },
          length / (footSpeed.run * count),
          solids,
        );
        if (next.blocked || next.elevated) return false;
        from = next;
      }
      if (distance(from, target) > 0.001) return false;
    }
    return Math.abs(from.y - car.yMin) <= 0.64;
  }
  if (!passenger) return clear([ready]) ? [] : undefined;
  const around = (z: number) => [at(-flank, z), at(flank, z), ready];
  const end = car.halfLength + 0.42;
  const nose = around(end),
    tail = around(-end);
  const length = (path: Destination[]) => {
    let total = 0,
      from: Destination = walker;
    for (const p of path) {
      total += distance(from, p);
      from = p;
    }
    return total;
  };
  return (length(nose) <= length(tail) ? [nose, tail] : [tail, nose]).find(clear);
}
