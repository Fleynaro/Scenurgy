import { FurnitureBuilder, register } from "../../catalog/provider";
import {
  studio,
  dial,
  count,
  turning,
  hardware,
  ash,
  oak,
  walnut,
  type Inputs,
} from "../../catalog/stock";
import { type Workshop, row, side, sides } from "../../catalog/workshop";
import { legs } from "../../catalog/joints";
import { add, euler, rotate } from "../../catalog/mesh";

/** Angle stop designed into the physical rear hinge. */
const lidLimit = 105;

/** Centimetre-stepped body envelope, independent finish channels and joinery ratios. */
const controls = {
  ...studio([1.26, 0.6, 0.58]),
  ...hardware,
  ...turning,
  opening: dial("Lid angle (degrees)", 34, 0, lidLimit, 1),
  bands: count("Metal straps", 3, 0, 6),
  foot: dial("Foot height / height", 0.16, 0.08, 0.26),
  planks: count("Front planks", 4, 2, 8),
  stock: dial("Panel thickness (m)", 0.034, 0.018, 0.044, 0.002),
  grip: dial("Pull length / depth", 0.31, 0.18, 0.56),
};
/** A full-length hinged lid opens over an empty blanket well with metal straps, hinges and paired end pulls. */
export class LinenChestBuilder extends FurnitureBuilder<typeof controls> {
  /** @param b - Material-blind workshop in right-handed metres. @param p - Checked physical controls. */
  override compose(b: Workshop, p: Inputs<typeof controls>) {
    const { width: w, height: h, depth: d } = p;
    const t = p.stock,
      y = h * p.foot,
      k = h - t,
      a = (p.opening * Math.PI) / 180;
    legs(b, p, [w * 0.87, y, d * 0.78], t * 1.22);
    b.board("bottom.well", "wood", [0, y + t / 2, 0], [w, t, d]);
    b.board("back.panel", "wood", [0, (k + y) / 2, -(d - t) / 2], [w, k - y, t]);
    for (const s of sides) {
      const X = (s * (w - t)) / 2,
        id = side(s),
        Y = y + (k - y) * 0.64;
      b.board("cheek." + id, "wood", [X, (k + y) / 2, 0], [t, k - y, d - t]);
      for (const q of sides)
        b.rod(
          "boss." + id + "." + side(q),
          "metal",
          [X, Y, (q * d * p.grip) / 2],
          [X + s * t * 1.8, Y, (q * d * p.grip) / 2],
          t * 0.24,
        );
      b.rod(
        "handle." + id,
        "metal",
        [X + s * t * 1.8, Y, (-p.grip * d) / 2],
        [X + s * t * 1.8, Y, (p.grip * d) / 2],
        t * 0.31,
      );
      b.rod("hinge." + id, "metal", [s * w * 0.29, k, -d / 2], [s * w * 0.4, k, -d / 2], t * 0.46);
    }
    const pitch = (k - y) / p.planks;
    for (let i = 0; i < p.planks; i++)
      b.board(
        "plank." + String(i),
        "inset",
        [0, y + (i + 0.5) * pitch, (d - t) / 2],
        [w, pitch * 0.98, t],
      );
    // Positive lid angle lifts the front edge about the rear hinge line.
    const centre = (X: number, Y: number) =>
      add([X, k, -d / 2], rotate(euler([-a, 0, 0]), [0, Y, d / 2]));
    const lid = {
      id: "lift",
      label: "Chest lid",
      path: ["lid"],
      initial: p.opening / lidLimit,
      durationTicks: 55,
      motion: {
        kind: "hinge",
        pivot: [0, k, -d / 2],
        axis: [1, 0, 0],
        radians: (-lidLimit * Math.PI) / 180,
      },
      // The front straps and hinge barrels are riveted to the fixed case.
      fixed: Array.from({ length: p.bands }, (_, i) => "band.front." + String(i)),
    } as const;
    b.moving(lid, () => {
      b.board("lid.panel", "inset", centre(0, t / 2), [w + t, t, d + t], [-a, 0, 0]);
      row(p.bands, w * 0.4, (x, i) => {
        b.board(
          "band.top." + String(i),
          "metal",
          centre(x, t),
          [t, t * 0.21, d + t],
          [-a, 0, 0],
          1,
        );
        b.board(
          "band.front." + String(i),
          "metal",
          [x, (y + k) / 2, d / 2],
          [t, k - y, t * 0.22],
          [0, 0, 0],
          1,
        );
      });
    });
    b.mount("well", [0, y + t, 0]);
  }
}
/** Demonstrations are ordinary editable controls. No recipe reads a title. */
export default register(new LinenChestBuilder(controls), {
  id: "linen-chest",
  name: "Linen chest",
  category: "Storage",
  description:
    "A full-length hinged lid opens over an empty blanket well with metal straps, hinges and paired end pulls.",
  galleryMotion: true,
  mass: 31,
  examples: [
    ["Hope chest", "Hand-fitted lid and brass straps.", { ...walnut }],
    [
      "Dowry",
      "Dark bronze-strapped closed strongbox.",
      { ...oak, metal: 0x594e42, opening: 0, bands: 5, turn: 0.91, planks: 6 },
    ],
    [
      "Blankets",
      "An open painted chest with a plain lid.",
      { ...ash, opening: 88, bands: 0, turn: 0, planks: 3 },
    ],
  ],
});
