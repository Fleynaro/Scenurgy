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
import { type Workshop, side, sides } from "../../catalog/workshop";
import { legs, drawer } from "../../catalog/joints";

/** Centimetre-stepped body envelope, independent finish channels and joinery ratios. */
const controls = {
  ...studio([0.49, 0.62, 0.43]),
  ...hardware,
  ...turning,
  open: dial("Drawer travel", 0.27, 0, 0.74),
  lift: dial("Shelf / height", 0.21, 0.11, 0.38),
  face: dial("Drawer depth / height", 0.27, 0.18, 0.36),
  rim: dial("Backstop / height", 0.045, 0, 0.13, 0.005),
  grip: dial("Pull span / width", 0, 0, 0.4),
  shelfCount: count("Open shelves", 1, 1, 2),
};
/** A single floating drawer above an open shelf sits between four tall tapered nightstand legs. */
export class NightstandBuilder extends FurnitureBuilder<typeof controls> {
  /** @param b - Material-blind workshop in right-handed metres. @param p - Checked physical controls. */
  override compose(b: Workshop, p: Inputs<typeof controls>) {
    const { width: w, height: h, depth: d } = p;
    const t = Math.min(w, d) * 0.061,
      dh = h * p.face,
      y = h - t - dh;
    legs(b, p, [w * 0.81, y, d * 0.81], t * 1.17);
    b.board("top.tray", "inset", [0, h - t / 2, 0], [w, t, d]);
    if (p.rim > 0)
      b.board("lip.back", "wood", [0, h * (1 + p.rim / 2), -(d - t) / 2], [w, h * p.rim, t]);
    b.board("base.case", "wood", [0, y - t / 2, 0], [w * 0.93, t, d * 0.93]);
    b.board("back.shell", "wood", [0, y + dh / 2, -d * 0.42], [w * 0.93, dh, t]);
    for (const s of sides)
      b.board(
        "cheek." + side(s),
        "wood",
        [s * (w * 0.46 - t / 2), y + dh / 2, 0],
        [t, dh, d * 0.92],
      );
    drawer(
      b,
      "upper",
      [0, y + dh / 2, d * 0.45],
      [w * 0.9 - 2 * t, dh * 0.94, d * 0.76],
      p.open,
      p.grip,
    );
    for (let i = 0; i < p.shelfCount; i++)
      b.board(
        "shelf." + String(i),
        "inset",
        [0, h * p.lift + (i * (y - h * p.lift)) / p.shelfCount, 0],
        [w * 0.89, t * 0.7, d * 0.88],
      );
    b.mount("surface", [0, h, 0]);
  }
}
/** Demonstrations are ordinary editable controls. No recipe reads a title. */
export default register(new NightstandBuilder(controls), {
  id: "nightstand",
  name: "Nightstand",
  category: "Storage",
  description:
    "A single floating drawer above an open shelf sits between four tall tapered nightstand legs.",
  galleryMotion: true,
  mass: 11,
  examples: [
    ["Bedside", "Knob pull and a single open lower tray.", { ...walnut }],
    [
      "Hotel",
      "Two light shelves and a wide brushed pull.",
      { ...ash, turn: 0, grip: 0.32, open: 0, rim: 0, shelfCount: 2 },
    ],
    [
      "Cottage",
      "Dark painted frame with raised backstop.",
      { wood: 0x44594f, inset: 0xc99057, turn: 0.94, rim: 0.11, open: 0.48 },
    ],
  ],
});
