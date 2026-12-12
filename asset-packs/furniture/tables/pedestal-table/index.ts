import { FurnitureBuilder, register } from "../../catalog/provider";
import {
  studio,
  dial,
  count,
  turning,
  hardware,
  ash,
  ebony,
  walnut,
  type Inputs,
} from "../../catalog/stock";
import { type Workshop } from "../../catalog/workshop";

/** Centimetre-stepped body envelope, independent finish channels and joinery ratios. */
const controls = {
  ...studio([1.06, 0.76, 1.06]),
  ...turning,
  ...hardware,
  feet: count("Radial feet", 4, 3, 7),
  spread: dial("Foot circle / diameter", 0.75, 0.5, 0.94),
  step: dial("Base height / height", 0.16, 0.09, 0.24),
  slab: dial("Slab thickness / height", 0.065, 0.04, 0.11, 0.005),
  band: dial("Metal band height / thickness", 0.16, 0, 0.4),
  cap: dial("Capital diameter / top", 0.41, 0.22, 0.65),
};
/** An oval two-tier tabletop rises on a sculpted baluster above a radial set of slipper feet. */
export class PedestalTableBuilder extends FurnitureBuilder<typeof controls> {
  /** @param b - Material-blind workshop in right-handed metres. @param p - Checked physical controls. */
  override compose(b: Workshop, p: Inputs<typeof controls>) {
    const { width: w, height: h, depth: d } = p;
    const t = h * p.slab,
      y = h - t,
      r = Math.min(w, d) * 0.092 * p.gauge,
      k = h * p.step;
    b.disc("top.slab", "inset", [0, h - t / 2, 0], [w, t, d]);
    if (p.band > 0)
      b.disc("band.edge", "metal", [0, y + t * 0.32, 0], [w * 1.004, p.band * t, d * 1.004], 1);
    b.disc("capital.top", "wood", [0, y - t / 2, 0], [w * p.cap, t, d * p.cap]);
    b.rod(
      "column.main",
      "wood",
      [0, k * 0.55, 0],
      [0, y - t * 0.74, 0],
      r,
      1 - p.taper * 0.47,
      p.turn,
      2,
      true,
      r,
      true,
    );
    for (let i = 0; i < p.feet; i++) {
      const angle = (2 * Math.PI * i) / p.feet,
        x = (w * p.spread * Math.sin(angle)) / 2,
        z = (d * p.spread * Math.cos(angle)) / 2;
      b.rod(
        "spoke." + String(i),
        "wood",
        [0, k, 0],
        [x, k * 0.48, z],
        Math.min(k * 0.45, r * 0.45),
        0.69,
        p.turn,
      );
      b.board("foot." + String(i), "wood", [x, k * 0.24, z], [r * 0.94, k * 0.48, r * 0.94]);
      b.foot("toe." + String(i), [x, 0, z]);
    }
    b.mount("table", [0, h, 0]);
  }
}
/** Demonstrations are ordinary editable controls. No recipe reads a title. */
export default register(new PedestalTableBuilder(controls), {
  id: "pedestal-table",
  name: "Pedestal table",
  category: "Tables",
  description:
    "An oval two-tier tabletop rises on a sculpted baluster above a radial set of slipper feet.",
  mass: 19,
  examples: [
    ["Salon", "Decorative column with turned shoes and edge ring.", { ...walnut, turn: 0.91 }],
    [
      "Bistro",
      "Three feet with a plain black central stem.",
      { ...ebony, feet: 3, turn: 0, gauge: 0.7, width: 0.78, depth: 0.76, band: 0 },
    ],
    [
      "Reading room",
      "Low pedestal and oval, seven-foot base.",
      { ...ash, feet: 7, width: 1.32, depth: 0.93, step: 0.22, turn: 0.34 },
    ],
  ],
});
