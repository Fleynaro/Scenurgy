import { FurnitureBuilder, register } from "../../catalog/provider";
import { studio, dial, count, turning, ash, ebony, type Inputs } from "../../catalog/stock";
import { type Workshop, side, sides } from "../../catalog/workshop";
import { legs, arch } from "../../catalog/joints";

/** Centimetre-stepped body envelope, independent finish channels and joinery ratios. */
const controls = {
  ...studio([0.5, 0.94, 0.46]),
  ...turning,
  spindles: count("Fan spindles", 9, 4, 15),
  crown: dial("Bow rise / back", 0.32, 0.02, 0.65),
  lean: dial("Back sweep / rise", 0.13, 0, 0.32),
  splay: dial("Leg spread / rise", 0.11, 0, 0.22),
  seat: dial("Seat height / height", 0.48, 0.38, 0.58),
  thickness: dial("Plank thickness (m)", 0.044, 0.026, 0.07, 0.002),
};
/** A bow crest follows the individually turned fan spindles above an oval plank seat. */
export class SpindleChairBuilder extends FurnitureBuilder<typeof controls> {
  /** @param b - Material-blind workshop in right-handed metres. @param p - Checked physical controls. */
  override compose(b: Workshop, p: Inputs<typeof controls>) {
    const { width: w, height: h, depth: d } = p;
    const y = h * p.seat,
      t = p.thickness,
      g = Math.min(w, d);
    // Stay inside the ellipse at the mortises: 0.57² + 0.56² < 1.
    legs(b, p, [w * 0.57, y - t / 2, d * 0.56], g * 0.043, p.splay);
    b.disc("seat.saddle", "inset", [0, y, 0], [w, t, d]);
    // A fan root chord at -0.27d still fits a width 0.84w at the seat.
    arch(b, {
      width: w * 0.8,
      seat: y,
      height: h,
      rise: (h - y) * p.crown,
      lean: p.lean,
      z: -d * 0.27,
      n: p.spindles,
      radius: g * 0.019,
      turn: p.turn,
    });
    for (const s of sides) {
      const x = s * (w * 0.285 + p.splay * (y - t / 2) * 0.67),
        z = d * 0.28 + p.splay * (y - t / 2) * 0.67;
      b.rod(
        "stretcher." + side(s),
        "wood",
        [x, y * 0.32, -z],
        [x, y * 0.32, z],
        g * 0.024,
        1,
        p.turn,
      );
    }
    b.board("brace.saddle", "wood", [0, y - t * 0.8, 0], [w * 0.7, t * 0.65, d * 0.12]);
    b.mount("seat", [0, y + t / 2, 0]);
  }
}
/** Demonstrations are ordinary editable controls. No recipe reads a title. */
export default register(new SpindleChairBuilder(controls), {
  id: "spindle-chair",
  name: "Spindle dining chair",
  category: "Seating",
  description: "A bow crest follows the individually turned fan spindles above an oval plank seat.",
  mass: 6,
  examples: [
    ["Windsor", "Turned legs and nine slender sticks.", {}],
    [
      "Country ash",
      "Broad bow with many close uprights.",
      { ...ash, spindles: 13, crown: 0.54, turn: 0.34, splay: 0.18, width: 0.57 },
    ],
    [
      "Black lacquer",
      "Low crest, straight fan and fine tapered legs.",
      { ...ebony, spindles: 5, crown: 0.08, turn: 0.04, taper: 0.83, height: 0.85 },
    ],
  ],
});
