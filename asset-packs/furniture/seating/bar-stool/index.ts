import { FurnitureBuilder, register } from "../../catalog/provider";
import {
  studio,
  dial,
  count,
  textile,
  turning,
  hardware,
  oak,
  ebony,
  type Inputs,
  type V,
} from "../../catalog/stock";
import { type Workshop } from "../../catalog/workshop";

/** Centimetre-stepped body envelope, independent finish channels and joinery ratios. */
const controls = {
  ...studio([0.44, 0.8, 0.44]),
  ...textile,
  ...hardware,
  ...turning,
  base: dial("Plinth diameter / width", 0.9, 0.6, 1.18),
  hoop: dial("Hoop diameter / width", 0.82, 0.64, 1.05),
  step: dial("Hoop height / height", 0.32, 0.2, 0.58),
  thickness: dial("Cushion height / height", 0.085, 0.04, 0.16, 0.005),
  braces: count("Spokes", 3, 2, 6),
};
/** A raised round seat, turned central pedestal, continuous foot hoop and dished plinth. */
export class BarStoolBuilder extends FurnitureBuilder<typeof controls> {
  /** @param b - Material-blind workshop in right-handed metres. @param p - Checked physical controls. */
  override compose(b: Workshop, p: Inputs<typeof controls>) {
    const { width: w, height: h, depth: d } = p;
    const r = Math.min(w, d),
      y = h * (1 - p.thickness),
      z = h * p.step,
      ring = (w * p.hoop) / 2;
    b.disc("plinth.lower", "metal", [0, h * 0.012, 0], [w * p.base, h * 0.024, w * p.base]);
    b.rod(
      "plinth.bell",
      "wood",
      [0, h * 0.02, 0],
      [0, h * 0.09, 0],
      w * p.base * 0.45,
      0.31,
      0,
      2,
      true,
      w * p.base * 0.45,
      true,
    );
    b.rod(
      "column.stem",
      "wood",
      [0, h * 0.07, 0],
      [0, y, 0],
      r * p.gauge * 0.125,
      1 - p.taper * 0.4,
      p.turn,
    );
    // A closed 16-segment hoop gives a footrest around the full circumference.
    const arc = (t: number): V => [
      ring * Math.sin(2 * Math.PI * t),
      z,
      ring * Math.cos(2 * Math.PI * t),
    ];
    b.bend(
      "rail.hoop",
      "metal",
      Array.from({ length: 17 }, (_, i) => arc(i / 16)),
      r * 0.029,
    );
    for (let i = 0; i < p.braces; i++)
      b.rod("spoke." + String(i), "metal", [0, z, 0], arc(i / p.braces), r * 0.021);
    // Only the pan turns. The square mounting plate beneath the seat is
    // an orientation cue even when width and depth happen to match.
    b.moving(
      {
        id: "swivel",
        path: ["seat"],
        label: "Seat swivel",
        initial: 0.5,
        durationTicks: 65,
        endpointLabels: ["−90°", "+90°"],
        motion: { kind: "hinge", pivot: [0, y, 0], axis: [0, 1, 0], radians: Math.PI },
      },
      () => {
        b.board("plate.mount", "wood", [0, y - h * 0.055, 0], [w * 0.44, h * 0.024, d * 0.44]);
        b.disc("seat.pan", "inset", [0, y - h * 0.023, 0], [w * 0.98, h * 0.05, d * 0.98]);
        b.disc("seat.upholstery", "fabric", [0, (y + h) / 2, 0], [w, h - y, d]);
        b.disc(
          "welt.seat",
          "trim",
          [0, y + (h - y) * 0.19, 0],
          [w * 1.012, (h - y) * 0.09, d * 1.012],
          1,
        );
      },
    );
    b.foot("base", [0, 0, 0]);
    b.mount("seat", [0, h, 0]);
  }
}
/** Demonstrations are ordinary editable controls. No recipe reads a title. */
export default register(new BarStoolBuilder(controls), {
  id: "bar-stool",
  name: "Bar stool",
  category: "Seating",
  description:
    "A raised round seat, turned central pedestal, continuous foot hoop and dished plinth.",
  galleryMotion: true,
  mass: 9,
  examples: [
    [
      "Cafe",
      "Upholstered perch and brass footrest.",
      { fabric: 0x772e31, wood: 0x402322, turn: 0.77 },
    ],
    [
      "Counter",
      "Short polished stem and massive base.",
      { ...ebony, turn: 0, taper: 0.1, height: 0.65, metal: 0xbbc4c5, braces: 4 },
    ],
    [
      "Saloon",
      "High leather-coloured saddle on turned timber.",
      { ...oak, turn: 1, height: 0.92, fabric: 0xa6724c, braces: 6, step: 0.44 },
    ],
  ],
});
