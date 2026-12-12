import { FurnitureBuilder, register } from "../../catalog/provider";
import {
  studio,
  dial,
  count,
  textile,
  hardware,
  ash,
  oak,
  ebony,
  type Inputs,
} from "../../catalog/stock";
import { type Workshop, row, side, sides } from "../../catalog/workshop";
import { bedFrame, bedding } from "../../catalog/joints";

/** Centimetre-stepped body envelope, independent finish channels and joinery ratios. */
const controls = {
  ...studio([1.06, 1.92, 2.08]),
  ...hardware,
  ...textile,
  steps: count("Ladder rungs", 5, 3, 9),
  rails: count("Guard rails", 2, 1, 4),
  lower: dial("Lower deck / height", 0.17, 0.12, 0.25),
  upper: dial("Upper deck / height", 0.74, 0.63, 0.8),
  widthLadder: dial("Ladder width / depth", 0.19, 0.13, 0.26),
  end: dial("Ladder side: left 0, right 1", 1, 0, 1, 1),
  blanket: dial("Bed cover length / depth", 0.51, 0, 0.68),
  gauge: dial("Post width / bed width", 0.067, 0.05, 0.084, 0.001),
};
/** Two separately supported sleeping decks share a ladder with asymmetric safety rails and an open climbing bay. */
export class BunkBedBuilder extends FurnitureBuilder<typeof controls> {
  /** @param b - Material-blind workshop in right-handed metres. @param p - Checked physical controls. */
  override compose(b: Workshop, p: Inputs<typeof controls>) {
    const { width: w, height: h, depth: d } = p;
    const t = Math.min(h * 0.046, w * p.gauge),
      x = w / 2 - t / 2,
      z = d / 2 - t / 2,
      up = h * p.upper,
      s = p.end === 1 ? 1 : -1;
    for (const a of sides)
      for (const q of sides) {
        const id = side(a) + "." + side(q);
        b.board("post." + id, "wood", [a * x, h / 2, q * z], [t, h, t]);
        b.foot(id, [a * x, 0, q * z]);
      }
    for (const id of ["lower", "upper"]) {
      const y = id === "upper" ? up : p.lower * h;
      bedFrame(b, { id, w, d, y, t, slats: 9 });
      bedding(b, {
        id,
        w: w - 2 * t,
        d: d - 2 * t,
        y,
        t: h * 0.075,
        pillows: 1,
        blanket: p.blanket,
        loft: 0.41,
      });
    }
    const pitch = d * p.widthLadder,
      X = s * (w / 2 + t * 0.29);
    for (const a of [0, 1]) {
      b.board(
        "ladder.stile." + String(a),
        "wood",
        [X, h * 0.49, z - a * pitch],
        [t * 0.74, h * 0.98, t * 0.87],
      );
      b.foot("ladder." + String(a), [X, 0, z - a * pitch]);
    }
    row(p.steps, (up - h * 0.15) / 2, (a, i) => {
      const y = (up + h * 0.15) / 2 + a;
      b.rod("rung." + String(i), "metal", [X, y, z - pitch], [X, y, z], t * 0.28);
    });
    // Stop the near rail at the first ladder stile. The far rail spans both ends.
    row(p.rails, (h - up - h * 0.12) / 2, (a, i) => {
      const y = up + h * 0.08 + (h - up - h * 0.12) / 2 + a;
      for (const q of sides) {
        const gap = q === s ? pitch : 0;
        b.board(
          "guard." + side(q) + "." + String(i),
          "inset",
          [q * x, y, -gap / 2],
          [t * 0.72, t * 0.86, 2 * z - gap],
        );
      }
    });
  }
}
/** Demonstrations are ordinary editable controls. No recipe reads a title. */
export default register(new BunkBedBuilder(controls), {
  id: "bunk-bed",
  name: "Bunk bed",
  category: "Lounge",
  description:
    "Two separately supported sleeping decks share a ladder with asymmetric safety rails and an open climbing bay.",
  mass: 88,
  examples: [
    [
      "Cabin",
      "Twin timber bunks with removable-look rails.",
      { ...ash, trim: 0x425b76, fabric: 0xe4e1d5 },
    ],
    [
      "Dormitory",
      "Metal rungs and tall dark safety rails.",
      { ...ebony, rails: 4, steps: 7, end: 0, height: 2.25, metal: 0xd1cfcc, trim: 0x954940 },
    ],
    [
      "Hostel",
      "Low overhang with a broad climbing bay.",
      { ...oak, steps: 4, widthLadder: 0.24, height: 1.71, upper: 0.68, blanket: 0.34 },
    ],
  ],
});
