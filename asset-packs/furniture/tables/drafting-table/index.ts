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
  type V,
} from "../../catalog/stock";
import { type Workshop, row, side, sides } from "../../catalog/workshop";

/** Centimetre-stepped body envelope, independent finish channels and joinery ratios. */
const controls = {
  ...studio([1.32, 1, 0.85]),
  ...hardware,
  tilt: dial("Board inclination (degrees)", 26, 5, 52, 1),
  spread: dial("Foot span / depth", 0.86, 0.62, 1.15),
  setback: dial("End inset / width", 0.13, 0.07, 0.24),
  sill: dial("Paper stop / height", 0.047, 0.025, 0.075, 0.001),
  thickness: dial("Board stock / height", 0.036, 0.024, 0.058, 0.002),
  guides: count("Edge guide pins", 4, 0, 9),
};
/** A pair of triangular standards, central axle and stay bars carry an inclined drawing board with a tracing lip. */
export class DraftingTableBuilder extends FurnitureBuilder<typeof controls> {
  /** @param b - Material-blind workshop in right-handed metres. @param p - Checked physical controls. */
  override compose(b: Workshop, p: Inputs<typeof controls>) {
    const { width: w, height: h, depth: d } = p;
    const a = (p.tilt * Math.PI) / 180,
      t = h * p.thickness,
      x = w * (0.5 - p.setback),
      z = (d * p.spread) / 2;
    // A signed surface coordinate yields both a point on the tilted worktop
    // and the corresponding undersurface stay without separate angle constants.
    const Q = (X: number, Z: number, Y: number): V => [
      X,
      h + Y * Math.cos(a) - Z * Math.sin(a),
      Y * Math.sin(a) + Z * Math.cos(a),
    ];
    b.board("top.board", "inset", [0, h, 0], [w, t, d], [a, 0, 0]);
    b.board(
      "lip.stop",
      "wood",
      Q(0, d * 0.46, (t + p.sill * h) / 2),
      [w * 0.98, p.sill * h, t],
      [a, 0, 0],
    );
    row(p.guides, w * 0.41, (X, i) => {
      b.rod(
        "guide." + String(i),
        "metal",
        Q(X, -d * 0.45, 0),
        Q(X, -d * 0.45, t * 0.96),
        t * 0.21,
        1,
        0,
        1,
      );
    });
    for (const s of sides) {
      const id = side(s),
        peak = Q(s * x, 0, -t);
      b.board("foot." + id, "wood", [s * x, t, 0], [t * 2, 2 * t, 2 * z]);
      b.foot(id, [s * x, 0, 0]);
      for (const r of sides)
        b.rail(
          "brace." + id + "." + side(r),
          "wood",
          [s * x, t, r * z * 0.88],
          peak,
          t * 1.46,
          t * 1.53,
        );
      b.rod("stay." + id, "metal", [s * x, t, -z * 0.87], Q(s * x, -d * 0.36, -t * 0.43), t * 0.48);
    }
    b.rod("axle.bar", "metal", Q(-x - t, 0, -t), Q(x + t, 0, -t), t * 0.79);
    b.mount("paper", Q(0, 0, t / 2));
  }
}
/** Demonstrations are ordinary editable controls. No recipe reads a title. */
export default register(new DraftingTableBuilder(controls), {
  id: "drafting-table",
  name: "Drafting table",
  category: "Tables",
  description:
    "A pair of triangular standards, central axle and stay bars carry an inclined drawing board with a tracing lip.",
  mass: 29,
  examples: [
    ["Architect", "Inclined ash board and dark pivot axle.", { ...ash, metal: 0x494951 }],
    [
      "Atelier",
      "Near-upright drafting board with brass stop pins.",
      { ...walnut, tilt: 48, guides: 7, sill: 0.063 },
    ],
    [
      "Plan table",
      "Broad shallow tilt and low stop.",
      { ...ebony, inset: 0xc4b193, tilt: 8, guides: 0, width: 1.61 },
    ],
  ],
});
