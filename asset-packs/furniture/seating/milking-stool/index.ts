import { FurnitureBuilder, register } from "../../catalog/provider";
import {
  studio,
  dial,
  count,
  turning,
  ash,
  oak,
  walnut,
  type Inputs,
  type V,
} from "../../catalog/stock";
import { type Workshop } from "../../catalog/workshop";

/** Centimetre-stepped body envelope, independent finish channels and joinery ratios. */
const controls = {
  ...studio([0.43, 0.43, 0.35]),
  ...turning,
  feet: count("Foot count", 3, 3, 6),
  splay: dial("Leg spread / rise", 0.14, 0.03, 0.22),
  thickness: dial("Seat depth / height", 0.14, 0.08, 0.22),
  stretcher: dial("Stretcher / leg height", 0.31, 0, 0.57),
  radius: dial("Seat corner fraction", 0.71, 0.08, 0.86),
};
/** Short angled round legs mortise into a chunky shaped milking seat with a stretcher polygon. */
export class MilkingStoolBuilder extends FurnitureBuilder<typeof controls> {
  /** @param b - Material-blind workshop in right-handed metres. @param p - Checked physical controls. */
  override compose(b: Workshop, p: Inputs<typeof controls>) {
    const { width: w, height: h, depth: d } = p;
    const h0 = h * (1 - p.thickness),
      r = Math.min(w, d) * 0.064 * p.gauge;
    b.board(
      "seat.plank",
      "inset",
      [0, (h + h0) / 2, 0],
      [w, h - h0, d],
      [0, 0, 0],
      2,
      p.radius,
      0.34 + 0.66 * p.rounding,
    );
    // Equiangular legs stay inside the slab even when its aspect ratio changes.
    const node = (i: number, t: number): V => {
      const angle = (2 * Math.PI * i) / p.feet,
        q = h0 * (1 - t) * p.splay;
      return [(w * 0.29 + q) * Math.sin(angle), h0 * t, (d * 0.29 + q) * Math.cos(angle)];
    };
    for (let i = 0; i < p.feet; i++) {
      const shrink = 1 - p.taper * 0.48;
      b.rod(
        "leg." + String(i),
        "wood",
        node(i, 0),
        node(i, 1),
        r * shrink,
        1 / shrink,
        p.turn,
        2,
        true,
      );
      b.foot("post." + String(i), node(i, 0));
      if (p.stretcher > 0)
        b.rod(
          "stretcher." + String(i),
          "wood",
          node(i, Math.max(p.stretcher, r / h0)),
          node(i + 1, Math.max(p.stretcher, r / h0)),
          r * 0.48,
        );
    }
    b.mount("seat", [0, h, 0]);
  }
}
/** Demonstrations are ordinary editable controls. No recipe reads a title. */
export default register(new MilkingStoolBuilder(controls), {
  id: "milking-stool",
  name: "Backless stool",
  category: "Seating",
  description:
    "Short angled round legs mortise into a chunky shaped milking seat with a stretcher polygon.",
  mass: 4,
  examples: [
    ["Milking", "Three stout tapered ash legs.", { ...ash }],
    [
      "Monastery",
      "Four pegs and a heavy dark slab.",
      { ...oak, feet: 4, gauge: 1.3, turn: 0, thickness: 0.21, radius: 0.16 },
    ],
    [
      "Workshop",
      "Round-edged five-foot stand.",
      { ...walnut, feet: 5, splay: 0.21, turn: 0.84, stretcher: 0.46 },
    ],
  ],
});
