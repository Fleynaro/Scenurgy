import {
  composePoses,
  type AssetConstruction,
  type LocalPose,
  type MotionVec,
} from "@scenurgy/asset-sdk";
import type { SeatPort } from "../fabrication/chassis";
import type { MotorcycleParameters } from "./parameters";

/** @param frame - Exact installed construction. @param shift - Road frame offset. @returns A worker-local
 * socket evaluator. Retain only the resolved positions in the portable
 * chassis, not an extra copy of the complete semantic part graph. */
function resolve(frame: AssetConstruction, shift: number) {
  const parts = new Map(frame.parts.map((p) => [p.id, p]));
  const ports = new Map(frame.attachments.map((p) => [p.part, p.pose]));
  return (key: string, socket = true): MotionVec => {
    const leaf = frame.parts.find((p) => p.id === key);
    if (!leaf) throw Error("Missing installed seat contact: " + key);
    const port = ports.get(leaf.id);
    if (socket && !port) throw Error("Missing motorcycle socket: " + key);
    let pose: LocalPose = socket && port ? composePoses(leaf.pose, port) : leaf.pose;
    for (let id = leaf.parent; id !== undefined; ) {
      const part = parts.get(id);
      if (!part) throw Error("Incomplete motorcycle frame");
      pose = composePoses(part.pose, pose);
      id = part.parent;
    }
    const [x, y, z] = pose.position;
    return [x + shift, y, z];
  };
}

/** @param frame - Checked provider stock for this occurrence.
 * @param p - Fabrication geometry (before uniform scaling).
 * @param axis - Unit stem axis. @param pivot - Centre of top clamp.
 * @param lock - Mechanical steering travel, not the projected tyre heading.
 * @param shift - Lateral offset from provider to road coordinates.
 * @returns Exactly one operator, plus any fitted pillion and real sidecar seat. */
export function ridingPlaces(
  frame: AssetConstruction,
  p: MotorcycleParameters,
  axis: MotionVec,
  pivot: MotionVec,
  lock: number,
  shift: number,
): SeatPort[] {
  const place = resolve(frame, shift),
    scale = p.scale;
  const seats: SeatPort[] = [];
  const add = (part: string, peg: MotionVec, driver: boolean) => {
    const support = place(part);
    seats.push({
      part,
      support,
      floor: peg[1],
      ceiling: support[1] + 1.25 * scale,
      toeStop: Math.max(support[2], peg[2]) + 0.32 * scale,
      straddle: {
        scale,
        peg,
        ...(driver && {
          handlebar: {
            axis,
            pivot: [pivot[0] + shift, pivot[1], pivot[2]],
            lock,
            grip: place("bike.cockpit.right.grip"),
          },
        }),
      },
    });
  };
  add("bike.seat", place("bike.frame.right.peg"), true);
  if (p.sidecar !== "none" && p.pod !== "cargo") {
    const part = "bike.pod.seat";
    const support = place(part);
    // The gondola has a low well: 222.5 mm cushion datum above the
    // main body former, with 126 mm reserved for the hull, not the shoe.
    seats.push({
      part,
      support,
      floor: support[1] - 0.0965 * scale,
      ceiling: support[1] + 1.06 * scale,
      toeStop: support[2] + p.podLength * 0.56 * scale,
    });
  }
  if (p.passenger) {
    // The 14 mm peg is a separate rod, with the part datum on its axis.
    const [x, y, z] = place("bike.frame.right.rearPeg", false);
    add("bike.tail.pad", [x, y + 0.014 * scale, z], false);
  }
  return seats;
}
