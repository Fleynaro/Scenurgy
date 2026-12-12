import { FurnitureBuilder, register } from "../../catalog/provider";
import {
  studio,
  dial,
  count,
  textile,
  hardware,
  ash,
  ebony,
  walnut,
  type Inputs,
  type V,
} from "../../catalog/stock";
import { type Workshop, side, sides } from "../../catalog/workshop";

/** Centimetre-stepped body envelope, independent finish channels and joinery ratios. */
const controls = {
  ...studio([2.03, 1.78, 0.06]),
  ...hardware,
  ...textile,
  panels: count("Leaves", 4, 2, 7),
  angle: dial("Leaf yaw (degrees)", 26, 3, 58, 1),
  rail: dial("Frame width / leaf", 0.072, 0.04, 0.14, 0.002),
  bars: count("Cross pieces", 3, 0, 6),
  bottom: dial("Bottom clearance / height", 0.06, 0.02, 0.18),
  infill: dial("Cloth thickness / depth", 0.29, 0.15, 0.68),
};
/** Alternating hinge axes join a run of individually framed textile screens without splitting adjacent panels. */
export class RoomDividerBuilder extends FurnitureBuilder<typeof controls> {
  /** @param b - Material-blind workshop in right-handed metres. @param p - Checked physical controls. */
  override compose(b: Workshop, p: Inputs<typeof controls>) {
    const { width: w, height: h, depth: d } = p;
    const pitch = w / p.panels,
      t = pitch * p.rail,
      a = (p.angle * Math.PI) / 180,
      bottom = Math.max(p.bottom * h, t * 0.51);
    // Adjacent centres advance by projected pitch, not by the full width.
    // Opposite yaw signs make consecutive endpoints coincide at shared hinges.
    for (let i = 0; i < p.panels; i++) {
      const yaw = i % 2 === 0 ? a : -a,
        x = (i - (p.panels - 1) / 2) * pitch * Math.cos(a),
        id = String(i);
      const rot: V = [0, yaw, 0];
      const point = (u: number, y: number): V => [x + u * Math.cos(yaw), y, -u * Math.sin(yaw)];
      b.board(
        "screen." + id,
        i % 2 ? "fabric" : "trim",
        point(0, (h + bottom) / 2),
        [pitch - t, h - bottom, d * p.infill],
        rot,
        2,
        0,
      );
      for (const s of sides) {
        const u = (s * (pitch - t)) / 2;
        b.board("stile." + id + "." + side(s), "wood", point(u, h / 2), [t, h, d], rot);
        b.foot(id + "." + side(s), point(u, 0));
        b.board(
          "rail." + id + "." + side(s),
          "inset",
          point(0, s === 1 ? h - t / 2 : bottom),
          [pitch - t, t, d],
          rot,
        );
        if (i > 0) {
          const k = s === 1 ? h * 0.79 : h * 0.23;
          b.rod(
            "hinge." + id + "." + side(s),
            "metal",
            point(-pitch / 2, k - t),
            point(-pitch / 2, k + t),
            d * 0.59,
            1,
            0,
            1,
          );
        }
      }
      for (let j = 1; j <= p.bars; j++)
        b.board(
          "muntin." + id + "." + String(j),
          "wood",
          point(0, bottom + ((h - bottom) * j) / (p.bars + 1)),
          [pitch - t, t * 0.49, d * 0.76],
          rot,
          1,
        );
      b.mount("panel." + id, point(0, h / 2));
    }
  }
}
/** Demonstrations are ordinary editable controls. No recipe reads a title. */
export default register(new RoomDividerBuilder(controls), {
  id: "room-divider",
  name: "Folding room divider",
  category: "Fittings",
  description:
    "Alternating hinge axes join a run of individually framed textile screens without splitting adjacent panels.",
  mass: 19,
  examples: [
    [
      "Screen",
      "Alternating textile panels with brass hinges.",
      { ...walnut, fabric: 0xbd7d51, trim: 0xccae7c },
    ],
    [
      "Lattice",
      "Tall five-panel linen screen with fine subdivisions.",
      { ...ebony, panels: 5, bars: 6, angle: 17, fabric: 0xe3d6c0, trim: 0xdbd1bb },
    ],
    [
      "Boudoir",
      "Three broad leaves and uninterrupted plain cloth.",
      { ...ash, panels: 3, bars: 0, angle: 39, fabric: 0x758694, trim: 0x465865 },
    ],
  ],
});
