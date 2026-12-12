import { FurnitureBuilder, register } from "../../catalog/provider";
import { studio, dial, count, hardware, ash, oak, walnut, type Inputs } from "../../catalog/stock";
import { type Workshop, row, side, sides } from "../../catalog/workshop";

/** Centimetre-stepped body envelope, independent finish channels and joinery ratios. */
const controls = {
  ...studio([0.94, 0.23, 0.21]),
  ...hardware,
  hooks: count("Hooks", 5, 2, 9),
  rise: dial("Hook lift / height", 0.26, 0.1, 0.41),
  reach: dial("Hook projection / depth", 0.62, 0.34, 0.81),
  second: dial("Lower prong length / depth", 0.31, 0, 0.43),
  shelf: dial("Hat shelf depth / depth", 0.97, 0, 1),
  gauge: dial("Wire radius (m)", 0.009, 0.005, 0.014, 0.001),
  edge: dial("End setback / width", 0.11, 0.06, 0.21),
};
/** A wall-fixed plaque carries a row of individually addressable double hooks under an optional hat shelf. */
export class CoatRailBuilder extends FurnitureBuilder<typeof controls> {
  /** @param b - Material-blind workshop in right-handed metres. @param p - Checked physical controls. */
  override compose(b: Workshop, p: Inputs<typeof controls>) {
    const { width: w, height: h, depth: d } = p;
    const t = d * 0.13,
      Z = p.reach * d,
      r = p.gauge;
    b.board("board.plaque", "wood", [0, h / 2, t / 2], [w, h, t]);
    b.board("moulding.top", "inset", [0, h * 0.92, t], [w * 0.97, h * 0.08, t]);
    if (p.shelf > 0)
      b.board(
        "shelf.hat",
        "inset",
        [0, h + t * 0.3, (d * p.shelf) / 2],
        [w, t * 0.64, d * p.shelf],
      );
    row(p.hooks, w * (0.5 - p.edge), (x, i) => {
      const y = h * 0.42,
        top = y + h * p.rise;
      b.rod(
        "boss." + String(i),
        "metal",
        [x, y, t * 0.68],
        [x, y, t + r],
        Math.min(0.026, h * 0.12),
      );
      b.bend(
        "hook.upper." + String(i),
        "metal",
        [
          [x, y, t],
          [x, y, Z * 0.74],
          [x, top, Z],
        ],
        r,
      );
      if (p.second > 0)
        b.bend(
          "hook.lower." + String(i),
          "metal",
          [
            [x, y, t],
            [x, h * 0.21, t + d * p.second],
            [x, h * 0.32, t + d * p.second],
          ],
          r * 0.72,
        );
      b.mount("peg." + String(i), [x, top, Z]);
    });
    // These support points are on the wall plane, not on the floor.
    for (const s of sides) b.foot(side(s), [s * w * 0.38, h / 2, 0]);
  }
}
/** Demonstrations are ordinary editable controls. No recipe reads a title. */
export default register(new CoatRailBuilder(controls), {
  id: "coat-rail",
  name: "Wall coat rail",
  category: "Fittings",
  description:
    "A wall-fixed plaque carries a row of individually addressable double hooks under an optional hat shelf.",
  mass: 4,
  wall: true,
  examples: [
    ["Mudroom", "Five paired hooks and a deep ledge.", { ...oak }],
    [
      "Railway",
      "Dark seven-hook rail with antique fittings.",
      { ...walnut, hooks: 7, shelf: 0, reach: 0.52, metal: 0xca9853 },
    ],
    [
      "Entry",
      "Compact pale plaque with single pegs.",
      { ...ash, second: 0, hooks: 3, width: 0.71, metal: 0x594f49 },
    ],
  ],
});
