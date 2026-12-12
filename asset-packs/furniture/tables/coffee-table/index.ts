import { FurnitureBuilder, register } from "../../catalog/provider";
import {
  studio,
  dial,
  count,
  tint,
  hardware,
  ash,
  oak,
  ebony,
  type Inputs,
} from "../../catalog/stock";
import { type Workshop, side, sides } from "../../catalog/workshop";
import { planks } from "../../catalog/joints";

/** Centimetre-stepped body envelope, independent finish channels and joinery ratios. */
const controls = {
  ...studio([1.24, 0.43, 0.69]),
  ...hardware,
  glass: tint("Transmitted glass tint", 0xa4c7d8),
  edge: dial("Frame width / depth", 0.105, 0.06, 0.17, 0.005),
  shelf: count("Shelf planks", 5, 0, 9),
  shelfLift: dial("Shelf height / height", 0.26, 0.16, 0.52),
  insetLeg: dial("Sled setback / width", 0.1, 0.06, 0.22),
  stock: dial("Sled gauge / height", 0.096, 0.06, 0.135, 0.001),
  pane: dial("Pane thickness (m)", 0.012, 0.006, 0.026, 0.002),
};
/** A low twin-sled base carries a floating inset glass panel and an optional slatted magazine tier. */
export class CoffeeTableBuilder extends FurnitureBuilder<typeof controls> {
  /** @param b - Material-blind workshop in right-handed metres. @param p - Checked physical controls. */
  override compose(b: Workshop, p: Inputs<typeof controls>) {
    const { width: w, height: h, depth: d } = p;
    const x = w * (0.5 - p.insetLeg),
      z = d * 0.39,
      t = h * p.stock,
      a = d * p.edge,
      y = h - t;
    for (const s of sides) {
      b.board("rail.long." + side(s), "wood", [0, h - t / 2, (s * (d - a)) / 2], [w, t, a]);
      b.board(
        "rail.short." + side(s),
        "wood",
        [(s * (w - a)) / 2, h - t / 2, 0],
        [a, t, d - 2 * a],
      );
      b.board("sled." + side(s), "metal", [s * x, t / 2, 0], [t, t, z * 2 + t]);
      b.foot(side(s), [s * x, 0, 0]);
      for (const q of sides)
        b.board(
          "post." + side(s) + "." + side(q),
          "metal",
          [s * x, h / 2, q * z],
          [t, h - 2 * t, t],
        );
      b.board("brace." + side(s), "metal", [s * x, y - t / 2, 0], [t, t, 2 * z + t]);
      if (p.shelf > 0)
        b.board("bearer." + side(s), "metal", [s * x, p.shelfLift * h, 0], [t, t, 2 * z]);
    }
    b.board(
      "pane.center",
      "glass",
      [0, h - p.pane / 2, 0],
      [w - 2 * a, p.pane, d - 2 * a],
      [0, 0, 0],
      2,
      0,
    );
    if (p.shelf > 0)
      planks(b, {
        prefix: "rack",
        w: 2 * x + t,
        d: d * 0.62,
        n: p.shelf,
        t: t * 0.48,
        y: h * p.shelfLift + t * 0.73,
        gap: 0.1,
      });
    b.mount("table", [0, h, 0]);
  }
}
/** Demonstrations are ordinary editable controls. No recipe reads a title. */
export default register(new CoffeeTableBuilder(controls), {
  id: "coffee-table",
  name: "Coffee table",
  category: "Tables",
  description:
    "A low twin-sled base carries a floating inset glass panel and an optional slatted magazine tier.",
  mass: 23,
  examples: [
    ["Gallery", "Cool glazing on bronzed sleds.", { ...ebony, inset: 0x99624c }],
    [
      "Loft",
      "Clear wide pane without a shelf.",
      { ...ash, glass: 0xcce6e7, metal: 0x383e42, edge: 0.065, shelf: 0, width: 1.53 },
    ],
    [
      "Atrium",
      "Warm glass, strong oak surround and high rack.",
      { ...oak, glass: 0xd3a957, edge: 0.16, shelf: 8, shelfLift: 0.43 },
    ],
  ],
});
