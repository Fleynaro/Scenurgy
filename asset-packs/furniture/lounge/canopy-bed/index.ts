import { FurnitureBuilder, register } from "../../catalog/provider";
import {
  studio,
  dial,
  count,
  textile,
  turning,
  hardware,
  ash,
  ebony,
  walnut,
  type Inputs,
} from "../../catalog/stock";
import { type Workshop, row, side, sides } from "../../catalog/workshop";
import { legs, bedFrame, bedding } from "../../catalog/joints";

/** Centimetre-stepped body envelope, independent finish channels and joinery ratios. */
const controls = {
  ...studio([1.74, 2.28, 2.2]),
  ...turning,
  ...textile,
  ...hardware,
  drape: dial("Curtain width / bed width", 0.16, 0, 0.32),
  folds: count("Pleats per corner", 5, 2, 9),
  roof: dial("Valance drop / height", 0.08, 0, 0.18),
  finial: dial("Finial height / height", 0.056, 0, 0.1, 0.002),
  deck: dial("Platform / height", 0.18, 0.15, 0.25),
  cover: dial("Cover length / depth", 0.62, 0, 0.7),
  pillows: count("Pillows", 2, 0, 4),
  panels: count("Tall head spindles", 9, 3, 15),
};
/** A corniced overhead frame stands on four lathe-turned columns with independent finials and gathered corner drapes. */
export class CanopyBedBuilder extends FurnitureBuilder<typeof controls> {
  /** @param b - Material-blind workshop in right-handed metres. @param p - Checked physical controls. */
  override compose(b: Workshop, p: Inputs<typeof controls>) {
    const { width: w, height: h, depth: d } = p;
    const t = Math.min(w, d) * 0.048,
      deck = h * p.deck,
      top = h * (1 - p.finial),
      x = (w - t) / 2,
      z = (d - t) / 2;
    legs(b, p, [2 * x, top, 2 * z], t * 0.54);
    bedFrame(b, { id: "tester", w, d, y: deck, t, slats: 13 });
    bedding(b, {
      id: "tester",
      w: w - 2 * t,
      d: d - 2 * t,
      y: deck,
      t: h * 0.09,
      pillows: p.pillows,
      blanket: p.cover,
      loft: 0.48,
    });
    b.board("headboard.rail", "inset", [0, h * 0.54, -z], [w, t, t]);
    row(p.panels, x - t, (a, i) => {
      b.rod(
        "spindle." + String(i),
        "wood",
        [a, deck - t, -z],
        [a, h * 0.54, -z],
        t * 0.22,
        0.82,
        p.turn,
      );
    });
    for (const s of sides) {
      b.board("cornice.end." + side(s), "inset", [0, top - t / 2, s * z], [w + t, t, t * 1.26]);
      b.board("cornice.side." + side(s), "wood", [s * x, top - t / 2, 0], [t, t, d]);
      if (p.roof > 0)
        b.board(
          "valance." + side(s),
          "trim",
          [0, top - t * 0.7 - (p.roof * h) / 2, s * z],
          [w, p.roof * h, t * 0.5],
        );
      for (const q of sides) {
        const id = side(s) + "." + side(q);
        if (p.finial > 0)
          b.rod(
            "finial." + id,
            "metal",
            [s * x, top, q * z],
            [s * x, h, q * z],
            t * 0.45,
            0.62,
            1,
            1,
          );
        // Alternate pleats shift fore/aft by a fraction of one pleat width.
        if (p.drape > 0) {
          const pitch = (w * p.drape) / p.folds;
          // These are short gathered panels, not a cloth simulation.
          // Each group slides on its own half of the end-rail; account
          // for the extra 0.06 pitch on the last pleat at the centre.
          const travel = x - w * p.drape - pitch * 0.06 - t * 0.04;
          const rail = q * (z + t * 0.65 + pitch * 0.34);
          if (b.interactive) {
            b.rod(
              "rail.drape." + id,
              "metal",
              [s * x, top - t / 2, rail],
              [0, top - t / 2, rail],
              t * 0.07,
            );
            b.rod(
              "bracket.drape." + id,
              "metal",
              [s * x, top - t / 2, q * z],
              [s * x, top - t / 2, rail],
              t * 0.081,
            );
          }
          b.moving(
            {
              id: "draw",
              path: ["curtain", id],
              label: (q > 0 ? "Foot" : "Head") + " curtain · " + side(s),
              initial: 0,
              durationTicks: 47,
              motion: { kind: "translate", delta: [-s * travel, 0, 0] },
            },
            () => {
              for (let i = 0; i < p.folds; i++) {
                b.board(
                  "curtain." + id + "." + String(i),
                  "trim",
                  [
                    s * (x - (i + 0.5) * pitch),
                    (top + deck) / 2,
                    b.interactive
                      ? rail + q * (i % 2) * pitch * 0.17
                      : q * (z + t * 0.32 + (i % 2) * pitch * 0.17),
                  ],
                  [pitch * 1.12, top - deck, pitch * 0.68],
                  [0, 0, 0],
                  2,
                  0.56,
                );
              }
            },
          );
        }
      }
    }
  }
}
/** Demonstrations are ordinary editable controls. No recipe reads a title. */
export default register(new CanopyBedBuilder(controls), {
  id: "canopy-bed",
  name: "Four-poster bed",
  category: "Lounge",
  description:
    "A corniced overhead frame stands on four lathe-turned columns with independent finials and gathered corner drapes.",
  galleryMotion: true,
  mass: 95,
  examples: [
    [
      "Manor",
      "Carved high screen and a pleated canopy.",
      { ...walnut, fabric: 0xe7d7ba, trim: 0x753746, turn: 0.76 },
    ],
    [
      "Bare frame",
      "Open light oak tester without cloth or finials.",
      { ...ash, drape: 0, roof: 0, finial: 0, turn: 0, taper: 0.02, panels: 5, height: 2.04 },
    ],
    [
      "Duchess",
      "Dark, tall and densely curtained.",
      {
        ...ebony,
        fabric: 0xeedfc8,
        trim: 0x3b6967,
        metal: 0xf0c576,
        drape: 0.26,
        roof: 0.12,
        folds: 8,
        finial: 0.08,
        turn: 1,
      },
    ],
  ],
});
