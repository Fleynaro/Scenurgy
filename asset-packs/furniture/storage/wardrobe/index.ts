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
import { type Workshop, side, sides } from "../../catalog/workshop";
import { cabinet, front } from "../../catalog/joints";

/** Centimetre-stepped body envelope, independent finish channels and joinery ratios. */
const controls = {
  ...studio([1.48, 2.17, 0.64]),
  ...hardware,
  leaves: count("Door leaves", 2, 1, 4),
  opening: dial("Left leaf angle (degrees)", 31, 0, 110, 1),
  hat: dial("Hat shelf / height", 0.79, 0.68, 0.9),
  rails: count("Door cross-rails", 1, 0, 4),
  foot: dial("Plinth / height", 0.065, 0.04, 0.115, 0.005),
  cornice: dial("Cornice depth / height", 0.046, 0.02, 0.085, 0.001),
  thickness: dial("Stock thickness (m)", 0.034, 0.022, 0.05, 0.002),
};
/** A hanging rail, deep hat shelf, framed hinged doors and turned crest form a free-standing wardrobe. */
export class WardrobeBuilder extends FurnitureBuilder<typeof controls> {
  /** @param b - Material-blind workshop in right-handed metres. @param p - Checked physical controls. */
  override compose(b: Workshop, p: Inputs<typeof controls>) {
    const { width: w, height: h, depth: d } = p;
    const t = p.thickness,
      y = Math.max(t * 1.3, h * p.foot),
      k = h * (1 - p.cornice),
      a = h * p.hat;
    cabinet(b, { w, d, h, y, t });
    b.board("cornice.cap", "inset", [0, (h + k) / 2, 0], [w + 3 * t, h - k, d + 2 * t]);
    b.board("shelf.hat", "inset", [0, a, 0], [w - 2 * t, t, d * 0.92]);
    b.rod(
      "rail.clothes",
      "metal",
      [-w / 2 + t * 0.5, a - h * 0.063, 0],
      [w / 2 - t * 0.5, a - h * 0.063, 0],
      t * 0.41,
    );
    front(b, {
      id: "hanging",
      w: w - 2 * t,
      h: k - y - t * 0.34,
      y: (k + y) / 2,
      z: d / 2,
      t,
      n: p.leaves,
      angle: p.opening,
      bars: p.rails,
    });
    for (const s of sides)
      b.rod(
        "finial." + side(s),
        "wood",
        [s * w * 0.45, h, -d * 0.32],
        [s * w * 0.45, h + t * 2, -d * 0.32],
        t * 0.83,
        0.52,
        0.68,
        1,
      );
    b.mount("rail", [0, a - h * 0.063, 0]);
  }
}
/** Demonstrations are ordinary editable controls. No recipe reads a title. */
export default register(new WardrobeBuilder(controls), {
  id: "wardrobe",
  name: "Wardrobe",
  category: "Storage",
  description:
    "A hanging rail, deep hat shelf, framed hinged doors and turned crest form a free-standing wardrobe.",
  galleryMotion: true,
  mass: 82,
  examples: [
    ["Armoire", "Raised panels, hat shelf and exposed rail.", { ...walnut }],
    [
      "Gothic",
      "Tall narrow fronts with dark stepped cornice.",
      { ...ebony, metal: 0xcca65e, rails: 3, leaves: 3, opening: 0, cornice: 0.078, height: 2.71 },
    ],
    [
      "Linen room",
      "Pale single wide door, tall shelf and simple trim.",
      { ...ash, rails: 0, leaves: 1, opening: 72, width: 1.07, cornice: 0.025 },
    ],
  ],
});
