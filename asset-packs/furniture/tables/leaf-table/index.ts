import { FurnitureBuilder, register } from "../../catalog/provider";
import { ash, oak, walnut, type Inputs } from "../../catalog/stock";
import { type Workshop, row, side, sides } from "../../catalog/workshop";
import { legs, apron } from "../../catalog/joints";

import { controls } from "./controls";
import { telescopingTable } from "./extension";

/** Two sliding end leaves bracket a removable centre section over a paired set of extension rails. */
export class LeafTableBuilder extends FurnitureBuilder<typeof controls> {
  /** @param b - Material-blind workshop in right-handed metres. @param p - Checked physical controls. */
  override compose(b: Workshop, p: Inputs<typeof controls>) {
    if (b.interactive) {
      telescopingTable(b, p);
      return;
    }
    // Signed v1 assets retain their original fixed split top.
    const { width: w, height: h, depth: d } = p;
    const extra = w * p.extension,
      span = w + extra,
      t = h * p.slab,
      y = h - t,
      g = Math.min(w, d) * 0.049;
    const a = span - 2 * w * p.overhang;
    legs(b, p, [a, y, d * 0.77], g);
    apron(b, a, y, d * 0.77, p.rail * h, g);
    // Move only the long outer halves; the end setback follows the frame.
    for (const s of sides) {
      b.board(
        "leaf." + side(s),
        "inset",
        [s * (w / 4 + extra / 2), h - t / 2, 0],
        [w * 0.499, t, d],
      );
      b.board(
        "slide." + side(s),
        "metal",
        [0, y - g / 2, s * d * 0.2],
        [span - w * p.overhang, g, d * 0.04],
      );
      if (p.lip > 0)
        b.board(
          "moulding." + side(s),
          "wood",
          [0, y - (t * p.lip) / 2, s * d * 0.46],
          [span * 0.99, t * p.lip, d * 0.051],
          [0, 0, 0],
          1,
        );
    }
    if (extra > 0)
      row(p.leaves, (extra * (1 - 1 / p.leaves)) / 2, (x, i) => {
        b.board(
          "insert." + String(i),
          "inset",
          [x, h - t / 2, 0],
          [(extra / p.leaves) * 0.995, t, d],
        );
      });
    b.mount("table", [0, h, 0]);
  }
}
/** Demonstrations are ordinary editable controls. No recipe reads a title. */
export default register(new LeafTableBuilder(controls), {
  id: "leaf-table",
  name: "Extension dining table",
  category: "Tables",
  description:
    "Two sliding end leaves bracket a removable centre section over a paired set of extension rails.",
  galleryMotion: true,
  mass: 46,
  examples: [
    ["Banquet", "Two centre leaves on sculpted mahogany feet.", { ...walnut, turn: 0.86 }],
    [
      "Compact",
      "Square apron and plain legs with both halves closed.",
      { ...ash, turn: 0, extension: 0, width: 1.29, lip: 0 },
    ],
    [
      "Great hall",
      "Long oak board with three added leaves.",
      { ...oak, width: 2.09, extension: 0.55, leaves: 3, gauge: 1.3, rail: 0.21, metal: 0x624735 },
    ],
  ],
});
