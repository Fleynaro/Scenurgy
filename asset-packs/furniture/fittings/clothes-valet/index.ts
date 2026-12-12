import { FurnitureBuilder, register } from "../../catalog/provider";
import {
  studio,
  dial,
  count,
  turning,
  hardware,
  oak,
  ebony,
  walnut,
  type Inputs,
  type V,
} from "../../catalog/stock";
import { type Workshop, side, sides } from "../../catalog/workshop";
import { planks } from "../../catalog/joints";

/** Centimetre-stepped body envelope, independent finish channels and joinery ratios. */
const controls = {
  ...studio([0.55, 1.19, 0.44]),
  ...hardware,
  ...turning,
  slope: dial("Shoulder drop / width", 0.13, 0.03, 0.26),
  rise: dial("Trouser bar / height", 0.76, 0.61, 0.86),
  tray: dial("Tray depth / depth", 0.48, 0.28, 0.61),
  brims: dial("Tray lip (m)", 0.021, 0.012, 0.042, 0.001),
  slats: count("Base slats", 4, 2, 8),
  spread: dial("Post separation / width", 0.57, 0.38, 0.76),
};
/** A shaped shoulder yoke, elevated trouser bar and shallow accessory tray rise above an open shoe base. */
export class ClothesValetBuilder extends FurnitureBuilder<typeof controls> {
  /** @param b - Material-blind workshop in right-handed metres. @param p - Checked physical controls. */
  override compose(b: Workshop, p: Inputs<typeof controls>) {
    const { width: w, height: h, depth: d } = p;
    const x = (w * p.spread) / 2,
      r = Math.min(w, d) * 0.046 * p.gauge,
      y = h * p.rise,
      z = d * 0.25;
    for (const s of sides) {
      const id = side(s);
      b.board("foot." + id, "wood", [s * x, r, 0], [r * 2.75, 2 * r, d]);
      b.foot(id, [s * x, 0, 0]);
      b.rod("post." + id, "wood", [s * x, r, -z], [s * x, y, -z], r, 1 - p.taper * 0.42, p.turn);
      b.rod("brace." + id, "metal", [s * x, y, -z], [s * x, y, z], r * 0.56);
    }
    planks(b, {
      prefix: "shoe",
      w: 2 * x + r,
      d: d * 0.9,
      y: r * 2.34,
      t: r * 0.84,
      n: p.slats,
      gap: 0.12,
    });
    b.rod("rail.trousers", "metal", [-w * 0.46, y, z], [w * 0.46, y, z], r * 0.86);
    const depth = d * p.tray,
      Z = -z + depth / 2;
    b.board("tray.panel", "inset", [0, y, Z], [2 * x + 3 * r, r, depth]);
    for (const s of sides)
      b.board(
        "lip." + side(s),
        "wood",
        [0, y + p.brims / 2, Z + (s * (depth - r)) / 2],
        [2 * x + 3 * r, p.brims, r],
      );
    b.rod("neck.hanger", "metal", [0, y, -z], [0, h, -z], r * 0.69);
    // A quadratic shoulder fall distributes the slope instead of a sharp centre joint.
    b.bend(
      "yoke.shoulder",
      "wood",
      Array.from({ length: 11 }, (_, i): V => {
        const u = i * 0.2 - 1;
        return [(u * w) / 2, h - p.slope * w * u * u, -z];
      }),
      r * 1.17,
    );
    b.mount("hanger", [0, h, -z]);
  }
}
/** Demonstrations are ordinary editable controls. No recipe reads a title. */
export default register(new ClothesValetBuilder(controls), {
  id: "clothes-valet",
  name: "Clothes valet",
  category: "Fittings",
  description:
    "A shaped shoulder yoke, elevated trouser bar and shallow accessory tray rise above an open shoe base.",
  mass: 8,
  examples: [
    ["Tailor", "Bent shoulders, brass bar and varnished accessory tray.", { ...walnut }],
    [
      "Oak valet",
      "Heavy stock with deeply sloping shoulders.",
      { ...oak, turn: 0.96, slope: 0.21, slats: 6, gauge: 1.22 },
    ],
    [
      "Hotel",
      "Brushed trim and straight dark support posts.",
      { ...ebony, metal: 0xc2cbd1, turn: 0, slope: 0.08, rise: 0.82 },
    ],
  ],
});
