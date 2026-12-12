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
import { type Workshop, row, side, sides } from "../../catalog/workshop";

/** Centimetre-stepped body envelope, independent finish channels and joinery ratios. */
const controls = {
  ...studio([0.74, 1.04, 0.42]),
  ...hardware,
  bars: count("Drying rails", 3, 1, 6),
  fall: dial("Total height drop / height", 0.27, 0, 0.42),
  spread: dial("Bar spread / depth", 0.72, 0.32, 0.85),
  gauge: dial("Rail radius (m)", 0.017, 0.009, 0.026, 0.001),
  feet: dial("Shoe width / width", 0.1, 0.07, 0.17),
  cap: dial("Terminal projection / radius", 1.65, 0.5, 2.4),
};
/** A cascading run of round towel rails bridges matching end standards on two freestanding shoes. */
export class TowelStandBuilder extends FurnitureBuilder<typeof controls> {
  /** @param b - Material-blind workshop in right-handed metres. @param p - Checked physical controls. */
  override compose(b: Workshop, p: Inputs<typeof controls>) {
    const { width: w, height: h, depth: d } = p;
    const x = w * 0.42,
      r = p.gauge,
      t = h * 0.052;
    for (const s of sides) {
      b.board("foot." + side(s), "wood", [s * x, t / 2, 0], [w * p.feet, t, d]);
      b.foot(side(s), [s * x, 0, 0]);
    }
    b.board("stretcher.bottom", "inset", [0, t * 0.59, 0], [2 * x, t * 0.51, d * 0.17]);
    row(p.bars, (d * p.spread) / 2, (z, i) => {
      const y = h - r - (h * p.fall * i) / Math.max(1, p.bars - 1);
      for (const s of sides) {
        const id = side(s) + "." + String(i);
        b.rod("post." + id, "metal", [s * x, t / 2, z], [s * x, y, z], r * 0.82);
        b.rod(
          "cap." + id,
          "inset",
          [s * x, y, z],
          [s * (x + r * p.cap), y, z],
          r * 1.21,
          0.79,
          0,
          1,
        );
      }
      b.rod("rail." + String(i), "wood", [-x, y, z], [x, y, z], r);
      b.mount("rail." + String(i), [0, y + r, z]);
    });
  }
}
/** Demonstrations are ordinary editable controls. No recipe reads a title. */
export default register(new TowelStandBuilder(controls), {
  id: "towel-stand",
  name: "Floor towel stand",
  category: "Fittings",
  description:
    "A cascading run of round towel rails bridges matching end standards on two freestanding shoes.",
  mass: 7,
  examples: [
    ["Bath", "Three cascading brass rails.", { ...walnut }],
    [
      "Guest room",
      "Single bright bar over blackened oak.",
      { ...ebony, bars: 1, metal: 0xbfc5c8, gauge: 0.022, width: 0.61 },
    ],
    [
      "Laundry",
      "Six staggered narrow rails.",
      { ...ash, bars: 6, fall: 0.39, spread: 0.85, gauge: 0.012, depth: 0.54 },
    ],
  ],
});
