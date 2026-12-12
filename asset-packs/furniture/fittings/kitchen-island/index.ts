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
import { type Workshop } from "../../catalog/workshop";
import { drawer, front } from "../../catalog/joints";

/** Centimetre-stepped body envelope, independent finish channels and joinery ratios. */
const controls = {
  ...studio([1.88, 0.95, 0.96]),
  ...hardware,
  extension: dial("Breakfast overhang / depth", 0.22, 0.08, 0.35),
  rack: dial("Open rack / width", 0.23, 0.16, 0.38),
  tiers: count("Open side shelves", 2, 1, 4),
  doors: count("Cupboard leaves", 2, 1, 4),
  drawers: count("Side drawers", 3, 2, 5),
  left: dial("First drawer travel", 0.18, 0, 0.7),
  opening: dial("First door angle (degrees)", 0, 0, 94, 1),
  thickness: dial("Worktop depth / height", 0.065, 0.035, 0.11, 0.005),
};
/** A breakfast overhang sits above a working cupboard, independent drawers and an exposed end rack. */
export class KitchenIslandBuilder extends FurnitureBuilder<typeof controls> {
  /** @param b - Material-blind workshop in right-handed metres. @param p - Checked physical controls. */
  override compose(b: Workshop, p: Inputs<typeof controls>) {
    const { width: w, height: h, depth: d } = p;
    const t = h * 0.033,
      k = h * (1 - p.thickness),
      foot = 0.11 * h,
      Z = (d * p.extension) / 2,
      D = d * (0.93 - p.extension),
      rack = w * p.rack;
    const span = w * 0.91 - rack,
      A = span * 0.63,
      X = -w * 0.455;
    b.board("top.block", "inset", [0, (h + k) / 2, 0], [w, h - k, d]);
    b.board("base.kick", "wood", [0, foot / 2, Z], [w * 0.87, foot, D * 0.91]);
    b.foot("kick", [0, 0, Z]);
    b.board("shelf.base", "wood", [0, foot, Z], [w * 0.91, t, D]);
    b.board("back.panel", "wood", [0, (foot + k) / 2, Z - D / 2], [w * 0.91, k - foot, t]);
    for (const [j, x] of [X, X + A, X + span, -X].entries())
      b.board("divider." + String(j), "wood", [x, (foot + k) / 2, Z], [t, k - foot, D]);
    front(b, {
      id: "store",
      offset: X + A / 2,
      w: A - t,
      y: (foot + k) / 2,
      h: k - foot - t,
      z: Z + D / 2,
      t,
      n: p.doors,
      angle: p.opening,
    });
    // The door bank starts at the left edge, leaving the opposite return open.
    const step = (k - foot) / p.drawers;
    for (let i = 0; i < p.drawers; i++)
      drawer(
        b,
        "bank." + String(i),
        [X + (A + span) / 2, k - step * (i + 0.5), Z + D / 2],
        [span - A - 1.2 * t, step * 0.94, D * 0.87],
        i === 0 ? p.left : 0,
        0.42,
      );
    for (let i = 1; i <= p.tiers; i++)
      b.board(
        "shelf." + String(i),
        "inset",
        [-X - rack / 2, foot + ((k - foot) * i) / (p.tiers + 1), Z],
        [rack, t, D],
      );
    b.mount("counter", [0, h, 0]);
  }
}
/** Demonstrations are ordinary editable controls. No recipe reads a title. */
export default register(new KitchenIslandBuilder(controls), {
  id: "kitchen-island",
  name: "Kitchen island",
  category: "Fittings",
  description:
    "A breakfast overhang sits above a working cupboard, independent drawers and an exposed end rack.",
  mass: 92,
  examples: [
    ["Prep", "Deep rear overhang and two exposed shelves.", { ...ash, wood: 0x475a57 }],
    [
      "Manor",
      "Large dark-stained island with a projecting slab.",
      { ...walnut, rack: 0.3, tiers: 3, doors: 3, opening: 53, width: 2.32 },
    ],
    [
      "Galley",
      "Shallow return and bank of five drawers.",
      { ...ebony, inset: 0xc7c4b6, drawers: 5, extension: 0.1, doors: 1, width: 1.41 },
    ],
  ],
});
