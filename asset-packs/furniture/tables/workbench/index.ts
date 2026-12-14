import { FurnitureBuilder, register } from "../../catalog/provider";
import { studio, dial, count, hardware, ash, oak, type Inputs } from "../../catalog/stock";
import { type JointOperation, type Workshop, row, side, sides } from "../../catalog/workshop";
import { planks } from "../../catalog/joints";

/** Centimetre-stepped body envelope, independent finish channels and joinery ratios. */
const controls = {
  ...studio([1.86, 0.91, 0.78]),
  ...hardware,
  vice: dial("Vise gap / depth", 0.1, 0, 0.32),
  widthJaw: dial("Jaw length / width", 0.21, 0.15, 0.39),
  pegs: count("Bench dogs", 5, 0, 10),
  stock: dial("Post thickness / depth", 0.14, 0.09, 0.18),
  slab: dial("Slab thickness / height", 0.11, 0.07, 0.17),
  rack: count("Lower shelf planks", 4, 0, 7),
  heightRack: dial("Stretcher / height", 0.24, 0.16, 0.33),
};
/** Dog pegs, a front vise with a sliding crossbar, massive posts and under-rails define a carpenter's bench. */
export class WorkbenchBuilder extends FurnitureBuilder<typeof controls> {
  /** @param b - Material-blind workshop in right-handed metres. @param p - Checked physical controls. */
  override compose(b: Workshop, p: Inputs<typeof controls>) {
    const { width: w, height: h, depth: d } = p;
    const t = h * p.slab,
      g = d * p.stock,
      a = w * 0.38,
      z = d * 0.32,
      rack = h * p.heightRack;
    b.board("top.block", "inset", [0, h - t / 2, 0], [w, t, d]);
    for (const s of sides) {
      b.board("rail." + side(s), "wood", [s * a, rack, 0], [g, g * 0.8, z * 2 + g]);
      for (const q of sides) {
        const id = side(s) + "." + side(q);
        b.board("post." + id, "wood", [s * a, (h - t) / 2, q * z], [g, h - t, g]);
        b.foot(id, [s * a, 0, q * z]);
      }
    }
    b.board("stretcher.beam", "wood", [0, rack, 0], [2 * a, g * 0.9, g]);
    if (p.rack > 0)
      planks(b, {
        prefix: "rack",
        w: 2 * a + g,
        d: 2 * z - g,
        n: p.rack,
        gap: 0.06,
        y: rack + g * 0.59,
        t: g * 0.33,
      });
    row(p.pegs, w * 0.39, (x, i) => {
      b.rod(
        "dog." + String(i),
        "metal",
        [x, h - t * 0.16, -d * 0.31],
        [x, h + t * 0.16, -d * 0.31],
        g * 0.14,
        1,
        0,
        1,
      );
    });
    // Both guide pins extend with the jaw. The screw always traverses the gap.
    const x = -w * 0.26,
      D = d * (0.5 + p.vice),
      span = p.widthJaw * w,
      y = h - t * 0.71;
    // The handle winds with the lead screw; the guide pins and wooden
    // jaw only translate. Keep sufficient unseen guide stock *inside* the
    // bench at full extension instead of stretching the visible steel.
    const stroke: JointOperation = { kind: "translate", delta: [0, 0, d * 0.32] };
    const turn: JointOperation = {
      kind: "hinge",
      axis: [0, 0, 1],
      pivot: [x, y, D],
      radians: Math.PI * 12,
    };
    const motion = new Map<string, readonly JointOperation[]>([
      ["jaw.vise", [stroke]],
      ["screw.vise", [turn, stroke]],
      ["handle.vise", [turn, stroke]],
      ...sides.map((s) => ["guide." + side(s), [stroke]] as const),
    ]);
    b.moving(
      {
        id: "gap",
        path: ["jaw"],
        label: "Vise opening",
        initial: p.vice / 0.32,
        durationTicks: 96,
        motion,
      },
      () => {
        b.board("jaw.vise", "wood", [x, y, D + t * 0.34], [span, t * 1.42, t * 0.68]);
        for (const s of sides)
          b.rod(
            "guide." + side(s),
            "metal",
            [x + s * span * 0.31, y, b.interactive ? D - d * 0.36 : d * 0.46],
            [x + s * span * 0.31, y, D + t * 0.73],
            t * 0.095,
          );
        b.rod(
          "screw.vise",
          "metal",
          [x, y, b.interactive ? D - d * 0.39 : d * 0.43],
          [x, y, D + t * 1.38],
          t * 0.22,
        );
        b.rod(
          "handle.vise",
          "inset",
          [x, y - t * 1.25, D + t * 1.08],
          [x, y + t * 0.42, D + t * 1.08],
          t * 0.097,
          1,
          0.62,
        );
      },
    );
    b.mount("work", [0, h, 0]);
  }
}
/** Demonstrations are ordinary editable controls. No recipe reads a title. */
export default register(new WorkbenchBuilder(controls), {
  id: "workbench",
  name: "Joiner's workbench",
  category: "Tables",
  description:
    "Dog pegs, a front vise with a sliding crossbar, massive posts and under-rails define a carpenter's bench.",
  galleryMotion: true,
  mass: 74,
  examples: [
    ["Carpenter", "Five dogs and a sliding front vise.", { ...oak, metal: 0x4b5056 }],
    [
      "Cabinetmaker",
      "Broad maple jaw, exposed screw and long rack.",
      { ...ash, vice: 0.28, widthJaw: 0.36, pegs: 9, rack: 7 },
    ],
    [
      "Cooper",
      "Tall weathered slab and open floor clearance.",
      { wood: 0x68432d, inset: 0x8a5e3f, wear: 0.79, rack: 0, pegs: 2, vice: 0, slab: 0.16 },
    ],
  ],
});
