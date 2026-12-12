import { FurnitureBuilder, register } from "../../catalog/provider";
import {
  studio,
  dial,
  count,
  textile,
  turning,
  ash,
  walnut,
  type Inputs,
} from "../../catalog/stock";
import { type Workshop, row } from "../../catalog/workshop";
import { legs } from "../../catalog/joints";

/** Centimetre-stepped body envelope, independent finish channels and joinery ratios. */
const controls = {
  ...studio([0.59, 0.38, 0.45]),
  ...turning,
  ...textile,
  feet: dial("Foot height / height", 0.35, 0.16, 0.48),
  loft: dial("Upholstery roll-off", 0.47, 0.11, 0.68),
  columns: count("Button columns", 4, 0, 8),
  rows: count("Button rows", 3, 1, 6),
  trimDepth: dial("Welt fraction", 0.06, 0.03, 0.13),
};
/** A deep piped ottoman seat carries a quilted grid of cloth buttons on four squat bun feet. */
export class FootstoolBuilder extends FurnitureBuilder<typeof controls> {
  /** @param b - Material-blind workshop in right-handed metres. @param p - Checked physical controls. */
  override compose(b: Workshop, p: Inputs<typeof controls>) {
    const { width: w, height: h, depth: d } = p;
    const y = p.feet * h,
      r = Math.min(w, d),
      t = h * p.trimDepth;
    legs(b, p, [w * 0.72, y, d * 0.72], r * 0.092);
    b.board("rail.apron", "inset", [0, y + h * 0.044, 0], [w * 0.96, h * 0.094, d * 0.96]);
    const base = y + h * 0.087;
    b.pad("seat.cushion", "fabric", [0, (h + base) / 2, 0], [w, h - base, d], [0, 0, 0], p.loft);
    b.board("welt.lower", "trim", [0, base, 0], [w * 0.98, t, d * 0.98], [0, 0, 0], 1, p.loft);
    // Keep the button grid inside the flat area, never suspended over eased corners.
    row(p.columns, w * 0.31, (x, i) => {
      row(p.rows, d * 0.28, (z, j) => {
        b.disc(
          "button." + String(i) + "." + String(j),
          "trim",
          [x, h, z],
          [r * 0.045, r * 0.016, r * 0.045],
          0,
        );
      });
    });
    b.mount("pad", [0, h, 0]);
  }
}
/** Demonstrations are ordinary editable controls. No recipe reads a title. */
export default register(new FootstoolBuilder(controls), {
  id: "footstool",
  name: "Upholstered footstool",
  category: "Seating",
  description:
    "A deep piped ottoman seat carries a quilted grid of cloth buttons on four squat bun feet.",
  mass: 6,
  examples: [
    ["Ottoman", "Three rows of pale cloth buttons.", {}],
    [
      "Royal",
      "Deep wine cushion, walnut and dense buttoning.",
      { ...walnut, fabric: 0x942e48, trim: 0xf2ba6b, turn: 1, columns: 6, rows: 4 },
    ],
    [
      "Plain",
      "Low natural ash feet, square undivided pad.",
      { ...ash, fabric: 0xbaac8c, trim: 0x796953, turn: 0, columns: 0, loft: 0.17, feet: 0.27 },
    ],
  ],
});
