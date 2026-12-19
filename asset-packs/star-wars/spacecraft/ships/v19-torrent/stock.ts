import type { Airframe } from "../../shared/fracture/stock";
import { paint } from "./identity";

/** Bulk members are closed, not a fill across the transparent pilot opening
 * or cylindrical engine intakes. Bias-separated paint belongs to its plate. */
const pods = ["port", "starboard"];
const laminates = new Map<string, string>([
  ["tail.seams", "tail"],
  ["tail.rake", "tail"],
  ["tail.crest", "tail"],
]);
for (const id of pods) {
  for (const suffix of ["bars", "repair", "seams", "insignia", "root", "insets", "stencils"])
    laminates.set(id + ".foil." + suffix, id + ".foil");
  for (const suffix of ["paint", "panels", "line"])
    laminates.set(id + ".wing." + suffix, id + ".wing");
}
export const torrentStock: Airframe = {
  roots: ["keel"],
  composite: true,
  machinery: { kind: "bundles", pitch: 0.005 },
  solid: [
    "keel",
    "bow",
    "aft",
    "tail",
    "tail.hub",
    ...pods.flatMap((id) => [
      id + ".wing",
      id + ".cheek",
      id + ".foil",
      id + ".spine",
      id + ".nose",
    ]),
  ],
  members: [
    "bath",
    "canopy",
    "tail.hinge",
    "socket",
    "bow.leg",
    ...pods.flatMap((id) => [id + ".pod", id + ".leg", id + ".foil.flange"]),
  ],
  drives: pods.map((id) => id + ".pod.drive"),
  glass: [paint("glass")],
  padding: [paint("seat")],
  optics: [paint("glow"), paint("cyan"), paint("amber"), paint("scopeGlass")],
  laminates,
};
