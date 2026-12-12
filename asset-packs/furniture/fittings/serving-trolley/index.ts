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
  ...studio([0.79, 0.84, 0.46]),
  ...hardware,
  tiers: count("Trays", 2, 2, 4),
  wheel: dial("Caster radius (m)", 0.049, 0.03, 0.067, 0.001),
  tube: dial("Upright radius (m)", 0.016, 0.01, 0.024, 0.001),
  rail: dial("Guard height / height", 0.062, 0.035, 0.09, 0.001),
  grip: dial("Handle extension / width", 0.16, 0.07, 0.28),
  plank: dial("Tray thickness / height", 0.032, 0.02, 0.056, 0.002),
};
/** Corner casters, guard rails and a raised push handle support a stack of individually edged service trays. */
export class ServingTrolleyBuilder extends FurnitureBuilder<typeof controls> {
  /** @param b - Material-blind workshop in right-handed metres. @param p - Checked physical controls. */
  override compose(b: Workshop, p: Inputs<typeof controls>) {
    const { width: w, height: h, depth: d } = p;
    const x = w * 0.45,
      z = d * 0.42,
      r = p.wheel,
      R = p.tube,
      t = h * p.plank,
      g = h * p.rail,
      lo = 2.6 * r + t,
      hi = h - g - t;
    for (const s of sides)
      for (const q of sides) {
        const id = side(s) + "." + side(q),
          X = s * x,
          Z = q * z;
        // Axles parallel to Z: every wheel is cut to a full radius at Y=0.
        b.rod(
          "wheel." + id,
          "wood",
          [X, r, Z - r * 0.27],
          [X, r, Z + r * 0.27],
          r,
          1,
          0,
          2,
          false,
          r,
          true,
        );
        b.rod("hub." + id, "metal", [X, r, Z - r * 0.34], [X, r, Z + r * 0.34], r * 0.37, 1, 0, 1);
        b.rod("post." + id, "metal", [X, r, Z], [X, h, Z], R);
        b.foot(id, [X, 0, Z]);
      }
    row(p.tiers, (hi - lo) / 2, (a, i) => {
      const y = (lo + hi) / 2 + a;
      b.board("tray." + String(i), "inset", [0, y, 0], [w, t, d]);
      for (const s of sides) {
        b.rod(
          "guard." + String(i) + "." + side(s),
          "metal",
          [-x, y + g, s * z],
          [x, y + g, s * z],
          R * 0.61,
        );
        b.rod(
          "guard.end." + String(i) + "." + side(s),
          "metal",
          [s * x, y + g, -z],
          [s * x, y + g, z],
          R * 0.61,
        );
      }
      b.mount("tray." + String(i), [0, y + t / 2, 0]);
    });
    for (const s of sides)
      b.rod("handle." + side(s), "metal", [-x, h, s * z], [-x - w * p.grip, h + g, s * z], R);
    b.rod("grip.bar", "wood", [-x - w * p.grip, h + g, -z], [-x - w * p.grip, h + g, z], R * 1.33);
  }
}
/** Demonstrations are ordinary editable controls. No recipe reads a title. */
export default register(new ServingTrolleyBuilder(controls), {
  id: "serving-trolley",
  name: "Serving trolley",
  category: "Fittings",
  description:
    "Corner casters, guard rails and a raised push handle support a stack of individually edged service trays.",
  mass: 15,
  examples: [
    ["Tea", "Two wood trays with brass rails.", { ...walnut }],
    [
      "Hotel",
      "Silver rack and three dark shelves.",
      { ...ebony, tiers: 3, metal: 0xc5c6c5, wheel: 0.059, height: 1.02 },
    ],
    [
      "Workshop",
      "Plain wood trays on extra-wide dark casters.",
      { ...ash, tiers: 4, wheel: 0.065, rail: 0.04, metal: 0x303437 },
    ],
  ],
});
