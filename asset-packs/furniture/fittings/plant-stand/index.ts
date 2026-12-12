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
  ...studio([0.81, 1.19, 0.81]),
  ...turning,
  ...hardware,
  plates: count("Pot stations", 4, 2, 7),
  rotation: dial("Station angle (degrees)", 137, 58, 180, 1),
  diameter: dial("Pot plate diameter / width", 0.36, 0.21, 0.47),
  bottom: dial("Lowest tray / height", 0.29, 0.2, 0.42),
  reach: dial("Arm radius / width", 0.3, 0.2, 0.39),
  plinth: dial("Foot diameter / width", 0.57, 0.4, 0.82),
};
/** A stepped spiral of cantilevered pot plates climbs a turned central trunk over a circular weighted base. */
export class PlantStandBuilder extends FurnitureBuilder<typeof controls> {
  /** @param b - Material-blind workshop in right-handed metres. @param p - Checked physical controls. */
  override compose(b: Workshop, p: Inputs<typeof controls>) {
    const { width: w, height: h, depth: d } = p;
    const r = Math.min(w, d) * 0.049 * p.gauge,
      t = h * 0.025,
      cap = w * p.diameter;
    b.disc("base.foot", "wood", [0, t, 0], [w * p.plinth, 2 * t, d * p.plinth]);
    b.foot("base", [0, 0, 0]);
    b.rod("column.center", "wood", [0, t, 0], [0, h, 0], r, 1 - 0.46 * p.taper, p.turn);
    b.board("cap.top", "inset", [0, h, 0], [r * 2.6, t, r * 2.6]);
    for (let i = 0; i < p.plates; i++) {
      const a = (i * p.rotation * Math.PI) / 180,
        x = w * p.reach * Math.sin(a),
        z = d * p.reach * Math.cos(a),
        y = h * (p.bottom + ((0.95 - p.bottom) * i) / (p.plates - 1));
      b.rod("arm." + String(i), "metal", [0, y - t, 0], [x, y - t, z], r * 0.49);
      b.rod(
        "brace." + String(i),
        "metal",
        [0, y - h * 0.15, 0],
        [x * 0.91, y - t, z * 0.91],
        r * 0.26,
      );
      b.disc("tray." + String(i), "inset", [x, y, z], [cap, t * 1.45, cap]);
      b.disc("band." + String(i), "metal", [x, y, z], [cap * 1.014, t * 0.32, cap * 1.014], 1);
      b.mount("pot." + String(i), [x, y + t * 0.725, z]);
    }
  }
}
/** Demonstrations are ordinary editable controls. No recipe reads a title. */
export default register(new PlantStandBuilder(controls), {
  id: "plant-stand",
  name: "Plant stand",
  category: "Fittings",
  description:
    "A stepped spiral of cantilevered pot plates climbs a turned central trunk over a circular weighted base.",
  mass: 12,
  examples: [
    ["Conservatory", "Four spiral leaves with brass braces.", { ...walnut }],
    [
      "Ladder",
      "Six alternating shelves on a narrow frame.",
      { ...ebony, plates: 6, rotation: 180, height: 1.58, diameter: 0.29, metal: 0xb2bcba },
    ],
    [
      "Bay window",
      "Three broad low platforms.",
      { ...ash, plates: 3, rotation: 120, diameter: 0.43, height: 0.87 },
    ],
  ],
});
