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
import { legs, planks } from "../../catalog/joints";

/** Centimetre-stepped body envelope, independent finish channels and joinery ratios. */
const controls = {
  ...studio([0.78, 0.91, 1.93]),
  ...turning,
  ...textile,
  ...hardware,
  hinge: dial("Back length / depth", 0.34, 0.25, 0.48),
  lift: dial("Seat height / height", 0.42, 0.33, 0.53),
  roll: dial("Neck roll / width", 0.12, 0, 0.2),
  cushion: dial("Cushion depth / height", 0.13, 0.09, 0.18),
  slats: count("Underframe slats", 8, 4, 14),
  splay: dial("Leg spread / rise", 0.095, 0, 0.22, 0.005),
};
/** An inclined upholstered back pivots about an exposed cross-pin above an elongated tapered frame. */
export class ChaiseBuilder extends FurnitureBuilder<typeof controls> {
  /** @param b - Material-blind workshop in right-handed metres. @param p - Checked physical controls. */
  override compose(b: Workshop, p: Inputs<typeof controls>) {
    const { width: w, height: h, depth: d } = p;
    const y = h * p.lift,
      t = h * p.cushion,
      a = d * p.hinge,
      flat = d - a,
      z = a - d / 2,
      r = 0.047 * w;
    legs(b, p, [w * 0.81, y - t, d * 0.79], r, p.splay);
    planks(b, { prefix: "deck", w: w * 0.88, d, y: y - t - r / 2, t: r, n: p.slats, gap: 0.18 });
    for (const s of sides) {
      b.board("rail." + side(s), "wood", [s * w * 0.45, y - t - r, 0], [w * 0.09, r * 2, d]);
      b.rod(
        "brace." + side(s),
        "wood",
        [s * w * 0.41, y - t, b.interactive ? z : -d * 0.44],
        b.interactive
          ? [s * w * 0.41, y - t / 2, z]
          : [s * w * 0.41, y + (h - y) * 0.64, z - 0.64 * a],
        r * 0.72,
        0.83,
        p.turn,
      );
    }
    b.pad("seat.pad", "fabric", [0, y - t / 2, a / 2], [w, t, flat]);
    // Rotate a pad with its long axis along local Z; +pitch raises the rear.
    const rise = h - y,
      angle = Math.atan2(rise, a),
      len = Math.hypot(rise, a);
    // The exposed locking pin is stationary. The upholstered back and its
    // optional neck roll share one local pose, including at full recline.
    const sweep = Math.PI * 0.44;
    b.moving(
      {
        id: "tilt",
        path: ["back"],
        label: "Backrest elevation",
        initial: angle / sweep,
        durationTicks: 61,
        motion: { kind: "hinge", pivot: [0, y - t / 2, z], axis: [1, 0, 0], radians: sweep },
        fixed: ["pivot.bar"],
      },
      () => {
        b.pad(
          "back.recline",
          "fabric",
          [0, y - t / 2 + rise / 2, z - a / 2],
          [w, t, len],
          [angle, 0, 0],
          0.21,
        );
        b.rod("pivot.bar", "metal", [-w * 0.53, y - t / 2, z], [w * 0.53, y - t / 2, z], r * 0.66);
        if (p.roll > 0) {
          const k = Math.max(0.035, p.roll) * w,
            off = k * 0.76 + t / 2;
          const Y = y - t / 2 + rise * 0.78 + off * Math.cos(angle),
            Z = z - a * 0.78 + off * Math.sin(angle);
          b.rod(
            "bolster.head",
            "trim",
            [-w * 0.44, Y, Z],
            [w * 0.44, Y, Z],
            k,
            1,
            0,
            2,
            false,
            k,
            true,
          );
        }
      },
    );
    b.mount("seat", [0, y, a / 2]);
  }
}
/** Demonstrations are ordinary editable controls. No recipe reads a title. */
export default register(new ChaiseBuilder(controls), {
  id: "chaise",
  name: "Chaise longue",
  category: "Lounge",
  description:
    "An inclined upholstered back pivots about an exposed cross-pin above an elongated tapered frame.",
  galleryMotion: true,
  mass: 31,
  examples: [
    ["Recamier", "Bronze pivots and a contrasting loose bolster.", { ...walnut, fabric: 0x2f546c }],
    [
      "Sanatorium",
      "Pale low-slope recliner without a head roll.",
      { ...ash, height: 0.74, hinge: 0.45, roll: 0, fabric: 0xa68f76, turn: 0, slats: 13 },
    ],
    [
      "Salon",
      "Elevated back, fine feet and red damask tones.",
      { ...ebony, fabric: 0x9d3441, trim: 0xda9d50, turn: 0.87, hinge: 0.29, height: 1.12 },
    ],
  ],
});
