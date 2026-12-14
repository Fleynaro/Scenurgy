import { FurnitureBuilder, register } from "../../catalog/provider";
import {
  studio,
  dial,
  count,
  hardware,
  oak,
  ebony,
  type Inputs,
  type V,
} from "../../catalog/stock";
import { type Workshop, side, sides } from "../../catalog/workshop";
import { planks } from "../../catalog/joints";

/** Centimetre-stepped body envelope, independent finish channels and joinery ratios. */
const controls = {
  ...studio([1.46, 0.46, 0.43]),
  ...hardware,
  slats: count("Seat boards", 5, 2, 10),
  shelf: count("Lower shelf slats", 4, 0, 7),
  lift: dial("Shelf lift / height", 0.27, 0.17, 0.48),
  splay: dial("Trestle spread / height", 0.1, 0, 0.19),
  insetLeg: dial("End overhang / width", 0.13, 0.08, 0.28),
  thickness: dial("Board stock / height", 0.078, 0.044, 0.12, 0.002),
};
/** Long slatted seat on two braced trestles with an adjustable lower shoe shelf. */
export class HallBenchBuilder extends FurnitureBuilder<typeof controls> {
  /** @param b - Material-blind workshop in right-handed metres. @param p - Checked physical controls. */
  override compose(b: Workshop, p: Inputs<typeof controls>) {
    const { width: w, height: h, depth: d } = p;
    const x = w * (0.5 - p.insetLeg),
      t = h * p.thickness,
      y = h - t,
      lift = h * p.lift;
    planks(b, { prefix: "seat", w, d, y: h - t / 2, t, n: p.slats, gap: 0.07 });
    for (const s of sides) {
      b.board("rail.top." + side(s), "wood", [s * x, y - t, 0], [t * 1.9, t * 2, d * 0.95]);
      for (const z of sides) {
        const id = side(s) + "." + side(z),
          foot: V = [s * x, 0, z * (d * 0.32 + h * p.splay)];
        b.rod("leg." + id, "wood", foot, [s * x, y - t, d * z * 0.32], t * 0.8, 1, 0, 2, true);
        b.foot(id, foot);
        b.rod(
          "bolt." + id,
          "metal",
          [s * x, y - t, z * d * 0.44],
          [s * x, y - t, z * d * 0.49],
          t * 0.28,
          1,
          0,
          0,
        );
      }
      b.board(
        "rail.shelf." + side(s),
        "wood",
        [s * x, lift, 0],
        [t * 1.6, t, d * 0.72 + 2 * h * p.splay],
      );
      b.rail("brace." + side(s), "wood", [s * x, lift, 0], [s * x * 0.61, y, 0], t, t * 1.1);
    }
    // The lower rack can be removed without removing the bracing that carries it.
    if (p.shelf > 0)
      planks(b, {
        prefix: "rack",
        w: 2 * x + t * 1.5,
        d: d * 0.59,
        y: lift + t * 0.84,
        t: t * 0.74,
        n: p.shelf,
        gap: 0.16,
      });
    b.mount("seat", [0, h, 0]);
  }
}
/** Demonstrations are ordinary editable controls. No recipe reads a title. */
export default register(new HallBenchBuilder(controls), {
  id: "hall-bench",
  name: "Hall bench",
  category: "Seating",
  description: "Long slatted seat on two braced trestles with an adjustable lower shoe shelf.",
  mass: 16,
  examples: [
    ["Hall", "Five planks above open shoe storage.", {}],
    [
      "Farm",
      "Wide weathered planks on a deep splayed frame.",
      { ...oak, slats: 3, shelf: 0, splay: 0.18, width: 1.85 },
    ],
    [
      "Changing room",
      "Narrow slats on dark square trestles.",
      { ...ebony, inset: 0xca9565, splay: 0, slats: 9, shelf: 6, lift: 0.39, width: 1.25 },
    ],
  ],
});
