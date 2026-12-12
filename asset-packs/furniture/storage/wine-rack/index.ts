import { FurnitureBuilder, register } from "../../catalog/provider";
import {
  studio,
  dial,
  count,
  hardware,
  oak,
  ebony,
  walnut,
  type Inputs,
} from "../../catalog/stock";
import { type Workshop, side, sides } from "../../catalog/workshop";

/** Centimetre-stepped body envelope, independent finish channels and joinery ratios. */
const controls = {
  ...studio([0.82, 0.87, 0.35]),
  ...hardware,
  rows: count("Bottle levels", 5, 2, 7),
  columns: count("Bays per level", 5, 2, 8),
  heightStop: dial("Separator rise / pitch", 0.24, 0.12, 0.4),
  diameter: dial("Peg diameter / pitch", 0.17, 0.1, 0.24),
  stock: dial("Frame stock (m)", 0.034, 0.02, 0.05, 0.002),
  lift: dial("Bottom rail / height", 0.12, 0.09, 0.23),
  insetRail: dial("Rail setback / depth", 0.19, 0.12, 0.3),
};
/** Paired combs with raised bottle cradles connect front and rear rails in a freestanding cellar rack. */
export class WineRackBuilder extends FurnitureBuilder<typeof controls> {
  /** @param b - Material-blind workshop in right-handed metres. @param p - Checked physical controls. */
  override compose(b: Workshop, p: Inputs<typeof controls>) {
    const { width: w, height: h, depth: d } = p;
    const t = p.stock,
      x = (w - t) / 2,
      z = d * (0.5 - p.insetRail),
      pitch = (w - 2 * t) / p.columns,
      dy = (h * (1 - p.lift) - t) / p.rows;
    for (const s of sides) {
      b.board("cheek." + side(s), "wood", [s * x, (h - t) / 2, 0], [t, h - t, d]);
      b.foot(side(s), [s * x, 0, 0]);
    }
    b.board("top.board", "inset", [0, h - t / 2, 0], [w + t, t, d]);
    for (let i = 0; i < p.rows; i++) {
      const y = p.lift * h + i * dy;
      for (const s of sides) {
        const id = String(i) + "." + side(s);
        b.board("rail." + id, "inset", [0, y, s * z], [w - 2 * t, t, t * 1.3]);
        // Interior separators number one fewer than clear bays; the two case
        // sides act as the outside separators and are not duplicated as pins.
        for (let j = 1; j < p.columns; j++) {
          const X = pitch * (j - p.columns / 2);
          b.rod(
            "separator." + id + "." + String(j),
            "metal",
            [X, y, s * z],
            [X, y + t / 2 + dy * p.heightStop, s * z],
            (pitch * p.diameter) / 2,
            0.81,
            0,
            1,
          );
        }
      }
      b.mount("tier." + String(i), [0, y + t / 2, 0]);
    }
  }
}
/** Demonstrations are ordinary editable controls. No recipe reads a title. */
export default register(new WineRackBuilder(controls), {
  id: "wine-rack",
  name: "Wine rack",
  category: "Storage",
  description:
    "Paired combs with raised bottle cradles connect front and rear rails in a freestanding cellar rack.",
  mass: 15,
  examples: [
    ["Cellar", "Five by five open comb rack with brass pegs.", { ...oak }],
    [
      "Dining",
      "Small walnut twelve-bottle display.",
      { ...walnut, rows: 3, columns: 4, width: 0.64, height: 0.66 },
    ],
    [
      "Wall unit",
      "Tall blackened stock with dense raised slots.",
      { ...ebony, rows: 7, columns: 8, width: 1.1, height: 1.17, metal: 0xb29060 },
    ],
  ],
});
