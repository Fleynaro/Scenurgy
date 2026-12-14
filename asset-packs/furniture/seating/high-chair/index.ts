import { FurnitureBuilder, register } from "../../catalog/provider";
import { studio, dial, count, textile, turning, ash, oak, type Inputs } from "../../catalog/stock";
import { type Workshop, side, sides } from "../../catalog/workshop";
import { legs, arch, arms } from "../../catalog/joints";

/** Centimetre-stepped body envelope, independent finish channels and joinery ratios. */
const controls = {
  ...studio([0.51, 1.03, 0.58]),
  ...turning,
  ...textile,
  spread: dial("Leg spread / rise", 0.16, 0.08, 0.25),
  lift: dial("Seat height / height", 0.6, 0.51, 0.67),
  tray: dial("Tray depth / depth", 0.52, 0.35, 0.69),
  lip: dial("Tray edge height (m)", 0.022, 0.01, 0.04, 0.002),
  step: dial("Footboard / seat height", 0.54, 0.38, 0.74),
  uprights: count("Back rods", 5, 3, 8),
};
/** A splayed raised seat integrates a wraparound feeding tray, safety post, footboard and back. */
export class HighChairBuilder extends FurnitureBuilder<typeof controls> {
  /** @param b - Material-blind workshop in right-handed metres. @param p - Checked physical controls. */
  override compose(b: Workshop, p: Inputs<typeof controls>) {
    const { width: w, height: h, depth: d } = p;
    const y = h * p.lift,
      r = Math.min(w, d) * 0.041,
      f = w * 0.72,
      g = d * 0.53,
      bench = y * p.step;
    legs(b, p, [f, y, g], r, p.spread);
    b.board("seat.base", "wood", [0, y, 0], [w, h * 0.04, d * 0.7]);
    b.pad("seat.pad", "trim", [0, y + h * 0.038, 0], [w * 0.84, h * 0.04, d * 0.59]);
    arch(b, {
      width: f,
      seat: y,
      height: h,
      rise: h * 0.055,
      lean: 0.1,
      z: -d * 0.29,
      n: p.uprights,
      radius: r * 0.6,
      turn: p.turn,
    });
    const tray = y + 0.175 * h,
      z = d * 0.32;
    arms(b, { x: f / 2, z: 0, span: d * 0.6, bottom: y, top: tray - r, radius: r, turn: p.turn });
    b.rod("brace.safety", "fabric", [0, y, d * 0.25], [0, tray, d * 0.25], r * 1.2);
    // Even at minimum depth the rear edge keeps purchase on the safety
    // post (0.25d) and both fixed arms. This is a slide, not a detachment.
    b.moving(
      {
        id: "slide",
        path: ["tray"],
        label: "Tray reach",
        initial: 0,
        durationTicks: 19,
        motion: { kind: "translate", delta: [0, 0, d * (p.tray * 0.5 - 0.095)] },
      },
      () => {
        b.board(
          "tray.panel",
          "inset",
          [0, tray, z],
          [w * 1.08, 0.028, d * p.tray],
          [0, 0, 0],
          2,
          0.29,
        );
        for (const sign of sides) {
          b.board(
            "rim." + side(sign),
            "wood",
            [sign * w * 0.48, tray + 0.013 + p.lip / 2, z],
            [w * 0.035, p.lip, d * p.tray * 0.79],
            [0, 0, 0],
            1,
          );
        }
      },
    );
    const footZ = g / 2 + p.spread * (y - bench);
    b.board(
      "footboard.step",
      "inset",
      [0, bench, footZ],
      [f + 2 * p.spread * (y - bench) + 2 * r, r, d * 0.23],
    );
    b.mount("tray", [0, tray + 0.014, z]);
  }
}
/** Demonstrations are ordinary editable controls. No recipe reads a title. */
export default register(new HighChairBuilder(controls), {
  id: "high-chair",
  name: "High chair",
  category: "Seating",
  description:
    "A splayed raised seat integrates a wraparound feeding tray, safety post, footboard and back.",
  galleryMotion: true,
  mass: 9,
  examples: [
    ["Nursery", "Broad lip, padded seat and centre brace.", { ...ash }],
    [
      "Farmhouse",
      "Fine back rods with a high step.",
      { ...oak, turn: 0.8, step: 0.69, uprights: 8, spread: 0.22, trim: 0xe4bc77 },
    ],
    [
      "Painted",
      "Three uprights and a deeper spill tray.",
      { wood: 0xece2ce, inset: 0x64928f, trim: 0x9ca3b1, turn: 0, tray: 0.65, uprights: 3 },
    ],
  ],
});
