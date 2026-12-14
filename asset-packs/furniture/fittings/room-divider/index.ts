import { FurnitureBuilder, register } from "../../catalog/provider";
import { ash, ebony, walnut, type Inputs, type V } from "../../catalog/stock";
import { controls } from "./controls";
import { type Workshop, side, sides } from "../../catalog/workshop";

/** Alternating hinge axes join a run of individually framed textile screens without splitting adjacent panels. */
export class RoomDividerBuilder extends FurnitureBuilder<typeof controls> {
  /** @param b - Material-blind workshop in right-handed metres. @param p - Checked physical controls. */
  override compose(b: Workshop, p: Inputs<typeof controls>) {
    const { width: w, height: h, depth: d } = p;
    const pitch = w / p.panels,
      t = pitch * p.rail,
      a = (p.angle * Math.PI) / 180,
      bottom = Math.max(p.bottom * h, t * 0.51);
    // The interactive pivot sits at the inside corner, not the middle of
    // the board thickness: two square-section stiles then meet without
    // sweeping through one another. In local coordinates each joint is
    // (±pitch/2, ±sign(yaw)*depth/2); both neighbours solve to the same
    // world position when the projected pitch includes depth*sin(angle).
    const offset = b.interactive ? d / 2 : 0,
      stride = pitch * Math.cos(a) + 2 * offset * Math.sin(a);
    // Opposite end leaves each have one rigid degree of freedom. Centre
    // leaves stay braced: don't pretend a serial accordion is one hinge.
    const limit = (116 * Math.PI) / 180;
    for (let i = 0; i < p.panels; i++) {
      const yaw = i % 2 === 0 ? a : -a,
        x = b.interactive
          ? (i - (p.panels - 1) / 2) * stride
          : (i - (p.panels - 1) / 2) * pitch * Math.cos(a),
        id = String(i);
      const rot: V = [0, yaw, 0];
      const point = (u: number, y: number): V => [x + u * Math.cos(yaw), y, -u * Math.sin(yaw)];
      const pin = (direction: number, y: number): V => [
        x + (direction * stride) / 2,
        y,
        direction * (-(pitch / 2) * Math.sin(yaw) + Math.sign(yaw) * offset * Math.cos(yaw)),
      ];
      const right = i === p.panels - 1,
        left = i === 0 && p.panels > 2,
        movable = b.interactive && (left || right);
      const panel = () => {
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
          // A mobile stile must not advertise a permanent floor point at
          // its rest position; the fixed span supplies the support survey.
          if (!movable) b.foot(id + "." + side(s), point(u, 0));
          b.board(
            "rail." + id + "." + side(s),
            "inset",
            point(0, s === 1 ? h - t / 2 : bottom),
            [pitch - t, t, d],
            rot,
          );
          if (!b.interactive && i > 0) {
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
      };
      if (movable)
        b.moving(
          {
            id: "fold",
            path: ["panel", id],
            label: left ? "Fold left end" : "Fold right end",
            // Opposite rest yaws differ by 2a. Fraction zero makes the end
            // leaf coplanar with its fixed neighbour; one is a 116° fold.
            initial: Math.min(1, (2 * a) / limit),
            durationTicks: 48,
            motion: {
              kind: "hinge",
              pivot: pin(right ? -1 : 1, 0),
              axis: [0, 1, 0],
              radians: Math.sign(yaw) * limit,
            },
          },
          panel,
        );
      else panel();
      // Bearings belong to the fixed connection regardless of which end
      // moves. Each boundary emits exactly two knuckles, never duplicates.
      if (b.interactive && i > 0)
        for (const s of sides) {
          const k = s === 1 ? h * 0.79 : h * 0.23;
          b.rod(
            "hinge." + id + "." + side(s),
            "metal",
            pin(-1, k - t),
            pin(-1, k + t),
            d * 0.43,
            1,
            0,
            1,
          );
        }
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
  galleryMotion: true,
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
