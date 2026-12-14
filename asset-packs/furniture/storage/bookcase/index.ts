import { FurnitureBuilder, register } from "../../catalog/provider";
import { studio, dial, count, hardware, ash, oak, walnut, type Inputs } from "../../catalog/stock";
import { type Workshop } from "../../catalog/workshop";
import { cabinet, front } from "../../catalog/joints";

/** Centimetre-stepped body envelope, independent finish channels and joinery ratios. */
const controls = {
  ...studio([1.16, 2.04, 0.33]),
  ...hardware,
  rows: count("Open shelves", 5, 1, 8),
  bays: count("Vertical bays", 2, 1, 4),
  doors: count("Lower cupboard doors", 2, 0, 4),
  bank: dial("Cupboard height / height", 0.25, 0.14, 0.4),
  opening: dial("First door angle (degrees)", 0, 0, 97, 1),
  thickness: dial("Board stock (m)", 0.026, 0.016, 0.044, 0.002),
  crown: dial("Cornice drop / height", 0.041, 0.01, 0.08, 0.001),
};
/** A plinth, optional lower doors and independently divided bays support rows of open shelves. */
export class BookcaseBuilder extends FurnitureBuilder<typeof controls> {
  /** @param b - Material-blind workshop in right-handed metres. @param p - Checked physical controls. */
  override compose(b: Workshop, p: Inputs<typeof controls>) {
    const { width: w, height: h, depth: d } = p;
    const t = p.thickness,
      y = h * 0.082,
      span = w - 2 * t,
      z = d * 0.43,
      k = p.doors > 0 ? y + h * p.bank : y;
    cabinet(b, { w, d, h, y, t });
    b.board("cornice.cap", "inset", [0, h - (p.crown * h) / 2, 0], [w + 2 * t, h * p.crown, d + t]);
    if (p.doors > 0) {
      b.board("shelf.sill", "inset", [0, k, 0], [span, t, d]);
      front(b, {
        id: "cupboard",
        w: span,
        y: (k + y) / 2,
        h: k - y - t,
        z: d / 2,
        t,
        n: p.doors,
        angle: p.opening,
      });
    }
    // Individual dividers use the open height only. A closed base never
    // intersects one of the tall verticals when the cupboard fraction changes.
    for (let i = 1; i < p.bays; i++)
      b.board(
        "divider." + String(i),
        "wood",
        [span * (i / p.bays - 0.5), (h + k) / 2, 0],
        [t, h - k, d * 0.96],
      );
    for (let i = 1; i <= p.rows; i++) {
      const at = k + ((h - p.crown * h - k) * i) / (p.rows + 1);
      b.board("shelf." + String(i), "inset", [0, at, 0], [span, t, d * 0.98]);
      b.mount("shelf." + String(i), [0, at + t / 2, z * 0.4]);
    }
  }
}
/** Demonstrations are ordinary editable controls. No recipe reads a title. */
export default register(new BookcaseBuilder(controls), {
  id: "bookcase",
  name: "Bookcase",
  category: "Storage",
  description:
    "A plinth, optional lower doors and independently divided bays support rows of open shelves.",
  galleryMotion: true,
  mass: 47,
  examples: [
    ["Library", "Two columns, five shelves and a brass-fronted cupboard.", { ...walnut }],
    [
      "Archive",
      "Narrow open bays without lower doors.",
      { ...ash, doors: 0, bays: 3, rows: 7, crown: 0.01, width: 1.48 },
    ],
    [
      "Study",
      "One column over an open cabinet.",
      { ...oak, bays: 1, rows: 3, opening: 52, height: 1.66 },
    ],
  ],
});
