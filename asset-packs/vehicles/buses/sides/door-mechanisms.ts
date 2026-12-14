import type { GalleryJoint } from "@scenurgy/asset-sdk/gallery-provider";
import type { Vec3 } from "@scenurgy/contracts";
import { layout, place, rotate } from "../layout";
import type { BusParameters } from "../parameters";
import {
  doorLeaves,
  frameSeal,
  plugFraction,
  plugThrow,
  sliderTravel,
  swingRadians,
} from "./doors";

/** Each doorway owns only its leaves and the hardware that truly travels;
 * fixed jambs and the steps stay with the bus section. All local dimensions
 * are transformed by the authored section frame and builder scale. */
export function boardingMechanisms(p: BusParameters): GalleryJoint[] {
  const count = doorLeaves(p);
  const folding = p.doorMechanism === "folding";
  const slides = p.doorMechanism === "sliding" || p.doorMechanism === "split";
  const scaled = (v: Vec3): Vec3 => [v[0] * p.scale, v[1] * p.scale, v[2] * p.scale];
  return layout(p).flatMap((unit) =>
    unit.doors.map((door): GalleryJoint => {
      const bank = door.side < 0 ? "sideL" : "sideR";
      const id = "door" + String(door.index);
      const root = unit.id + "." + bank + "." + id;
      const span = door.width - 2 * frameSeal(p);
      const pivot = (station: number): Vec3 =>
        scaled(place(unit, [door.side * (unit.width / 2 + 0.008), 0, station]));
      const local = (delta: Vec3): Vec3 => scaled(rotate(unit.yaw, delta));
      const axis: Vec3 = [0, door.side, 0];
      const fixed: string[] = [];
      const motions: GalleryJoint["motions"][number][] = [];
      for (let i = 0; i < count; i++) {
        const part = root + ".leaf" + String(i);
        if (slides) {
          const { j, stroke } = sliderTravel(p, unit, door, i);
          // The plates lift off the seal before traversing their own pocket;
          // reversing one control naturally closes these stages backwards.
          motions.push(
            {
              root: part,
              kind: "translate",
              delta: local([door.side * plugThrow * (1 + j), 0, 0]),
              phase: [0, plugFraction],
            },
            {
              root: part,
              kind: "translate",
              delta: local([0, 0, stroke]),
              phase: [plugFraction, 1],
            },
          );
          continue;
        }
        const hand = i < (folding ? 2 : 1) ? -1 : 1;
        const outer = door.z + (hand * span) / 2;
        const inner = folding && (i === 1 || i === 2);
        if (inner) {
          // Apply the relative fold first in the closed frame, then carry
          // its pivot along with the outside leaf's rotation around the jamb.
          const joint = pivot(outer - (hand * span) / count);
          motions.push({
            root: part,
            kind: "hinge",
            pivot: joint,
            axis,
            radians: 2 * hand * swingRadians,
          });
          // The guide pin follows the hinge centre but keeps its authored
          // facet orientation. Equal/opposite rotations are a pure orbit.
          motions.push(
            {
              root: part + ".pivot",
              kind: "hinge",
              pivot: joint,
              axis,
              radians: hand * swingRadians,
            },
            {
              root: part + ".pivot",
              kind: "hinge",
              pivot: pivot(outer),
              axis,
              radians: -hand * swingRadians,
            },
          );
        } else {
          fixed.push(part + ".pivot");
        }
        motions.push({
          root: part,
          kind: "hinge",
          pivot: pivot(outer),
          axis,
          radians: -hand * swingRadians,
        });
      }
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
        fixed,
        motions,
      };
    }),
  );
}
