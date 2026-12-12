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
import { legs, couch } from "../../catalog/joints";

/** Centimetre-stepped body envelope, independent finish channels and joinery ratios. */
const controls = {
  ...studio([2.74, 0.87, 0.96]),
  ...textile,
  ...turning,
  seats: count("Front bays", 3, 2, 5),
  sideRun: count("Return bays", 2, 1, 3),
  end: dial("Return end: left 0, right 1", 1, 0, 1, 1),
  overhang: dial("Return length / depth", 1.35, 0.65, 2.3),
  arm: dial("Arm width / width", 0.065, 0.04, 0.1, 0.005),
  piping: dial("Cushion gap / width", 0.02, 0.005, 0.055, 0.005),
  loft: dial("Cushion rounding", 0.24, 0.09, 0.42),
  rise: dial("Seat height / height", 0.52, 0.42, 0.58),
};
/** A modular return extends the selected sofa end into a second run of seats on its own plinth. */
export class SectionalBuilder extends FurnitureBuilder<typeof controls> {
  /** @param b - Material-blind workshop in right-handed metres. @param p - Checked physical controls. */
  override compose(b: Workshop, p: Inputs<typeof controls>) {
    const { width: w, height: h, depth: d } = p;
    const s = p.end === 1 ? 1 : -1,
      arm = w * p.arm,
      y = h * p.rise,
      f = h * 0.1,
      t = h * 0.135;
    legs(b, p, [w * 0.88, f, d * 0.79], h * 0.047);
    couch(b, {
      n: p.seats,
      w,
      d,
      h,
      arm,
      feet: f,
      seat: y,
      loft: p.loft,
      back: d * 0.2,
      gap: p.piping,
      buttons: 0,
    });
    for (const a of sides)
      b.pad("arm." + side(a), "fabric", [(a * (w - arm)) / 2, h * 0.49, 0], [arm, h * 0.42, d]);
    // Return top aligns with the main seat plane, regardless of the bay count.
    const span = (w - 2 * arm) / p.seats + arm,
      run = p.overhang * d,
      x = (s * (w - span)) / 2,
      z = (d + run) / 2;
    legs(b, p, [span * 0.7, f, run * 0.82], h * 0.047, 0, "wood", [x, 0, z], "return");
    b.board("rail.return", "inset", [x, f + h * 0.03, z], [span * 0.96, h * 0.066, run]);
    b.pad(
      "base.return",
      "fabric",
      [x, (f + y - t) / 2, z],
      [span, y - t - f, run],
      [0, 0, 0],
      0.12,
    );
    b.pad("back.return", "fabric", [(s * (w - arm)) / 2, h * 0.5, z], [arm, h * 0.44, run]);
    const pitch = run / p.sideRun;
    row(p.sideRun, (run - pitch) / 2, (a, i) => {
      b.pad(
        "seat.return." + String(i),
        "fabric",
        [x - (s * arm) / 2, y - t / 2, z + a],
        [span - arm, t, pitch * (1 - p.piping)],
        [0, 0, 0],
        p.loft,
      );
      b.mount("return." + String(i), [x - (s * arm) / 2, y, z + a]);
    });
  }
}
/** Demonstrations are ordinary editable controls. No recipe reads a title. */
export default register(new SectionalBuilder(controls), {
  id: "sectional",
  name: "Corner sectional",
  category: "Lounge",
  description:
    "A modular return extends the selected sofa end into a second run of seats on its own plinth.",
  mass: 79,
  examples: [
    [
      "Corner suite",
      "Right-hand return with twin seats.",
      { ...ebony, fabric: 0x637588, trim: 0xd4ac6c },
    ],
    [
      "Left chaise",
      "Low, broad and reversed with one return cushion.",
      {
        ...ash,
        fabric: 0x98714f,
        trim: 0xe3d0bd,
        end: 0,
        sideRun: 1,
        overhang: 0.88,
        seats: 2,
        width: 2.4,
      },
    ],
    [
      "Lounge hall",
      "Deep return and four front modules.",
      {
        ...walnut,
        fabric: 0x375d40,
        trim: 0xe4d2b0,
        sideRun: 3,
        overhang: 1.93,
        seats: 4,
        width: 3.31,
      },
    ],
  ],
});
