import { FurnitureBuilder, register } from "../../catalog/provider";
import {
  studio,
  dial,
  count,
  textile,
  turning,
  ash,
  walnut,
  type Inputs,
} from "../../catalog/stock";
import { type Workshop, row, side, sides } from "../../catalog/workshop";
import { legs, bedFrame, bedding } from "../../catalog/joints";

/** Centimetre-stepped body envelope, independent finish channels and joinery ratios. */
const controls = {
  ...studio([0.79, 1.02, 1.39]),
  ...turning,
  ...textile,
  bars: count("Side spindles", 12, 6, 22),
  cross: count("End openings", 3, 1, 7),
  heightDeck: dial("Mattress base / height", 0.31, 0.19, 0.45),
  lowering: dial("Front rail drop / height", 0.11, 0, 0.23),
  thickness: dial("Mattress depth / height", 0.09, 0.055, 0.15, 0.005),
  fold: dial("Cover length / depth", 0.4, 0, 0.6),
};
/** Two dense ranks of individual spindles surround a lowered mattress between broad panel ends. */
export class CribBuilder extends FurnitureBuilder<typeof controls> {
  /** @param b - Material-blind workshop in right-handed metres. @param p - Checked physical controls. */
  override compose(b: Workshop, p: Inputs<typeof controls>) {
    const { width: w, height: h, depth: d } = p;
    const t = Math.min(w, h) * 0.061,
      x = (w - t) / 2,
      z = (d - t) / 2,
      y = h * p.heightDeck;
    legs(b, p, [2 * x, h, 2 * z], t * 0.58);
    bedFrame(b, { id: "cot", w, d, y, t, slats: 7 });
    bedding(b, {
      id: "cot",
      w: w - 2 * t,
      d: d - 2 * t,
      y,
      t: h * p.thickness,
      pillows: 0,
      blanket: p.fold,
      loft: 0.12,
    });
    for (const s of sides) {
      const top = h * (1 - (s > 0 ? p.lowering : 0)) - t / 2;
      b.board("rail.side." + side(s), "inset", [s * x, top, 0], [t * 1.31, t, d]);
      row(p.bars, z - d / (p.bars + 1), (a, i) => {
        b.rod(
          "spindle." + side(s) + "." + String(i),
          "wood",
          [s * x, y - t * 0.2, a],
          [s * x, top, a],
          t * 0.27,
          1,
          p.turn,
        );
      });
      // A solid lower end prevents exposed longitudinal slat ends.
      const e = y + (h - y) * 0.67;
      b.board("panel." + side(s), "inset", [0, (e + y) / 2, s * z], [2 * x, e - y, t]);
      b.board("crest." + side(s), "wood", [0, h - t / 2, s * z], [w, t, t * 1.15]);
      row(p.cross, x - w / (p.cross + 1), (a, i) => {
        b.rod(
          "stile." + side(s) + "." + String(i),
          "wood",
          [a, e, s * z],
          [a, h - t / 2, s * z],
          t * 0.32,
          1,
          p.turn,
        );
      });
    }
  }
}
/** Demonstrations are ordinary editable controls. No recipe reads a title. */
export default register(new CribBuilder(controls), {
  id: "crib",
  name: "Crib",
  category: "Lounge",
  description:
    "Two dense ranks of individual spindles surround a lowered mattress between broad panel ends.",
  mass: 21,
  examples: [
    [
      "Nursery",
      "Raised panel ends and dropped side.",
      { ...ash, trim: 0xc8997d, fabric: 0xd7d8c9 },
    ],
    [
      "Victorian",
      "Tightly spaced turned walnut spindles.",
      { ...walnut, turn: 1, bars: 19, lowering: 0, trim: 0x8c4053, cross: 5 },
    ],
    [
      "Painted",
      "Simple painted rails and exposed mattress.",
      {
        wood: 0x51706d,
        inset: 0xe8e3cb,
        fabric: 0xe8d7b2,
        bars: 9,
        turn: 0,
        fold: 0,
        lowering: 0.2,
      },
    ],
  ],
});
