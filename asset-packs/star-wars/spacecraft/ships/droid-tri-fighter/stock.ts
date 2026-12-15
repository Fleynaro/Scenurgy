import type { Airframe } from "../../shared/fracture/stock";
import { paint, spokes } from "./identity";

/** Closed plate shells and core are solid. The gyro's bore and aft wells
 * are intentionally hollow. Only exact drawn trim gets a depth-bias bond;
 * neither the fins nor the drives become roots when a support breaks. */
const laminates = new Map<string, string>();
for (const id of spokes) {
  for (const wing of ["fore", "aft"]) {
    const base = id + "." + wing;
    for (const side of ["port", "starboard"]) {
      const cheek = base + "." + side;
      for (const suffix of ["", ".key", ".trim", ".hem", ".notch", ".star"])
        laminates.set(cheek + suffix, base);
      for (let i = 0; i < 7; i++) laminates.set(cheek + ".tooth" + String(i), base);
    }
  }
  laminates.set(id + ".drive.ring", id + ".drive.base");
}
export const triStock: Airframe = {
  roots: ["core"],
  composite: true,
  laminates,
  machinery: { kind: "honeycomb", pitch: 0.006 },
  courses: new Map([["core", { kind: "machinery", color: [0.25, 0.23, 0.24] }]]),
  solid: [
    "core",
    "axis",
    "trunk",
    "brow",
    "stem",
    ...spokes.flatMap((id) => [
      id,
      id + ".fore",
      id + ".aft",
      id + ".bridge",
      id + ".drive",
      id + ".drive.base",
      id + ".drive.cap",
    ]),
  ],
  members: [
    "gyro",
    "gimbal",
    "nose",
    ...spokes.flatMap((id) => [id + ".pin", id + ".drive.foot", id + ".drive.hood"]),
  ],
  drives: spokes.map((id) => id + ".drive"),
  optics: [paint("eye"), paint("star"), paint("ring"), paint("glow")],
};
