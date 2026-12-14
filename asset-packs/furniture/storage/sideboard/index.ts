import { FurnitureBuilder, register } from "../../catalog/provider";
import { studio, dial, count, hardware, ash, oak, walnut, type Inputs } from "../../catalog/stock";
import { type Workshop, row } from "../../catalog/workshop";
import { drawer, cabinet, front } from "../../catalog/joints";

/** Centimetre-stepped body envelope, independent finish channels and joinery ratios. */
const controls = {
  ...studio([1.94, 0.96, 0.57]),
  ...hardware,
  bays: count("Cupboard leaves", 4, 2, 6),
  drawers: count("Top drawers", 3, 1, 5),
  angle: dial("First door angle (degrees)", 0, 0, 102, 1),
  travel: dial("Left drawer travel", 0.22, 0, 0.68),
  top: dial("Drawer bank / height", 0.21, 0.14, 0.32),
  plinth: dial("Plinth height / height", 0.14, 0.08, 0.2),
  stock: dial("Stile stock (m)", 0.029, 0.02, 0.041, 0.001),
};
/** A continuous buffet top spans an independently divided drawer strip and a bank of framed cupboards. */
export class SideboardBuilder extends FurnitureBuilder<typeof controls> {
  /** @param b - Material-blind workshop in right-handed metres. @param p - Checked physical controls. */
  override compose(b: Workshop, p: Inputs<typeof controls>) {
    const { width: w, height: h, depth: d } = p;
    const t = p.stock,
      y = h * p.plinth,
      k = h - h * p.top,
      span = w - 2 * t;
    cabinet(b, { w, d, h, y, t });
    b.board("shelf.divider", "wood", [0, k, 0], [span, t, d]);
    b.board("shelf.inner", "inset", [0, (k + y) / 2, -t / 2], [span, t, d - t * 2]);
    front(b, {
      id: "cupboard",
      w: span,
      h: k - y - t,
      y: (k + y) / 2,
      z: d / 2,
      t,
      n: p.bays,
      angle: p.angle,
    });
    const pitch = span / p.drawers;
    row(p.drawers, ((p.drawers - 1) * pitch) / 2, (x, i) => {
      drawer(
        b,
        "top." + String(i),
        [x, (k + h - t / 2) / 2, d / 2],
        [pitch * 0.965, h - k - 2 * t, d * 0.86],
        i === 0 ? p.travel : 0,
        0.32,
      );
    });
    b.mount("buffet", [0, h, 0]);
  }
}
/** Demonstrations are ordinary editable controls. No recipe reads a title. */
export default register(new SideboardBuilder(controls), {
  id: "sideboard",
  name: "Sideboard",
  category: "Storage",
  description:
    "A continuous buffet top spans an independently divided drawer strip and a bank of framed cupboards.",
  galleryMotion: true,
  mass: 69,
  examples: [
    ["Buffet", "Raised doors and a three-drawer strip.", { ...walnut }],
    [
      "Dining hall",
      "Six doors and an open cupboard.",
      { ...oak, bays: 6, drawers: 4, width: 2.43, angle: 47, travel: 0 },
    ],
    [
      "Minimal",
      "Pale twin doors and unsplit upper drawer.",
      { ...ash, bays: 2, drawers: 1, width: 1.47, travel: 0.44, plinth: 0.09 },
    ],
  ],
});
