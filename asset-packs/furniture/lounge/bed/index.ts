import { FurnitureBuilder, register } from "../../catalog/provider";
import {
  studio,
  dial,
  count,
  textile,
  turning,
  ash,
  oak,
  walnut,
  type Inputs,
} from "../../catalog/stock";
import { type Workshop, row } from "../../catalog/workshop";
import { legs, bedFrame, bedding } from "../../catalog/joints";

/** Centimetre-stepped body envelope, independent finish channels and joinery ratios. */
const controls = {
  ...studio([1.55, 1.09, 2.12]),
  ...turning,
  ...textile,
  panels: count("Headboard panels", 3, 1, 8),
  deck: dial("Deck elevation / height", 0.32, 0.23, 0.46),
  mattress: dial("Mattress depth / height", 0.19, 0.11, 0.26),
  pillows: count("Pillows", 2, 0, 4),
  blanket: dial("Cover length / depth", 0.54, 0, 0.7),
  footboard: dial("Footboard rise / height", 0.17, 0, 0.39),
  loft: dial("Pillow edge roll-off", 0.44, 0.19, 0.68),
  slats: count("Foundation slats", 11, 6, 18),
};
/** Recessed headboard panels, a visible rail frame and rolled bedding scale from a narrow cot to a king bed. */
export class BedBuilder extends FurnitureBuilder<typeof controls> {
  /** @param b - Material-blind workshop in right-handed metres. @param p - Checked physical controls. */
  override compose(b: Workshop, p: Inputs<typeof controls>) {
    const { width: w, height: h, depth: d } = p;
    const t = Math.min(h * 0.067, w * 0.06),
      deck = h * p.deck,
      span = w - t * 2;
    legs(b, p, [w - t, deck - t, d - t], t * 0.48);
    bedFrame(b, { id: "main", w, d, y: deck, t, slats: p.slats });
    b.board("headboard.base", "wood", [0, (h + deck) / 2, -(d - t) / 2], [w, h - deck, t]);
    const pitch = span / p.panels;
    row(p.panels, (span - pitch) / 2, (x, i) => {
      b.board(
        "panel." + String(i),
        "inset",
        [x, (h + deck) / 2, -d / 2 + t],
        [pitch * 0.91, (h - deck) * 0.74, t * 0.25],
        [0, 0, 0],
        1,
      );
    });
    b.board("crest.cap", "inset", [0, h - t / 4, -(d - t) / 2], [w + t, t / 2, t * 1.4]);
    if (p.footboard > 0)
      b.board(
        "footboard.panel",
        "wood",
        [0, deck + (h * p.footboard) / 2, (d - t) / 2],
        [w, h * p.footboard, t],
      );
    // Keep the pillows clear of the carved inner faces and of one another.
    bedding(b, {
      id: "main",
      w: span,
      d: d - t * 2.4,
      y: deck,
      t: p.mattress * h,
      pillows: p.pillows,
      blanket: p.blanket,
      loft: p.loft,
    });
  }
}
/** Demonstrations are ordinary editable controls. No recipe reads a title. */
export default register(new BedBuilder(controls), {
  id: "bed",
  name: "Panel bed",
  category: "Lounge",
  description:
    "Recessed headboard panels, a visible rail frame and rolled bedding scale from a narrow cot to a king bed.",
  mass: 50,
  examples: [
    [
      "Oak double",
      "Raised panels, two pillows and a linen turnback.",
      { ...oak, fabric: 0xe4ded2, trim: 0x4c6b78 },
    ],
    [
      "Monastic",
      "Single mattress and plain head rail.",
      {
        ...ash,
        width: 1.12,
        panels: 1,
        pillows: 1,
        blanket: 0.31,
        turn: 0,
        footboard: 0,
        fabric: 0xbbb1a4,
        trim: 0x928071,
      },
    ],
    [
      "Estate",
      "Wide bed with tall sculpted head and foot.",
      {
        ...walnut,
        width: 2.08,
        panels: 6,
        turn: 0.87,
        height: 1.24,
        footboard: 0.33,
        pillows: 3,
        trim: 0x772e32,
        fabric: 0xebd7b1,
      },
    ],
  ],
});
