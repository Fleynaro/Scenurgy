import { FurnitureBuilder, register } from "../../catalog/provider";
import {
  studio,
  dial,
  count,
  textile,
  hardware,
  ash,
  walnut,
  type Inputs,
} from "../../catalog/stock";
import { type Workshop, row, side, sides } from "../../catalog/workshop";
import { runners } from "../../catalog/joints";

/** Centimetre-stepped body envelope, independent finish channels and joinery ratios. */
const controls = {
  ...studio([0.66, 0.78, 1.1]),
  ...textile,
  ...hardware,
  spread: dial("Basket flare / width", 0.09, 0.02, 0.16),
  rise: dial("Runner curve / depth", 0.09, 0.04, 0.17),
  deck: dial("Basket base / height", 0.42, 0.35, 0.52),
  bars: count("Side slats", 9, 5, 16),
  gauge: dial("Runner radius / width", 0.044, 0.03, 0.06, 0.002),
  pad: dial("Mattress depth / height", 0.095, 0.05, 0.14, 0.005),
  band: dial("End band / height", 0.055, 0.02, 0.09, 0.005),
};
/** Curved runners support a raised rocking basket with flared rails, slatted sides and a fitted pad. */
export class RockingCradleBuilder extends FurnitureBuilder<typeof controls> {
  /** @param b - Material-blind workshop in right-handed metres. @param p - Checked physical controls. */
  override compose(b: Workshop, p: Inputs<typeof controls>) {
    const { width: w, height: h, depth: d } = p;
    const r = w * p.gauge,
      y = p.deck * h,
      x = w * (0.46 - p.spread),
      z = d * 0.36;
    runners(b, 0, 2 * x, d, d * p.rise, r);
    for (const s of sides) {
      for (const a of sides) {
        // The runner has a known parabolic rise; anchor each strut on its centreline.
        b.rod(
          "strut." + side(s) + "." + side(a),
          "wood",
          [s * x, r + 0.24 * p.rise * d, a * d * 0.25],
          [s * x, y, a * d * 0.25],
          r,
          0.92,
          0.44,
        );
      }
      b.board("rail." + side(s), "wood", [s * 0.46 * w, h - r, 0], [r * 2, r * 1.8, z * 2]);
      row(p.bars, z - r * 1.5, (a, i) => {
        b.rail(
          "slat." + side(s) + "." + String(i),
          "inset",
          [s * x, y, a],
          [s * 0.46 * w, h - r, a],
          r * 1.18,
          (z * 1.3) / p.bars,
        );
      });
      b.board("panel." + side(s), "wood", [0, (y + h) / 2, s * z], [w, h - y, 2 * r]);
      b.board(
        "band." + side(s),
        "metal",
        [0, h - r * 1.6, s * (z + r)],
        [w * 0.9, p.band * h, r * 0.15],
        [0, 0, 0],
        1,
      );
    }
    b.board("deck.base", "wood", [0, y, 0], [2 * x + 2 * r, 2 * r, 2 * z]);
    b.pad(
      "mattress.pad",
      "fabric",
      [0, y + r + (h * p.pad) / 2, 0],
      [2 * x - r, h * p.pad, 2 * z - 2 * r],
      [0, 0, 0],
      0.16,
    );
    b.pad(
      "blanket.wrap",
      "trim",
      [0, y + r + h * p.pad, z * 0.45],
      [2 * x - r, h * p.pad * 0.29, z * 0.8],
    );
    b.mount("bed", [0, y + r + h * p.pad, 0]);
  }
}
/** Demonstrations are ordinary editable controls. No recipe reads a title. */
export default register(new RockingCradleBuilder(controls), {
  id: "rocking-cradle",
  name: "Rocking cradle",
  category: "Lounge",
  description:
    "Curved runners support a raised rocking basket with flared rails, slatted sides and a fitted pad.",
  mass: 13,
  examples: [
    [
      "Maple",
      "Flared side slats and gold edge strips.",
      { ...ash, fabric: 0xe5dccb, trim: 0xd38365 },
    ],
    [
      "Heirloom",
      "Tall dark basket with a bright end inlay.",
      { ...walnut, bars: 14, rise: 0.15, spread: 0.14, metal: 0xe7ad5e, trim: 0x9a3940 },
    ],
    [
      "Compact",
      "Small painted basket, sparse side planks.",
      { wood: 0x758a84, inset: 0xe7ddc7, width: 0.53, depth: 0.86, bars: 6, rise: 0.06 },
    ],
  ],
});
