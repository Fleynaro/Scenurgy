import { FurnitureBuilder, register } from "../../catalog/provider";
import {
  studio,
  dial,
  count,
  tint,
  turning,
  hardware,
  ash,
  ebony,
  walnut,
  type Inputs,
} from "../../catalog/stock";
import { type Workshop, row, side, sides } from "../../catalog/workshop";
import { legs, drawer, framedMirror } from "../../catalog/joints";

/** Centimetre-stepped body envelope, independent finish channels and joinery ratios. */
const controls = {
  ...studio([1.13, 1.57, 0.52]),
  ...hardware,
  ...turning,
  glass: tint("Silvered mirror", 0xb9d3dc),
  mirrorWidth: dial("Mirror / width", 0.66, 0.43, 0.86),
  lift: dial("Desktop / height", 0.49, 0.39, 0.57),
  drawers: count("Drawers", 3, 1, 6),
  open: dial("Centre drawer travel", 0.18, 0, 0.7),
  frame: dial("Mirror frame / width", 0.038, 0.02, 0.055, 0.001),
  ledge: dial("Mirror ledge / depth", 0.3, 0.12, 0.44),
};
/** A raised silvered mirror with side columns stands over a make-up ledge and an independently opening drawer bank. */
export class DressingTableBuilder extends FurnitureBuilder<typeof controls> {
  /** @param b - Material-blind workshop in right-handed metres. @param p - Checked physical controls. */
  override compose(b: Workshop, p: Inputs<typeof controls>) {
    const { width: w, height: h, depth: d } = p;
    const y = p.lift * h,
      t = d * 0.061,
      f = w * p.frame,
      m = w * p.mirrorWidth,
      bay = y * 0.18,
      z = -d * 0.37;
    legs(b, p, [w * 0.86, y - bay, d * 0.72], t);
    b.board("top.slab", "inset", [0, y - t / 2, 0], [w, t, d]);
    b.board("rail.base", "wood", [0, y - bay - t / 2, 0], [w * 0.92, t, d * 0.91]);
    b.board("back.bank", "wood", [0, y - bay / 2, z], [w * 0.91, bay, t]);
    for (const s of sides)
      b.board(
        "cheek." + side(s),
        "wood",
        [s * (w * 0.46 - t / 2), y - bay / 2, 0],
        [t, bay, d * 0.91],
      );
    const pitch = (w * 0.92 - 2 * t) / p.drawers;
    row(p.drawers, (pitch * (p.drawers - 1)) / 2, (x, i) => {
      drawer(
        b,
        "face." + String(i),
        [x, y - (bay + t) / 2, d * 0.43],
        [pitch * 0.97, (bay - t) * 0.94, d * 0.74],
        i === Math.floor(p.drawers / 2) ? p.open : 0,
        0,
      );
    });
    b.board(
      "shelf.mirror",
      "wood",
      [0, y + t / 2, (-(1 - p.ledge) * d) / 2],
      [w * 0.92, t, d * p.ledge],
    );
    framedMirror(b, { x: 0, y: (h + y + t) / 2, z, w: m, h: h - y - t, t: f, stock: "wood" });
    for (const s of sides) {
      b.rod(
        "column." + side(s),
        "inset",
        [(s * (m + f)) / 2, y, z],
        [(s * (m + f)) / 2, h, z],
        f * 0.56,
        0.85,
        p.turn,
      );
      b.rod(
        "boss." + side(s),
        "metal",
        [(s * (m + f)) / 2, h - f, z],
        [(s * (m + f)) / 2, h + f * 0.2, z],
        f * 0.58,
        0.72,
        0.7,
        1,
      );
    }
    b.mount("table", [0, y, d * 0.14]);
  }
}
/** Demonstrations are ordinary editable controls. No recipe reads a title. */
export default register(new DressingTableBuilder(controls), {
  id: "dressing-table",
  name: "Dressing table",
  category: "Tables",
  description:
    "A raised silvered mirror with side columns stands over a make-up ledge and an independently opening drawer bank.",
  mass: 35,
  examples: [
    ["Vanity", "Three pulls and a high lacquered frame.", { ...walnut }],
    [
      "Salon",
      "Gilt knobs, turned legs and a broad silvered panel.",
      { ...ebony, metal: 0xeac265, turn: 0.91, frame: 0.055, mirrorWidth: 0.82 },
    ],
    [
      "Boudoir",
      "Narrow dressing shelf and single drawer.",
      { ...ash, drawers: 1, width: 0.88, mirrorWidth: 0.53, turn: 0, ledge: 0.21 },
    ],
  ],
});
