import type { Airframe } from "../../shared/fracture/stock";
import { paint } from "./identity";

const sides = ["port", "starboard"];
const pair = (...ends: string[]) => sides.flatMap((side) => ends.map((end) => side + "." + end));
/** Only offset paint strips and seams require explicit supports. The
 * laminated optical surfaces follow a particular panel, not the keel. */
const laminates = new Map<string, string>();
for (const side of sides) {
  for (let i = 1; i < 10; i++) laminates.set(side + ".wing.seam" + String(i), side + ".wing");
  for (let i = 0; i < 8; i++) laminates.set(side + ".pod.seam" + String(i), side + ".pod");
  for (let i = 0; i < 3; i++) {
    laminates.set(side + ".inlet" + String(i), side + ".wing");
    const patch = side + ".panel" + String(i);
    laminates.set(patch, "nose");
    laminates.set(patch + ".pin", "nose");
  }
  for (const end of ["lower", "upper"]) {
    const panel = side + "." + end;
    for (const tag of ["inside", "outside"]) {
      laminates.set(panel + "." + tag, panel);
      laminates.set(panel + "." + tag + ".mark", panel);
    }
    laminates.set(panel + ".lamp", panel + ".aux");
  }
  laminates.set(side + ".light", side + ".pod");
}
/** The empty pilot well, split prow and stand-off collars are true
 * voids. Thick wing stocks close on a cut; lenses and glass break away. */
export const arrowStock: Airframe = {
  roots: ["keel"],
  composite: true,
  laminates,
  machinery: { kind: "bundles", pitch: 0.004 },
  solid: [
    "keel",
    "nose",
    "tail",
    "blister",
    ...pair("tip", "cheek", "pod", "wing", "upper", "lower"),
  ],
  drives: pair("pod"),
  members: [
    "tub",
    "bulkhead",
    "fore.leg",
    ...pair("mount", "aft.leg", "upper.brace", "lower.brace", "hoop"),
  ],
  glass: [paint("glass")],
  optics: [paint("cyan"), paint("amber"), paint("glow")],
  padding: [paint("fabric")],
  courses: new Map([
    ["nose", { kind: "honeycomb", color: [0.25, 0.23, 0.216] }],
    ["tail", { kind: "machinery", color: [0.22, 0.2, 0.181] }],
  ]),
};
