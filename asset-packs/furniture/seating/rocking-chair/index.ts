import { FurnitureBuilder, register } from "../../catalog/provider";
import { ash, walnut, type Inputs } from "../../catalog/stock";
import { controls } from "./controls";
import { rollingJoinery } from "../../catalog/rolling";
import { type Workshop, side, sides } from "../../catalog/workshop";
import { arch, arms, planks, runners } from "../../catalog/joints";

/** Twin bent runners carry a continuous set of posts, slat seat, bored crest and paired arm rails. */
export class RockingChairBuilder extends FurnitureBuilder<typeof controls> {
  /** @param b - Material-blind workshop in right-handed metres. @param p - Checked physical controls. */
  override compose(b: Workshop, p: Inputs<typeof controls>) {
    const { width: w, height: h, depth: d } = p;
    const r = Math.min(w, d) * 0.036,
      y = h * 0.42,
      x = (w * p.spread) / 2;
    const frame = () => {
      for (const s of sides) {
        // Both posts land 40% along the runner's half-span. Use the same sagitta
        // as the bent stock so the tenon remains inside it when the rise changes.
        for (const a of sides)
          b.rod(
            "post." + side(s) + "." + side(a),
            "wood",
            [x * s, r + d * p.rise * 0.15, a * d * 0.2],
            [x * s, y, a * d * 0.2],
            r * p.gauge,
            1 - p.taper * 0.34,
            p.turn,
          );
        b.board("rail." + side(s), "wood", [s * x, y - r, 0], [r * 2.3, r * 2, d * 0.56]);
      }
      planks(b, {
        prefix: "seat",
        w,
        d: d * 0.56,
        y: y + r * 0.55,
        t: r * 1.1,
        n: p.slats,
        gap: 0.08,
      });
      arch(b, {
        width: w * 0.86,
        seat: y,
        height: h,
        rise: h * 0.07,
        lean: p.lean,
        z: -d * 0.22,
        n: p.spindles,
        radius: r * 0.52,
        turn: p.turn,
      });
      arms(b, { x, z: 0, span: d * 0.56, bottom: y, top: p.arm * h, radius: r, turn: p.turn });
      b.mount("seat", [0, y + r * 1.1, 0]);
    };
    if (b.interactive) rollingJoinery(b, 2 * x, d, d * p.rise, r, frame);
    else {
      runners(b, 0, 2 * x, d, d * p.rise, r);
      frame();
    }
  }
}
/** Demonstrations are ordinary editable controls. No recipe reads a title. */
export default register(new RockingChairBuilder(controls), {
  id: "rocking-chair",
  name: "Rocking chair",
  category: "Seating",
  description:
    "Twin bent runners carry a continuous set of posts, slat seat, bored crest and paired arm rails.",
  galleryMotion: true,
  mass: 12,
  examples: [
    ["Porch", "Gently swept slats and fine spindles.", {}],
    [
      "Nursery",
      "Low back, wide runner stance, shallow sweep.",
      { ...ash, height: 0.93, spread: 0.9, lean: 0.1, slats: 11, spindles: 11, turn: 0.03 },
    ],
    [
      "Fireside",
      "High crest and more pronounced lathe relief.",
      { ...walnut, turn: 0.94, rise: 0.12, lean: 0.36, spindles: 5, height: 1.22 },
    ],
  ],
});
