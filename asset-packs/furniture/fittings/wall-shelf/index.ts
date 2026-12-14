import { FurnitureBuilder, register } from "../../catalog/provider";
import {
  studio,
  dial,
  count,
  hardware,
  ash,
  ebony,
  walnut,
  type Inputs,
} from "../../catalog/stock";
import { type Workshop, row } from "../../catalog/workshop";

/** Centimetre-stepped body envelope, independent finish channels and joinery ratios. */
const controls = {
  ...studio([1.09, 0.76, 0.28]),
  ...hardware,
  tiers: count("Shelf count", 3, 1, 5),
  brackets: count("Vertical brackets", 3, 2, 5),
  stock: dial("Shelf thickness (m)", 0.024, 0.016, 0.038, 0.002),
  overhang: dial("End overhang / width", 0.12, 0.055, 0.25, 0.005),
  brace: dial("Bracket depth / depth", 0.73, 0.34, 0.92),
  lip: dial("Edge rise / depth", 0.075, 0, 0.17, 0.005),
};
/** Open boards on individually braced corbels form a wall-mounted shelving run with an optional back lip. */
export class WallShelfBuilder extends FurnitureBuilder<typeof controls> {
  /** @param b - Material-blind workshop in right-handed metres. @param p - Checked physical controls. */
  override compose(b: Workshop, p: Inputs<typeof controls>) {
    const { width: w, height: h, depth: d } = p;
    const t = p.stock,
      pitch = h / p.tiers;
    row(p.brackets, w * (0.5 - p.overhang), (x, i) => {
      b.board("batten." + String(i), "wood", [x, h / 2, t / 2], [2 * t, h, t]);
      b.foot("bracket." + String(i), [x, h * 0.7, 0]);
      for (let j = 1; j <= p.tiers; j++) {
        const id = String(i) + "." + String(j),
          y = pitch * j - t;
        b.rail(
          "brace." + id,
          "metal",
          [x, y - pitch * 0.45, t * 0.7],
          [x, y, d * p.brace],
          t,
          t * 0.83,
        );
        b.board(
          "bracket." + id,
          "metal",
          [x, y - t * 0.39, (d * p.brace) / 2],
          [t * 1.3, t * 0.8, d * p.brace],
        );
      }
    });
    for (let j = 1; j <= p.tiers; j++) {
      const y = pitch * j;
      b.board("shelf." + String(j), "inset", [0, y - t / 2, (t + d) / 2], [w, t, d - t]);
      if (p.lip > 0)
        b.board("lip." + String(j), "wood", [0, y + (d * p.lip) / 2, d - t / 2], [w, p.lip * d, t]);
      b.mount("shelf." + String(j), [0, y, d / 2]);
    }
  }
}
/** Demonstrations are ordinary editable controls. No recipe reads a title. */
export default register(new WallShelfBuilder(controls), {
  id: "wall-shelf",
  name: "Bracket wall shelf",
  category: "Fittings",
  description:
    "Open boards on individually braced corbels form a wall-mounted shelving run with an optional back lip.",
  mass: 8,
  wall: true,
  examples: [
    ["Kitchen", "Three wall rails and low front retaining strips.", { ...ash }],
    [
      "Pantry",
      "Five generous walnut shelves with matching braces.",
      { ...walnut, tiers: 5, height: 1, brackets: 4, metal: 0x836544, lip: 0.12 },
    ],
    [
      "Floating",
      "One long narrow shelf over a pair of dark supports.",
      { ...ebony, tiers: 1, brackets: 2, lip: 0, brace: 0.48, width: 1.4 },
    ],
  ],
});
