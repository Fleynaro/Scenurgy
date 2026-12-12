import { FurnitureBuilder, register } from "../../catalog/provider";
import {
  studio,
  dial,
  tint,
  turning,
  hardware,
  ash,
  ebony,
  walnut,
  type Inputs,
} from "../../catalog/stock";
import { type Workshop, side, sides } from "../../catalog/workshop";
import { framedMirror } from "../../catalog/joints";

/** Centimetre-stepped body envelope, independent finish channels and joinery ratios. */
const controls = {
  ...studio([0.68, 1.75, 0.52]),
  ...hardware,
  ...turning,
  glass: tint("Silvered glass", 0xbad3d8),
  widthFrame: dial("Frame stock / width", 0.056, 0.03, 0.11, 0.002),
  bottom: dial("Mirror clearance / height", 0.16, 0.1, 0.28),
  shaft: dial("Pivot elevation / height", 0.62, 0.4, 0.79),
  finial: dial("Finial height / height", 0.062, 0, 0.11, 0.002),
  bar: dial("Stretcher / height", 0.09, 0.06, 0.14),
};
/** A freestanding full-length mirror sits between turned pivot posts carried on long transverse shoes. */
export class ChevalMirrorBuilder extends FurnitureBuilder<typeof controls> {
  /** @param b - Material-blind workshop in right-handed metres. @param p - Checked physical controls. */
  override compose(b: Workshop, p: Inputs<typeof controls>) {
    const { width: w, height: h, depth: d } = p;
    const t = w * p.widthFrame,
      x = w * 0.46,
      r = w * 0.045 * p.gauge,
      k = h * p.shaft,
      y = h * p.bottom,
      top = h * (1 - p.finial),
      shoe = Math.min(h * 0.045, d * 0.16);
    framedMirror(b, { x: 0, y: (top + y) / 2, z: 0, w: w * 0.76, h: top - y, t, stock: "wood" });
    for (const s of sides) {
      const id = side(s);
      b.board("foot." + id, "inset", [s * x, shoe / 2, 0], [r * 3.3, shoe, d]);
      b.foot(id, [s * x, 0, 0]);
      b.rod(
        "column." + id,
        "wood",
        [s * x, shoe * 0.85, 0],
        [s * x, top, 0],
        r,
        1 - p.taper * 0.28,
        p.turn,
      );
      b.rod("pivot." + id, "metal", [s * w * 0.36, k, 0], [s * w * 0.54, k, 0], r * 0.69);
      if (p.finial > 0)
        b.rod("finial." + id, "metal", [s * x, top, 0], [s * x, h, 0], r * 1.16, 0.57, 0.91);
    }
    b.rod("stretcher.base", "inset", [-x, h * p.bar, 0], [x, h * p.bar, 0], r * 0.73, 1, p.turn);
    b.mount("mirror", [0, (top + y) / 2, 0]);
  }
}
/** Demonstrations are ordinary editable controls. No recipe reads a title. */
export default register(new ChevalMirrorBuilder(controls), {
  id: "cheval-mirror",
  name: "Cheval mirror",
  category: "Fittings",
  description:
    "A freestanding full-length mirror sits between turned pivot posts carried on long transverse shoes.",
  mass: 18,
  examples: [
    ["Dressing room", "Rich bronze pivots and tall spindle terminals.", { ...walnut }],
    [
      "Minimal",
      "Frosted ash frame without finials.",
      { ...ash, turn: 0, finial: 0, widthFrame: 0.032, metal: 0xc5cbd1 },
    ],
    [
      "Grand",
      "High dark mirror and gilt capitals.",
      { ...ebony, metal: 0xe6b859, turn: 1, height: 2.16, width: 0.86, widthFrame: 0.086 },
    ],
  ],
});
