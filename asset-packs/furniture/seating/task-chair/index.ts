import { FurnitureBuilder, register } from "../../catalog/provider";
import { ash, ebony, walnut, type Inputs } from "../../catalog/stock";
import { controls } from "./controls";
import { type Workshop, side, sides } from "../../catalog/workshop";

/** A telescoping column on a radial caster base supports a split lumbar pad and adjustable T arms. */
export class TaskChairBuilder extends FurnitureBuilder<typeof controls> {
  /** @param b - Material-blind workshop in right-handed metres. @param p - Checked physical controls. */
  override compose(b: Workshop, p: Inputs<typeof controls>) {
    const { width: w, height: h, depth: d } = p;
    const r = p.wheel,
      base = 2.4 * r,
      g = Math.min(w, d),
      // In the shortest / widest setting, the seat plate must clear the
      // tallest spoke throughout its sweep. The hub rises one radius above
      // the base and its bar has a further 0.92 r crest. Round up to 2 r.
      y = b.interactive ? Math.max(h * p.lift, base + 2 * r + 0.12 * g + 0.002) : h * p.lift;
    for (let i = 0; i < p.spokes; i++) {
      // A caster axle is tangential to the radial support. The wheel's lowest
      // point is at the floor in all three representations (8-fold sampling).
      const a = (i * 2 * Math.PI) / p.spokes,
        x = Math.cos(a) * p.radius * w,
        z = Math.sin(a) * p.radius * w;
      const e = Math.sin(a) * r * 0.58,
        f = Math.cos(a) * r * 0.58;
      b.rod(
        "wheel." + String(i),
        "wood",
        [x - e, r, z + f],
        [x + e, r, z - f],
        r,
        1,
        0,
        2,
        false,
        r,
        true,
      );
      b.rod("fork." + String(i), "metal", [x, r, z], [x, base, z], 0.52 * r);
      b.rod("spoke." + String(i), "metal", [0, base + r, 0], [x, base, z], r * 0.92, 0.62);
      b.foot("caster." + String(i), [x, 0, z]);
    }
    b.rod("piston.sleeve", "wood", [0, base, 0], [0, y * 0.69, 0], g * 0.064);
    // A sliding rod must retain overlap at both stops. Only the layered
    // rig may publish this motion: the swivel assembly rides on the rod.
    if (!b.layered) b.rod("piston.rod", "metal", [0, y * 0.66, 0], [0, y, 0], g * 0.043);
    // One centred swivel, not separate sliders on the cushion and back.
    // The cushion, brace and every installed accessory rotate together.
    // The gas strut and radial caster base do not turn.
    b.moving(
      {
        id: "swivel",
        ...(b.layered && { carrier: "piston.rod" }),
        path: ["seat", "bearing"],
        label: "Seat swivel",
        initial: 0.5,
        durationTicks: 72,
        motion: { kind: "hinge", pivot: [0, y, 0], axis: [0, 1, 0], radians: Math.PI },
      },
      () => {
        b.board("plate.mount", "inset", [0, y - g * 0.08, 0], [w * 0.61, g * 0.08, d * 0.55]);
        b.pad("seat.pad", "fabric", [0, y, 0], [w * 0.89, g * 0.14, d * 0.9]);
        const rear = -0.43 * d,
          top = p.head === 0 ? h : 0.86 * h;
        b.board("spine.brace", "wood", [0, (y + top) / 2, rear], [w * 0.2, top - y, d * 0.08]);
        b.pad(
          "back.pad",
          "fabric",
          [0, (y + top) / 2 + h * 0.06, rear + d * 0.07],
          [w * 0.8, top - y - h * 0.12, d * 0.12],
        );
        b.pad(
          "lumbar.pad",
          "trim",
          [0, y + h * 0.2, rear + d * 0.13],
          [w * 0.73, h * 0.115, d * p.lumbar],
        );
        if (p.head > 0) {
          b.rod(
            "headrest.link",
            "metal",
            [0, top - h * 0.04, rear],
            [0, h * 0.95, rear],
            g * 0.028,
          );
          b.pad(
            "headrest.pad",
            "trim",
            [0, h * 0.94, rear + d * 0.03],
            [w * Math.max(0.16, p.head), h * 0.12, d * 0.15],
          );
        }
        if (p.arms > 0)
          for (const s of sides) {
            const x = w * 0.49 * s,
              top = y + h * p.arms;
            b.rod("arm.support." + side(s), "metal", [x * 0.78, y, 0], [x, top, 0], g * 0.034);
            b.pad("arm.rest." + side(s), "wood", [x, top, 0], [w * 0.11, h * 0.04, d * 0.57]);
          }
      },
    );
    if (b.layered)
      b.moving(
        {
          id: "lift",
          path: ["seat", "piston"],
          label: "Seat height",
          initial: 0,
          durationTicks: 29,
          motion: { kind: "translate", delta: [0, y * 0.085, 0] },
        },
        () => {
          b.rod("piston.rod", "metal", [0, y * 0.565, 0], [0, y, 0], g * 0.043);
        },
      );
    b.mount("seat", [0, y + g * 0.07, 0]);
  }
}
/** Demonstrations are ordinary editable controls. No recipe reads a title. */
export default register(new TaskChairBuilder(controls), {
  id: "task-chair",
  name: "Task chair",
  category: "Seating",
  description:
    "A telescoping column on a radial caster base supports a split lumbar pad and adjustable T arms.",
  galleryMotion: true,
  mass: 16,
  examples: [
    [
      "Studio",
      "Five mobile feet, lumbar pad and headrest.",
      { ...ebony, fabric: 0x314555, trim: 0x587181, metal: 0x65717d },
    ],
    [
      "Clerk",
      "Armless, four-spoke and compact.",
      { ...walnut, fabric: 0x684835, trim: 0x977a59, spokes: 4, arms: 0, head: 0, height: 0.95 },
    ],
    [
      "Operator",
      "Wide base, tall lift and bright trim.",
      {
        ...ash,
        fabric: 0xb1bfc0,
        trim: 0x36666f,
        spokes: 6,
        radius: 0.57,
        lift: 0.48,
        head: 0.73,
        metal: 0xd0c6b5,
      },
    ],
  ],
});
