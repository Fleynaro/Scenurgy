import { FurnitureBuilder, register } from "../../catalog/provider";
import { ash, ebony, walnut, type Inputs } from "../../catalog/stock";
import { controls } from "./controls";
import { type JointOperation, type Workshop, row, side, sides } from "../../catalog/workshop";

/** Corner casters, guard rails and a raised push handle support a stack of individually edged service trays. */
export class ServingTrolleyBuilder extends FurnitureBuilder<typeof controls> {
  /** @param b - Material-blind workshop in right-handed metres. @param p - Checked physical controls. */
  override compose(b: Workshop, p: Inputs<typeof controls>) {
    const { width: w, height: h, depth: d } = p;
    const x = w * 0.45,
      z = d * 0.42,
      r = p.wheel,
      R = p.tube,
      t = h * p.plank,
      g = h * p.rail,
      lo = 2.6 * r + t,
      hi = h - g - t;
    const rollers = new Map<string, readonly JointOperation[]>();
    for (const s of sides)
      for (const q of sides) {
        const id = side(s) + "." + side(q),
          X = s * x,
          Z = q * z;
        // Axles parallel to Z: every wheel is cut to a full radius at Y=0.
        b.rod(
          "wheel." + id,
          "wood",
          [X, r, Z - r * 0.27],
          [X, r, Z + r * 0.27],
          r,
          1,
          0,
          2,
          false,
          r,
          true,
        );
        b.rod("hub." + id, "metal", [X, r, Z - r * 0.34], [X, r, Z + r * 0.34], r * 0.37, 1, 0, 1);
        if (b.interactive) {
          // A conspicuous off-axis fastener rides on each outer face.
          const index = "hub.pin." + id;
          b.rod(
            index,
            "metal",
            [X + r * 0.68, r, Z + q * r * 0.25],
            [X + r * 0.68, r, Z + q * r * 0.32],
            r * 0.125,
          );
          const motion: JointOperation = {
            kind: "hinge",
            pivot: [X, r, Z],
            axis: [0, 0, 1],
            radians: -Math.PI * 2,
          };
          for (const part of ["wheel." + id, "hub." + id, index]) rollers.set(part, [motion]);
        }
        b.rod("post." + id, "metal", [X, r, Z], [X, h, Z], R);
        b.foot(id, [X, 0, Z]);
      }
    row(p.tiers, (hi - lo) / 2, (a, i) => {
      const y = (lo + hi) / 2 + a;
      b.board("tray." + String(i), "inset", [0, y, 0], [w, t, d]);
      for (const s of sides) {
        b.rod(
          "guard." + String(i) + "." + side(s),
          "metal",
          [-x, y + g, s * z],
          [x, y + g, s * z],
          R * 0.61,
        );
        b.rod(
          "guard.end." + String(i) + "." + side(s),
          "metal",
          [s * x, y + g, -z],
          [s * x, y + g, z],
          R * 0.61,
        );
      }
      b.mount("tray." + String(i), [0, y + t / 2, 0]);
    });
    if (b.interactive) {
      // The arms fold around an outboard transverse pin. Put the axis two
      // shaft radii beyond the tray edge, so even the thicker hand grip
      // (1.33 R) clears the rim at the parked end of the sweep.
      const offset = w / 2 - x + 2 * R,
        reach = Math.max(w * p.grip, offset + 3 * R),
        pinX = -x - offset,
        pinY = h + (g * offset) / reach;
      for (const s of sides) {
        const name = side(s);
        b.rod("bracket.handle." + name, "metal", [-x, h, s * z], [pinX, pinY, s * z], R);
        b.rod(
          "pivot.handle." + name,
          "wood",
          [pinX, pinY, s * z - 1.45 * R],
          [pinX, pinY, s * z + 1.45 * R],
          R * 1.28,
          1,
          0,
          1,
        );
      }
      // Angle from the upward-sloping deployed handle to vertical down.
      // No wheels move: this is the grip joint, not transport simulation.
      b.moving(
        {
          id: "fold",
          path: ["handle"],
          label: "Fold push handle",
          initial: 0,
          durationTicks: 38,
          motion: {
            kind: "hinge",
            pivot: [pinX, pinY, 0],
            axis: [0, 0, 1],
            radians: Math.PI / 2 + Math.atan2(g, reach),
          },
        },
        () => {
          for (const s of sides)
            b.rail(
              "handle." + side(s),
              "metal",
              [pinX, pinY, s * z],
              [-x - reach, h + g, s * z],
              2 * R,
              2 * R,
            );
          b.rod("grip.bar", "wood", [-x - reach, h + g, -z], [-x - reach, h + g, z], R * 1.33);
        },
      );
      b.drive(
        {
          id: "roll",
          path: ["wheel"],
          label: "Wheel rotation",
          initial: 0,
          durationTicks: 60,
          endpointLabels: ["0°", "360°"],
        },
        rollers,
      );
      return;
    }
    for (const s of sides)
      b.rod("handle." + side(s), "metal", [-x, h, s * z], [-x - w * p.grip, h + g, s * z], R);
    b.rod("grip.bar", "wood", [-x - w * p.grip, h + g, -z], [-x - w * p.grip, h + g, z], R * 1.33);
  }
}
/** Demonstrations are ordinary editable controls. No recipe reads a title. */
export default register(new ServingTrolleyBuilder(controls), {
  id: "serving-trolley",
  name: "Serving trolley",
  category: "Fittings",
  description:
    "Corner casters, guard rails and a raised push handle support a stack of individually edged service trays.",
  galleryMotion: true,
  mass: 15,
  examples: [
    ["Tea", "Two wood trays with brass rails.", { ...walnut }],
    [
      "Hotel",
      "Silver rack and three dark shelves.",
      { ...ebony, tiers: 3, metal: 0xc5c6c5, wheel: 0.059, height: 1.02 },
    ],
    [
      "Workshop",
      "Plain wood trays on extra-wide dark casters.",
      { ...ash, tiers: 4, wheel: 0.065, rail: 0.04, metal: 0x303437 },
    ],
  ],
});
