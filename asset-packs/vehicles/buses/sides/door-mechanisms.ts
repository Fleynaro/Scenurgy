import type { GalleryJoint } from "@scenurgy/asset-sdk/gallery-provider";
import type { Vec3 } from "@scenurgy/contracts";
import { layout, place } from "../layout";
import type { BusParameters } from "../parameters";
import { frameSeal, swingRadians } from "./doors";

/** One physical hinge on each jamb. The leaf's side and the direction to
 * the opposite jamb both contribute to its signed Y rotation. The result
 * mounts each opening on its own bent section, preserving scale and yaw. */
export function boardingMechanisms(p: BusParameters): GalleryJoint[] {
  if (p.doorMechanism !== "swing") return [];
  return layout(p).flatMap((unit) =>
    unit.doors.map((door): GalleryJoint => {
      const bank = door.side < 0 ? "sideL" : "sideR";
      const id = "door" + String(door.index);
      const root = unit.id + "." + bank + "." + id;
      const span = door.width - 2 * frameSeal(p);
      const pivot = (hand: number): Vec3 => {
        const mount = place(unit, [
          door.side * (unit.width / 2 + 0.008),
          0,
          door.z + (hand * span) / 2,
        ]);
        return [mount[0] * p.scale, mount[1] * p.scale, mount[2] * p.scale];
      };
      return {
        id: "doors",
        path: [unit.id, bank, id],
        label:
          (door.side < 0 ? "Left" : "Right") +
          " boarding doors · " +
          (unit.index + 1).toString() +
          "." +
          (door.index + 1).toString(),
        initial: p.doorOpen / 100,
        durationTicks: 68,
        fixed: [root + ".leaf0.pivot", root + ".leaf1.pivot"],
        motions: [-1, 1].map((hand, index) => ({
          root: root + ".leaf" + String(index),
          kind: "hinge",
          pivot: pivot(hand),
          axis: [0, door.side, 0],
          radians: -hand * swingRadians,
        })),
      };
    }),
  );
}
