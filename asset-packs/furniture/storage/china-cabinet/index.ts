import { FurnitureBuilder, register } from "../../catalog/provider";
import { ash, ebony, walnut, type Inputs } from "../../catalog/stock";
import { controls } from "./controls";
import { type Workshop, side, sides } from "../../catalog/workshop";
import { cabinet, front } from "../../catalog/joints";

/** A shallow glazed vitrine with translucent shelves rises above a deeper two-door serving cupboard. */
export class ChinaCabinetBuilder extends FurnitureBuilder<typeof controls> {
  /** @param b - Material-blind workshop in right-handed metres. @param p - Checked physical controls. */
  override compose(b: Workshop, p: Inputs<typeof controls>) {
    const { width: w, height: h, depth: d } = p;
    const t = p.stock,
      y = h * p.base,
      z = d * p.setback - d / 2,
      span = w - 2 * t,
      lift = h * 0.06;
    cabinet(b, { w, d, h: y, y: lift, t });
    front(b, {
      id: "buffet",
      w: span,
      h: y - t - lift,
      y: (y - t + lift) / 2,
      z: d / 2,
      t,
      n: 2,
      angle: 0,
    });
    const depth = d * p.setback,
      Z = (depth - d) / 2,
      inner = h - y - t;
    b.board("cornice.display", "inset", [0, h - t / 2, Z], [w + t, t, depth + t]);
    b.board("back.display", "wood", [0, y + inner / 2, -d / 2 + t / 2], [w, inner, t]);
    for (const s of sides)
      b.board("post." + side(s), "wood", [(s * (w - t)) / 2, y + inner / 2, Z], [t, inner, depth]);
    // Shelves and doors retain different slots even in the same glass batch.
    for (let i = 1; i <= p.shelves; i++) {
      const at = y + (inner * i) / (p.shelves + 1);
      b.board(
        "shelf." + String(i),
        "glass",
        [0, at, Z],
        [span, t * 0.37, depth - t * 1.8],
        [0, 0, 0],
        2,
        0,
      );
      b.mount("shelf." + String(i), [0, at + t * 0.185, Z]);
    }
    front(b, {
      id: "vitrine",
      w: span,
      h: inner - t * 0.25,
      y: y + inner / 2,
      z,
      t,
      n: p.doors,
      angle: p.angle,
      glazed: true,
      bars: p.bars,
    });
    b.mount("sill", [0, y, (z + d / 2) / 2]);
  }
}
/** Demonstrations are ordinary editable controls. No recipe reads a title. */
export default register(new ChinaCabinetBuilder(controls), {
  id: "china-cabinet",
  name: "China cabinet",
  category: "Storage",
  description:
    "A shallow glazed vitrine with translucent shelves rises above a deeper two-door serving cupboard.",
  galleryMotion: true,
  mass: 74,
  examples: [
    ["Display", "Brass pulls and a partly opened vitrine.", { ...walnut }],
    [
      "Porcelain",
      "Pale tall case, three doors and narrow glass shelves.",
      { ...ash, doors: 3, shelves: 5, angle: 0, bars: 3, base: 0.35, height: 2.48 },
    ],
    [
      "Smoked",
      "Dark panel base, plain warm glass and single open door.",
      { ...ebony, width: 0.92, glass: 0xbd9674, angle: 62, doors: 1, bars: 0, shelves: 2 },
    ],
  ],
});
