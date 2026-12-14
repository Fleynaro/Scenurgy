import { FurnitureBuilder, register } from "../../catalog/provider";
import { studio, dial, count, hardware, ash, oak, walnut, type Inputs } from "../../catalog/stock";
import { type Workshop, row } from "../../catalog/workshop";
import { drawer, cabinet } from "../../catalog/joints";

/** Centimetre-stepped body envelope, independent finish channels and joinery ratios. */
const controls = {
  ...studio([1.12, 1.02, 0.52]),
  ...hardware,
  rows: count("Drawer tiers", 4, 2, 7),
  split: count("Small top drawers", 2, 1, 4),
  columns: count("Lower columns", 1, 1, 2),
  open: dial("Upper-left drawer travel", 0.23, 0, 0.7),
  bar: dial("Pull span / width", 0.21, 0, 0.48),
  plinth: dial("Base / height", 0.1, 0.06, 0.19),
  stock: dial("Board thickness (m)", 0.028, 0.018, 0.046, 0.002),
};
/** Independently split top and lower drawers fit a stepped carcass with adjustable cup pulls. */
export class DresserBuilder extends FurnitureBuilder<typeof controls> {
  /** @param b - Material-blind workshop in right-handed metres. @param p - Checked physical controls. */
  override compose(b: Workshop, p: Inputs<typeof controls>) {
    const { width: w, height: h, depth: d } = p;
    const t = p.stock,
      y = Math.max(h * p.plinth, t * 1.28),
      pitch = (h - y - t) / p.rows;
    cabinet(b, { w, d, h, t, y });
    for (let i = 0; i < p.rows; i++) {
      const n = i === 0 ? p.split : p.columns,
        span = (w - 2 * t) / n,
        at = h - t - (i + 0.5) * pitch;
      row(n, ((n - 1) * span) / 2, (x, j) => {
        drawer(
          b,
          "tier." + String(i) + "." + String(j),
          [x, at, d * 0.49],
          [span * 0.976, pitch * 0.91, d * 0.86],
          i + j === 0 ? p.open : 0,
          p.bar,
        );
      });
      if (i > 0)
        b.board(
          "rail." + String(i),
          "wood",
          [0, at + pitch / 2, d * 0.44],
          [w - 2 * t, pitch * 0.085, t],
          [0, 0, 0],
          1,
        );
    }
    b.mount("surface", [0, h, 0]);
  }
}
/** Demonstrations are ordinary editable controls. No recipe reads a title. */
export default register(new DresserBuilder(controls), {
  id: "dresser",
  name: "Chest of drawers",
  category: "Storage",
  description:
    "Independently split top and lower drawers fit a stepped carcass with adjustable cup pulls.",
  galleryMotion: true,
  mass: 42,
  examples: [
    ["Chest", "Two small upper drawers over broad lower ones.", { ...walnut }],
    [
      "Apothecary",
      "High case with rows of small brass knobs.",
      { ...oak, rows: 7, columns: 2, split: 4, bar: 0, open: 0, height: 1.34 },
    ],
    [
      "Nursery",
      "Low pale chest with a generous open drawer.",
      { ...ash, rows: 3, split: 1, open: 0.54, width: 0.94, height: 0.83 },
    ],
  ],
});
