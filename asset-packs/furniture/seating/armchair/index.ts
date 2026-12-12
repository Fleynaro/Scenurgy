import { FurnitureBuilder, register } from "../../catalog/provider";
import {
  studio,
  dial,
  count,
  textile,
  turning,
  hardware,
  ash,
  walnut,
  type Inputs,
} from "../../catalog/stock";
import { type Workshop, side, sides } from "../../catalog/workshop";
import { legs, studs } from "../../catalog/joints";

/** Centimetre-stepped body envelope, independent finish channels and joinery ratios. */
const controls = {
  ...studio([0.84, 1.12, 0.8]),
  ...turning,
  ...textile,
  ...hardware,
  wing: dial("Ear projection / depth", 0.32, 0.08, 0.48),
  buttons: count("Buttons per row", 5, 0, 8),
  arms: dial("Arm width / width", 0.15, 0.08, 0.21),
  loft: dial("Cushion roll-off", 0.29, 0.08, 0.62),
  rear: dial("Back thickness / depth", 0.18, 0.12, 0.28),
  foot: dial("Foot height / height", 0.17, 0.08, 0.27),
};
/** Sloping ear wings enclose a high quilted back above padded arms and turned feet. */
export class ArmchairBuilder extends FurnitureBuilder<typeof controls> {
  /** @param b - Material-blind workshop in right-handed metres. @param p - Checked physical controls. */
  override compose(b: Workshop, p: Inputs<typeof controls>) {
    const { width: w, height: h, depth: d } = p;
    const f = h * p.foot,
      seat = h * 0.46,
      arm = w * p.arms,
      back = p.rear * d;
    legs(b, p, [w * 0.79, f, d * 0.76], Math.min(w, d) * 0.046);
    // Upholstery wraps a lower rail. Leave a narrow welt shadow between cushion and arms.
    b.board("rail.apron", "inset", [0, f + h * 0.025, 0], [w * 0.96, h * 0.05, d * 0.96]);
    b.pad(
      "base.front",
      "fabric",
      [0, (seat + f) / 2 - h * 0.03, 0],
      [w, seat - f - h * 0.1, d],
      [0, 0, 0],
      0.1,
    );
    b.pad(
      "seat.cushion",
      "trim",
      [0, seat - h * 0.05, back / 2],
      [w - 2 * arm, h * 0.1, d - back],
      [0, 0, 0],
      p.loft,
    );
    const front = -d / 2 + back;
    b.pad(
      "back.panel",
      "fabric",
      [0, h * 0.65, -d / 2 + back / 2],
      [w, h * 0.7, back],
      [0, 0, 0],
      0.24,
    );
    for (const s of sides) {
      const x = (s * (w - arm)) / 2;
      b.pad(
        "arm." + side(s),
        "fabric",
        [x, h * 0.48, back / 2],
        [arm, h * 0.26, d - back],
        [0, 0, 0],
        0.64,
      );
      b.pad(
        "wing." + side(s),
        "fabric",
        [x, h * 0.77, front + (d * p.wing) / 2],
        [arm * 0.9, h * 0.38, d * p.wing],
        [-0.1, 0, 0],
        0.48,
      );
    }
    // Stagger textile tacks; a zero count removes every stud and its semantic slot.
    for (let i = 0; i < 3; i++)
      studs(
        b,
        Math.max(0, p.buttons - (i % 2)),
        (w - 2 * arm) * 0.76,
        h * (0.62 + i * 0.13),
        front,
        w * 0.014,
        "row." + String(i),
      );
    b.mount("seat", [0, seat, back / 2]);
  }
}
/** Demonstrations are ordinary editable controls. No recipe reads a title. */
export default register(new ArmchairBuilder(controls), {
  id: "armchair",
  name: "Wingback armchair",
  category: "Seating",
  description: "Sloping ear wings enclose a high quilted back above padded arms and turned feet.",
  mass: 27,
  examples: [
    ["Library velvet", "Tall ears, warm brass and a contrast seat.", {}],
    [
      "Palace",
      "Deep red velvet, lifted wings and gilded tack.",
      {
        ...walnut,
        fabric: 0x7e253b,
        trim: 0x9a3947,
        metal: 0xe6bc62,
        wing: 0.47,
        buttons: 7,
        turn: 0.9,
        arms: 0.19,
      },
    ],
    [
      "Reading nook",
      "Low soft linen and plain pale legs.",
      {
        ...ash,
        fabric: 0xb6aba0,
        trim: 0xe4dccc,
        wing: 0.14,
        turn: 0,
        buttons: 0,
        height: 0.93,
        width: 1,
      },
    ],
  ],
});
