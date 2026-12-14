import { FurnitureBuilder, register } from "../../catalog/provider";
import { ash, walnut, type Inputs } from "../../catalog/stock";
import { controls } from "./controls";
import { type Workshop, row, side, sides } from "../../catalog/workshop";
import { legs } from "../../catalog/joints";

/** A deep piped ottoman seat carries a quilted grid of cloth buttons on four squat bun feet. */
export class FootstoolBuilder extends FurnitureBuilder<typeof controls> {
  /** @param b - Material-blind workshop in right-handed metres. @param p - Checked physical controls. */
  override compose(b: Workshop, p: Inputs<typeof controls>) {
    const { width: w, height: h, depth: d } = p;
    const y = p.feet * h,
      r = Math.min(w, d),
      t = h * p.trimDepth;
    legs(b, p, [w * 0.72, y, d * 0.72], r * 0.092);
    // Preserve the solid plinth of signed stock. The interactive edition
    // retains a genuine open tray, not an opaque box behind a moving skin.
    const base = y + h * (b.interactive ? 0.26 : 0.087);
    if (b.interactive) {
      const floor = h * 0.045,
        gauge = Math.min(h * 0.09, r * 0.05),
        wall = base - y - floor;
      b.board("rail.apron", "inset", [0, y + floor / 2, 0], [w * 0.96, floor, d * 0.96]);
      for (const s of sides) {
        b.board(
          "rail.side." + side(s),
          "wood",
          [(s * (w * 0.96 - gauge)) / 2, base - wall / 2, 0],
          [gauge, wall, d * 0.96],
        );
        b.board(
          "rail.end." + side(s),
          "wood",
          [0, base - wall / 2, (s * (d * 0.96 - gauge)) / 2],
          [w * 0.96 - 2 * gauge, wall, gauge],
        );
      }
    } else b.board("rail.apron", "inset", [0, y + h * 0.044, 0], [w * 0.96, h * 0.094, d * 0.96]);
    b.moving(
      {
        id: "lift",
        path: ["seat", "cushion"],
        label: "Lift cushion",
        initial: 0,
        durationTicks: 47,
        motion: {
          kind: "hinge",
          pivot: [0, base, -d / 2],
          axis: [1, 0, 0],
          radians: (-80 * Math.PI) / 180,
        },
      },
      () => {
        b.pad(
          "seat.cushion",
          "fabric",
          [0, (h + base) / 2, 0],
          [w, h - base, d],
          [0, 0, 0],
          p.loft,
        );
        b.board(
          "welt.lower",
          "trim",
          [0, b.interactive ? base + t / 2 : base, 0],
          [w * 0.98, t, d * 0.98],
          [0, 0, 0],
          1,
          p.loft,
        );
        // Keep the button grid inside the flat area, never suspended over eased corners.
        row(p.columns, w * 0.31, (x, i) => {
          row(p.rows, d * 0.28, (z, j) => {
            b.disc(
              "button." + String(i) + "." + String(j),
              "trim",
              [x, h, z],
              [r * 0.045, r * 0.016, r * 0.045],
              0,
            );
          });
        });
      },
    );
    b.mount("pad", [0, h, 0]);
  }
}
/** Demonstrations are ordinary editable controls. No recipe reads a title. */
export default register(new FootstoolBuilder(controls), {
  id: "footstool",
  name: "Upholstered footstool",
  category: "Seating",
  description:
    "A deep piped ottoman seat carries a quilted grid of cloth buttons on four squat bun feet.",
  galleryMotion: true,
  mass: 6,
  examples: [
    ["Ottoman", "Three rows of pale cloth buttons.", {}],
    [
      "Royal",
      "Deep wine cushion, walnut and dense buttoning.",
      { ...walnut, fabric: 0x942e48, trim: 0xf2ba6b, turn: 1, columns: 6, rows: 4 },
    ],
    [
      "Plain",
      "Low natural ash feet, square undivided pad.",
      { ...ash, fabric: 0xbaac8c, trim: 0x796953, turn: 0, columns: 0, loft: 0.17, feet: 0.27 },
    ],
  ],
});
