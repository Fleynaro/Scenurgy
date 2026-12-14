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
import { type Workshop, row, side, sides } from "../../catalog/workshop";
import { legs } from "../../catalog/joints";

/** Centimetre-stepped body envelope, independent finish channels and joinery ratios. */
const controls = {
  ...studio([2, 0.87, 0.85]),
  ...turning,
  ...textile,
  spindles: count("Rear spindles", 11, 4, 20),
  posts: dial("End post diameter / depth", 0.075, 0.05, 0.12, 0.005),
  mattress: dial("Mattress height / height", 0.19, 0.12, 0.25),
  rise: dial("Sleep plane / height", 0.55, 0.45, 0.64),
  roll: dial("Bolster radius / height", 0.1, 0.05, 0.14),
  ends: count("End rails per side", 3, 1, 5),
};
/** Two raised ends, tied bolster rolls and a spindle side turn a full-width mattress into a window seat. */
export class DaybedBuilder extends FurnitureBuilder<typeof controls> {
  /** @param b - Material-blind workshop in right-handed metres. @param p - Checked physical controls. */
  override compose(b: Workshop, p: Inputs<typeof controls>) {
    const { width: w, height: h, depth: d } = p;
    const y = h * p.rise,
      t = h * p.mattress,
      r = (d * p.posts) / 2,
      span = w - 4 * r;
    legs(b, p, [w - 2 * r, h, d - 2 * r], r);
    b.board("rail.deck", "inset", [0, y - t - r, 0], [w - 2 * r, 2 * r, d - 2 * r]);
    b.pad("mattress.day", "fabric", [0, y - t / 2, 0], [span, t, d - 2 * r], [0, 0, 0], 0.11);
    b.rod(
      "crest.rail",
      "wood",
      [-w / 2 + r, h - r, -d / 2 + r],
      [w / 2 - r, h - r, -d / 2 + r],
      r * 0.82,
    );
    row(p.spindles, span * 0.47, (x, i) => {
      b.rod(
        "spindle." + String(i),
        "wood",
        [x, y - t - r, -d / 2 + r],
        [x, h - r, -d / 2 + r],
        r * 0.44,
        1,
        p.turn,
      );
    });
    for (const s of sides) {
      // Terminate each spindle in both side posts; pitch is derived from height.
      const x = (w / 2 - r) * s,
        k = p.roll * h;
      row(p.ends, (h - r - y) * 0.4, (a, i) => {
        b.rod(
          "rail.end." + side(s) + "." + String(i),
          "wood",
          [x, (h + y) / 2 + a, -d / 2 + r],
          [x, (h + y) / 2 + a, d / 2 - r],
          r * 0.58,
        );
      });
      const bx = s * (span / 2 - k);
      b.rod(
        "bolster." + side(s),
        "trim",
        [bx, y + k, -d * 0.4],
        [bx, y + k, d * 0.4],
        k,
        1,
        0,
        2,
        false,
        k,
        true,
      );
      for (const e of sides)
        b.rod(
          "band." + side(s) + "." + side(e),
          "fabric",
          [bx, y + k, e * d * 0.33],
          [bx, y + k, e * d * 0.36],
          k * 1.016,
          1,
          0,
          1,
          false,
          k * 1.016,
          true,
        );
    }
    b.mount("bed", [0, y, 0]);
  }
}
/** Demonstrations are ordinary editable controls. No recipe reads a title. */
export default register(new DaybedBuilder(controls), {
  id: "daybed",
  name: "Daybed",
  category: "Lounge",
  description:
    "Two raised ends, tied bolster rolls and a spindle side turn a full-width mattress into a window seat.",
  mass: 38,
  examples: [
    [
      "Sun room",
      "Symmetric throw rolls and spindle back.",
      { ...ash, trim: 0xd6b979, fabric: 0xe9dfcd },
    ],
    [
      "Regency",
      "Three turned rails and a deep blue seat.",
      { ...walnut, turn: 1, spindles: 16, trim: 0xbc9048, fabric: 0x234362 },
    ],
    [
      "Guest",
      "Low unturned frame with one side rail.",
      { ...ebony, turn: 0, ends: 1, spindles: 6, roll: 0.06, fabric: 0x717e83 },
    ],
  ],
});
