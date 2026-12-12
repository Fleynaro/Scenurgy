import { FurnitureBuilder, register } from "../../catalog/provider";
import {
  studio,
  dial,
  count,
  textile,
  turning,
  ash,
  ebony,
  walnut,
  type Inputs,
} from "../../catalog/stock";
import { type Workshop, side, sides } from "../../catalog/workshop";
import { legs, couch } from "../../catalog/joints";

/** Centimetre-stepped body envelope, independent finish channels and joinery ratios. */
const controls = {
  ...studio([2.14, 0.93, 0.9]),
  ...textile,
  ...turning,
  seats: count("Seat bays", 3, 2, 5),
  widthArm: dial("Arm fraction per side", 0.096, 0.055, 0.14, 0.001),
  roll: dial("Arm scroll diameter / arm", 1.21, 0.82, 1.55),
  rise: dial("Seat height / height", 0.5, 0.43, 0.56),
  back: dial("Back thickness / depth", 0.24, 0.15, 0.31),
  buttons: count("Tacks per back cushion", 3, 0, 6),
  loft: dial("Seat corner roll-off", 0.23, 0.09, 0.37),
  seam: dial("Seam / seat width", 0.012, 0.005, 0.05, 0.001),
};
/** Individually piped seat bays meet cylindrical scroll arms and a low turned underframe. */
export class SofaBuilder extends FurnitureBuilder<typeof controls> {
  /** @param b - Material-blind workshop in right-handed metres. @param p - Checked physical controls. */
  override compose(b: Workshop, p: Inputs<typeof controls>) {
    const { width: w, height: h, depth: d } = p;
    const y = h * p.rise,
      arm = w * p.widthArm,
      feet = h * 0.135;
    legs(b, p, [w * 0.86, feet, d * 0.74], Math.min(h, d) * 0.049);
    couch(b, {
      n: p.seats,
      w,
      d,
      h,
      arm,
      feet,
      seat: y,
      loft: p.loft,
      back: d * p.back,
      gap: p.seam,
      buttons: p.buttons,
    });
    // Cap each arm with a true horizontal scroll and an independent face welt.
    const radius = Math.min((arm * p.roll) / 2, h * 0.165),
      top = h * 0.71;
    for (const s of sides) {
      const x = (s * (w - arm)) / 2,
        id = side(s);
      b.pad(
        "arm." + id,
        "fabric",
        [x, (top + y) / 2 - h * 0.08, 0],
        [arm, top - y + h * 0.22, d],
        [0, 0, 0],
        0.34,
      );
      b.rod(
        "bolster." + id,
        "fabric",
        [x, top, -d / 2],
        [x, top, d / 2],
        radius,
        1,
        0,
        2,
        false,
        radius,
        true,
      );
      b.rod(
        "welt.scroll." + id,
        "trim",
        [x, top, d * 0.48],
        [x, top, d * 0.51],
        radius * 1.014,
        1,
        0,
        1,
        false,
        radius * 1.014,
        true,
      );
      b.rod(
        "button.end." + id,
        "fabric",
        [x, top, d * 0.505],
        [x, top, d * 0.517],
        radius * 0.86,
        1,
        0,
        1,
        false,
        radius * 0.86,
        true,
      );
    }
  }
}
/** Demonstrations are ordinary editable controls. No recipe reads a title. */
export default register(new SofaBuilder(controls), {
  id: "sofa",
  name: "Rolled-arm sofa",
  category: "Lounge",
  description:
    "Individually piped seat bays meet cylindrical scroll arms and a low turned underframe.",
  mass: 48,
  examples: [
    [
      "Club",
      "Deep teal, contrasting welts and rolled arms.",
      { ...walnut, fabric: 0x2c5452, trim: 0xc69e65 },
    ],
    [
      "Empire",
      "High-backed two-seat settee with dense tacks.",
      {
        ...ebony,
        fabric: 0x822f39,
        trim: 0xe0b263,
        height: 1.1,
        seats: 2,
        buttons: 6,
        turn: 1,
        roll: 1.47,
      },
    ],
    [
      "Linen",
      "Wide low profile with narrow arms, no buttons.",
      {
        ...ash,
        fabric: 0xbfb0a2,
        trim: 0xe7daca,
        width: 2.64,
        height: 0.81,
        seats: 4,
        buttons: 0,
        roll: 0.89,
        widthArm: 0.062,
      },
    ],
  ],
});
