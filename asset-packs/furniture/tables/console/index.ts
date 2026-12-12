import { FurnitureBuilder, register } from "../../catalog/provider";
import {
  studio,
  dial,
  count,
  turning,
  hardware,
  ash,
  walnut,
  type Inputs,
} from "../../catalog/stock";
import { type Workshop, row, side, sides } from "../../catalog/workshop";
import { legs, drawer } from "../../catalog/joints";

/** Centimetre-stepped body envelope, independent finish channels and joinery ratios. */
const controls = {
  ...studio([1.21, 0.85, 0.36]),
  ...turning,
  ...hardware,
  drawers: count("Front drawers", 2, 1, 5),
  open: dial("First drawer travel", 0.16, 0, 0.72),
  lip: dial("Back lip / height", 0.07, 0, 0.16),
  lift: dial("Lower tier / height", 0.24, 0.13, 0.42),
  drawerHeight: dial("Drawer bank / height", 0.19, 0.12, 0.29),
  handle: dial("Handle length / front", 0.26, 0, 0.51),
};
/** A narrow entry console pairs a bank of small drawers with a shaped lower gallery and slim posts. */
export class ConsoleBuilder extends FurnitureBuilder<typeof controls> {
  /** @param b - Material-blind workshop in right-handed metres. @param p - Checked physical controls. */
  override compose(b: Workshop, p: Inputs<typeof controls>) {
    const { width: w, height: h, depth: d } = p;
    const t = d * 0.086,
      dh = p.drawerHeight * h,
      y = h - t - dh,
      x = w * 0.44;
    legs(b, p, [2 * x, y, d * 0.74], d * 0.08);
    b.board("top.slab", "inset", [0, h - t / 2, 0], [w, t, d]);
    b.board("shelf.base", "wood", [0, p.lift * h, 0], [w * 0.93, t, d * 0.8]);
    b.board("rail.sill", "wood", [0, y - t / 2, 0], [w * 0.94, t, d * 0.88]);
    b.board("back.shell", "wood", [0, y + dh / 2, -d * 0.41], [w * 0.94, dh, t]);
    for (const s of sides)
      b.board(
        "cheek." + side(s),
        "wood",
        [s * (w * 0.47 - t / 2), y + dh / 2, 0],
        [t, dh, d * 0.86],
      );
    const pitch = (w * 0.94 - 2 * t) / p.drawers;
    row(p.drawers, ((p.drawers - 1) * pitch) / 2, (a, i) => {
      drawer(
        b,
        "bay." + String(i),
        [a, y + dh / 2, d * 0.41],
        [pitch * 0.96, dh * 0.93, d * 0.73],
        i === 0 ? p.open : 0,
        p.handle,
      );
    });
    if (p.lip > 0)
      b.board("lip.back", "wood", [0, h * (1 + p.lip / 2), -d * 0.44], [w * 0.94, h * p.lip, t]);
    b.mount("table", [0, h, 0]);
  }
}
/** Demonstrations are ordinary editable controls. No recipe reads a title. */
export default register(new ConsoleBuilder(controls), {
  id: "console",
  name: "Console table",
  category: "Tables",
  description:
    "A narrow entry console pairs a bank of small drawers with a shaped lower gallery and slim posts.",
  mass: 19,
  examples: [
    ["Entry", "Long slim legs, pale inlay and bronze pulls.", { ...walnut }],
    [
      "Rococo",
      "Three delicate drawer fronts and gilded knobs.",
      {
        wood: 0xe9dfcd,
        inset: 0xcbb493,
        metal: 0xe6b65a,
        drawers: 3,
        handle: 0,
        turn: 1,
        lip: 0.14,
        taper: 0.76,
      },
    ],
    [
      "Shaker",
      "Plain open shelf and a single wide drawer.",
      { ...ash, drawers: 1, turn: 0, lip: 0, open: 0.56, height: 0.77 },
    ],
  ],
});
