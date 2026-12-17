import type { Draft, V } from "@scenurgy/buildings-pack/houses/draft";
import type { Block } from "./parameters";
import { walkUpAxis, walkUpSectionWidth } from "./site";

/** Exterior termination of a stair on a flat walk-up. A single construction
 * order is used along a block; positions belong to stair cores, not roof pixels.
 * @param d - Current geometry tier; feature-local samples are identical at all tiers.
 * @param p - Resolved walk-up recipe; gabled attics have their own construction.
 * @param deck - Finished membrane surface, in asset-space metres above ground. */
export function roofAccess(d: Draft, p: Block, deck: number): void {
  if (p.roof !== "flat" || p.roofAccess === "none") return;
  const tall =
    p.roofAccess === "headhouse" ||
    (p.roofAccess === "auto" &&
      p.floors >= 4 &&
      d.random("roof.access.order") < 0.32 + (p.finish === "brick" ? 0.24 : 0) + p.repairs * 0.21);
  const step = walkUpSectionWidth(p);
  // Group adjacent stair sections along the shared roof. Bound the group span
  // rather than copying the same fitting to each section on a short block.
  const groups = Math.ceil(p.sections / Math.max(1, Math.floor(52 / step)));
  for (let group = 0; group < groups; group++) {
    const begin = Math.floor((group * p.sections) / groups),
      end = Math.floor(((group + 1) * p.sections) / groups);
    const section = begin + Math.floor(d.random(`roof.access.site${group}`) * (end - begin));
    const id = `roof.access${section}`,
      parent = { parent: id };
    const x = walkUpAxis(p, section, step),
      w = tall ? p.coreWidth * 0.78 : 0.91;
    // Extract stacks live no further than 0.177 * depth + their cap's half
    // depth (0.37 m). Keep this run clear even on a nine-metre shallow block.
    const inside = p.depth * 0.177 + 0.37 + 0.3;
    const outside = p.depth / 2 - 0.17 - 0.48;
    const depth = Math.min(tall ? 2.02 : 1.16, outside - inside - 0.16);
    const z = (inside + outside) / 2,
      h = tall ? 2.08 : 0.24 + 0.12 * d.random(id + ".curb");
    const slope = tall ? 0.088 : 0.045,
      roof = deck + h;
    const roofY = (at: number) => roof + (at - z) * slope;
    const poly = (sx: number, sz: number, top: boolean): V => {
      const at = z + (sz * depth) / 2;
      return [x + (sx * w) / 2, top ? roofY(at) : deck, at];
    };
    d.group(id, "RoofAccess", [x, deck, z], "roof");
    const stock = tall ? "wall" : "rail";
    for (const sign of [-1, 1]) {
      d.face(
        id + ".body",
        "RoofUpstand",
        stock,
        [sign, 0, 0],
        [poly(sign, -1, false), poly(sign, 1, false), poly(sign, 1, true), poly(sign, -1, true)],
        parent,
      );
      d.face(
        id + ".body",
        "RoofUpstand",
        stock,
        [0, 0, sign],
        [poly(-1, sign, false), poly(1, sign, false), poly(1, sign, true), poly(-1, sign, true)],
        parent,
      );
    }
    const extent = depth + 0.14,
      angle = -Math.atan(slope),
      thick = tall ? 0.11 : 0.065;
    // Bottom plane and walls meet at the same sloped datum. The small cap
    // overlaps the walls by 5 mm, with real returns visible at oblique angles.
    d.box(
      id + ".cap",
      "RoofAccessCover",
      "metal",
      [x, roof + thick / (2 * Math.cos(angle)) - 0.005, z],
      [w + 0.14, thick, extent / Math.cos(angle)],
      { ...parent, rotateX: angle },
    );
    if (tall) {
      // A closed service door faces sideways along the roof, not towards
      // the parapet. The occupied interior stays sealed: no entry port.
      const hand = d.random(id + ".hand") < 0.5 ? -1 : 1;
      d.box(
        id + ".door",
        "DoorPanel",
        "dark",
        [x + hand * (w / 2 + 0.013), deck + 0.97, z],
        [0.038, 1.88, 0.84],
        parent,
      );
      if (d.level < 2)
        d.box(
          id + ".drip",
          "CanopyTrim",
          "metal",
          [x + hand * (w / 2 + 0.067), deck + 1.945, z],
          [0.16, 0.041, 0.97],
          parent,
        );
    } else if (d.level < 2) {
      // The exterior cover's actual folded edge takes the hinge straps;
      // small hardware vanishes at Far without changing the curb or cap.
      const at = z + depth * 0.32;
      for (const hand of [-1, 1])
        d.box(
          id + `.hinge${hand}`,
          "RoofHinge",
          "rail",
          [x + hand * w * 0.3, roofY(at) + thick / Math.cos(angle), at],
          [0.074, 0.035, 0.24],
          { ...parent, rotateX: angle },
        );
    }
  }
}
