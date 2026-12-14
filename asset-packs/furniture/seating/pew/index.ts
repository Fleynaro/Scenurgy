import { FurnitureBuilder, register } from "../../catalog/provider";
import {
  studio,
  dial,
  count,
  textile,
  hardware,
  ash,
  oak,
  walnut,
  type Inputs,
} from "../../catalog/stock";
import { type Workshop, row, side, sides } from "../../catalog/workshop";

/** Centimetre-stepped body envelope, independent finish channels and joinery ratios. */
const controls = {
  ...studio([1.95, 1.04, 0.54]),
  ...textile,
  ...hardware,
  panels: count("Back panels", 5, 2, 9),
  seat: dial("Seat / height", 0.45, 0.36, 0.55),
  post: dial("End thickness / depth", 0.1, 0.06, 0.16),
  kneel: dial("Kneeler projection / depth", 0.35, 0, 0.65),
  crest: dial("Crest thickness / height", 0.065, 0.03, 0.11, 0.005),
  cushion: dial("Pad height / height", 0.035, 0, 0.09, 0.005),
};
/** A long communal bench with enclosed end standards, panelled back, head rail and kneeling board. */
export class PewBuilder extends FurnitureBuilder<typeof controls> {
  /** @param b - Material-blind workshop in right-handed metres. @param p - Checked physical controls. */
  override compose(b: Workshop, p: Inputs<typeof controls>) {
    const { width: w, height: h, depth: d } = p;
    const t = d * p.post,
      y = p.seat * h,
      x = w / 2 - t / 2,
      z = -d * 0.38,
      c = p.crest * h;
    for (const s of sides) {
      const at = s * x,
        id = side(s);
      b.board("standard." + id, "wood", [at, h * 0.36, 0], [t, h * 0.72, d]);
      b.board("arm." + id, "inset", [at, h * 0.73, 0], [t * 1.45, h * 0.055, d * 1.04]);
      b.rod(
        "badge." + id,
        "metal",
        [at, h * 0.55, d * 0.47],
        [at, h * 0.55, d * 0.52],
        t * 0.34,
        1,
        0,
        0,
      );
      b.foot(id, [at, 0, 0]);
    }
    b.board("seat.bench", "inset", [0, y - h * 0.025, 0], [2 * x, h * 0.05, d * 0.88]);
    b.board("back.panel", "wood", [0, (h + y) / 2, z], [2 * x, h - y, t]);
    b.board("crest.rail", "inset", [0, h - c / 2, z], [w, c, 1.6 * t]);
    const pitch = (w - 2 * t) / p.panels;
    row(p.panels, (w - 2 * t - pitch) / 2, (a, i) => {
      b.board(
        "panel." + String(i),
        "inset",
        [a, (y + h - c) / 2, z + t * 0.52],
        [pitch * 0.91, (h - c - y) * 0.81, t * 0.14],
        [0, 0, 0],
        1,
      );
    });
    if (p.cushion > 0)
      b.pad(
        "seat.pad",
        "fabric",
        [0, y + (p.cushion * h) / 2, t / 2],
        [w - 2 * t, p.cushion * h, d * 0.72],
      );
    if (p.kneel > 0) {
      // Project a fixed bearing far enough beyond the standards that the
      // cushioned side of the pad clears them even when folded upright.
      const pin = d * 0.5 + h * 0.088;
      const k = b.interactive ? pin + p.kneel * d : d * (0.5 + p.kneel);
      if (b.interactive)
        for (const s of sides)
          b.board(
            "bracket.anchor." + side(s),
            "wood",
            [s * x, h * 0.09, d * 0.5],
            [t, h * 0.06, 2 * (pin - d * 0.5) + t * 0.3],
          );
      b.moving(
        {
          id: "fold",
          path: ["kneeler"],
          label: "Fold kneeler",
          initial: 0,
          durationTicks: 46,
          motion: {
            kind: "hinge",
            pivot: [0, h * 0.09, pin],
            axis: [1, 0, 0],
            radians: -Math.PI / 2,
          },
        },
        () => {
          for (const s of sides)
            b.board(
              "bracket." + side(s),
              "wood",
              [s * x, h * 0.09, b.interactive ? (k + pin) / 2 : k / 2],
              [t, h * 0.06, b.interactive ? k - pin : k],
            );
          b.pad("kneeler.pad", "trim", [0, h * 0.14, k], [w, h * 0.065, p.kneel * d]);
        },
      );
    }
    b.mount("seat", [0, y + p.cushion * h, 0]);
  }
}
/** Demonstrations are ordinary editable controls. No recipe reads a title. */
export default register(new PewBuilder(controls), {
  id: "pew",
  name: "Pew",
  category: "Seating",
  description:
    "A long communal bench with enclosed end standards, panelled back, head rail and kneeling board.",
  galleryMotion: true,
  mass: 40,
  examples: [
    ["Choir", "Panelled oak back and kneeler.", { ...oak, fabric: 0x863437, trim: 0x7a2835 }],
    [
      "Abbey",
      "Bare wide seat and tall dark crest.",
      { ...walnut, cushion: 0, kneel: 0, panels: 3, width: 2.5, crest: 0.1 },
    ],
    [
      "Chapel",
      "Light timber with closely spaced bays.",
      { ...ash, panels: 8, height: 0.93, fabric: 0x374376, cushion: 0.07 },
    ],
  ],
});
