import { FurnitureBuilder, register } from "../../catalog/provider";
import {
  studio,
  dial,
  count,
  turning,
  hardware,
  ash,
  oak,
  walnut,
  type Inputs,
  type V,
} from "../../catalog/stock";
import { type Workshop } from "../../catalog/workshop";
import { add } from "../../catalog/mesh";

/** Centimetre-stepped body envelope, independent finish channels and joinery ratios. */
const controls = {
  ...studio([0.63, 1.83, 0.62]),
  ...turning,
  ...hardware,
  feet: count("Feet", 4, 3, 6),
  hooks: count("Upper hooks", 6, 3, 10),
  lower: count("Lower hooks", 3, 0, 7),
  lift: dial("Hook lift / height", 0.106, 0.045, 0.16, 0.001),
  reach: dial("Upper hook extension / width", 0.44, 0.25, 0.54),
  hoop: dial("Umbrella hoop diameter / width", 0.72, 0, 0.96),
};
/** A standing hall tree carries staggered radial hooks, turned knobs and splayed feet with an optional umbrella hoop. */
export class CoatTreeBuilder extends FurnitureBuilder<typeof controls> {
  /** @param b - Material-blind workshop in right-handed metres. @param p - Checked physical controls. */
  override compose(b: Workshop, p: Inputs<typeof controls>) {
    const { width: w, height: h, depth: d } = p;
    const r = Math.min(w, d) * 0.061 * p.gauge;
    const radial = (t: number, y: number, q: number): V => [
      w * q * Math.sin(2 * Math.PI * t),
      y,
      d * q * Math.cos(2 * Math.PI * t),
    ];
    b.rod("column.core", "wood", [0, h * 0.05, 0], [0, h, 0], r, 1 - p.taper * 0.45, p.turn);
    b.disc("base.hub", "inset", [0, h * 0.09, 0], [r * 3, h * 0.057, r * 3]);
    for (let i = 0; i < p.feet; i++) {
      const at = radial(i / p.feet, h * 0.035, 0.43);
      b.rod("leg." + String(i), "wood", [0, h * 0.11, 0], at, r * 0.68, 0.71, p.turn);
      b.rod("foot." + String(i), "inset", [at[0], 0, at[2]], at, r * 0.6, 0.89, 0, 2, true);
      b.foot("foot." + String(i), [at[0], 0, at[2]]);
    }
    const tier = (n: number, Y: number, q: number, id: string) => {
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n,
          tip = radial(t, Y + p.lift * h, q),
          a = id + "." + String(i);
        b.bend(
          "hook." + String(a),
          "wood",
          [[0, Y, 0], radial(t, Y + h * 0.012, q * 0.73), tip],
          r * 0.38,
        );
        // A rounded terminal broadens the hook into a collar. Keep the 54%
        // workshop spindle radius at nominal easing and vary its flare independently.
        b.rod(
          "cap." + String(a),
          "metal",
          tip,
          add(tip, [0, r * 0.74, 0]),
          r * (0.54 + 0.36 * (p.rounding - 0.48)),
          1.15,
          0,
          1,
        );
        b.mount("hook." + String(a), tip);
      }
    };
    tier(p.hooks, h * 0.83, p.reach, "upper");
    tier(p.lower, h * 0.56, p.reach * 0.73, "lower");
    if (p.hoop > 0) {
      const y = h * 0.29,
        q = p.hoop * 0.5;
      b.bend(
        "hoop.ring",
        "metal",
        Array.from({ length: 17 }, (_, i) => radial(i / 16, y, q)),
        Math.min(r * 0.26, w * q * 0.18),
      );
      for (let i = 0; i < 3; i++)
        b.rod(
          "spoke." + String(i),
          "metal",
          [0, y, 0],
          radial(i / 3, y, q),
          Math.min(r * 0.2, w * q * 0.15),
        );
    }
  }
}
/** Demonstrations are ordinary editable controls. No recipe reads a title. */
export default register(new CoatTreeBuilder(controls), {
  id: "coat-tree",
  name: "Coat tree",
  category: "Fittings",
  description:
    "A standing hall tree carries staggered radial hooks, turned knobs and splayed feet with an optional umbrella hoop.",
  mass: 9,
  examples: [
    ["Vestibule", "Dark turned stock with metal umbrella ring.", { ...walnut }],
    [
      "Bistro",
      "Eight high hooks, bent legs and no hoop.",
      { ...oak, feet: 3, hooks: 8, lower: 0, hoop: 0, turn: 0.91 },
    ],
    [
      "Studio",
      "Low light stand and a compact hook crown.",
      { ...ash, turn: 0.08, lower: 5, hooks: 4, height: 1.47, reach: 0.31 },
    ],
  ],
});
