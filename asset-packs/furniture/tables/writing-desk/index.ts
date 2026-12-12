import { FurnitureBuilder, register } from "../../catalog/provider";
import {
  studio,
  dial,
  count,
  textile,
  turning,
  hardware,
  ash,
  ebony,
  walnut,
  type Inputs,
} from "../../catalog/stock";
import { type Workshop, side, sides } from "../../catalog/workshop";
import { drawer } from "../../catalog/joints";

/** Centimetre-stepped body envelope, independent finish channels and joinery ratios. */
const controls = {
  ...studio([1.43, 0.76, 0.69]),
  ...turning,
  ...textile,
  ...hardware,
  bank: dial("Drawer width / width", 0.3, 0.21, 0.4),
  sideBank: dial("Bank side: left 0, right 1", 1, 0, 1, 1),
  drawers: count("Drawers", 3, 2, 6),
  open: dial("Top drawer travel", 0.18, 0, 0.74),
  pad: dial("Blotter width / writing area", 0.8, 0.42, 0.93),
  modesty: dial("Back panel / height", 0.42, 0.15, 0.7),
};
/** A kneehole pedestal fixes an independently fitted drawer bank beneath a leather-tone writing insert. */
export class WritingDeskBuilder extends FurnitureBuilder<typeof controls> {
  /** @param b - Material-blind workshop in right-handed metres. @param p - Checked physical controls. */
  override compose(b: Workshop, p: Inputs<typeof controls>) {
    const { width: w, height: h, depth: d } = p;
    const t = h * 0.049,
      s = p.sideBank === 0 ? -1 : 1,
      a = w * p.bank,
      x = s * (w * 0.46 - a / 2),
      y = h - t;
    b.board("top.surface", "wood", [0, h - t / 2, 0], [w, t, d]);
    b.board(
      "back.modesty",
      "inset",
      [0, y - (h * p.modesty) / 2, -d * 0.4],
      [w * 0.88, h * p.modesty, t],
    );
    for (const q of sides) {
      const X = -s * w * 0.43,
        Z = d * q * 0.36;
      b.rod(
        "leg." + side(q),
        "wood",
        [X, 0, Z],
        [X, y, Z],
        t * p.gauge * (1 - p.taper * 0.5),
        1 / (1 - p.taper * 0.5),
        p.turn,
      );
      b.foot(side(q), [X, 0, Z]);
      b.board("cheek." + side(q), "wood", [x + (q * (a - t)) / 2, y / 2, 0], [t, y, d * 0.82]);
      b.foot("bank." + side(q), [x + (q * (a - t)) / 2, 0, 0]);
    }
    b.board("plinth.bank", "wood", [x, t, 0], [a, 2 * t, d * 0.8]);
    const pitch = (y - 2 * t) / p.drawers;
    for (let i = 0; i < p.drawers; i++)
      drawer(
        b,
        "pedestal." + String(i),
        [x, y - (i + 0.5) * pitch, d * 0.41],
        [a - 2 * t, pitch * 0.96, d * 0.71],
        i === 0 ? p.open : 0,
        0.3,
      );
    const middle = (-s * a) / 2,
      width = (w - a) * p.pad;
    b.pad(
      "inlay.border",
      "trim",
      [middle, h + 0.001, 0],
      [width, 0.004, d * 0.77],
      [0, 0, 0],
      0.07,
    );
    b.pad(
      "blotter.pad",
      "fabric",
      [middle, h + 0.003, 0],
      [width * 0.976, 0.003, d * 0.74],
      [0, 0, 0],
      0.05,
    );
    b.mount("work", [middle, h + 0.005, 0]);
  }
}
/** Demonstrations are ordinary editable controls. No recipe reads a title. */
export default register(new WritingDeskBuilder(controls), {
  id: "writing-desk",
  name: "Writing desk",
  category: "Tables",
  description:
    "A kneehole pedestal fixes an independently fitted drawer bank beneath a leather-tone writing insert.",
  mass: 36,
  examples: [
    [
      "Study",
      "Walnut with a stitched green writing panel.",
      { ...walnut, fabric: 0x234f40, trim: 0xb49b55 },
    ],
    [
      "Bureau",
      "Wide burgundy inset, four drawers on the left.",
      { ...ebony, turn: 0.93, sideBank: 0, drawers: 4, fabric: 0x752835, bank: 0.34, open: 0 },
    ],
    [
      "Office",
      "Simple two-drawer desk with a short return.",
      {
        ...ash,
        turn: 0,
        drawers: 2,
        modesty: 0.27,
        width: 1.2,
        open: 0.5,
        trim: 0x586169,
        fabric: 0x848e92,
      },
    ],
  ],
});
