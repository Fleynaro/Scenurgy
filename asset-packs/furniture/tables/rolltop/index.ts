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
  type V,
} from "../../catalog/stock";
import { type Workshop, row, side, sides } from "../../catalog/workshop";
import { legs, apron } from "../../catalog/joints";
import { mix } from "../../catalog/mesh";

/** Centimetre-stepped body envelope, independent finish channels and joinery ratios. */
const controls = {
  ...studio([1.26, 1.3, 0.76]),
  ...turning,
  ...hardware,
  deck: dial("Desk plane / height", 0.58, 0.49, 0.67),
  radius: dial("Tambour radius / available span", 0.66, 0.28, 0.9),
  closure: dial("Visible shutter length", 0.69, 0.18, 1),
  bars: count("Tambour strips", 18, 10, 28),
  cells: count("Correspondence bays", 6, 3, 10),
  pullout: dial("Writing shelf projection / depth", 0.19, 0, 0.45),
};
/** A sliding tambour wraps around a quarter-circle return over pigeonholes and a pull-out writing shelf. */
export class RolltopBuilder extends FurnitureBuilder<typeof controls> {
  /** @param b - Material-blind workshop in right-handed metres. @param p - Checked physical controls. */
  override compose(b: Workshop, p: Inputs<typeof controls>) {
    const { width: w, height: h, depth: d } = p;
    const t = Math.min(w, h, d) * 0.046,
      y = h * p.deck,
      r = Math.min(h - y, d * 0.71) * p.radius;
    legs(b, p, [w * 0.87, y - t, d * 0.76], t);
    apron(b, w * 0.87, y - t, d * 0.76, t * 2.6, t);
    b.board("top.desk", "wood", [0, y - t / 2, 0], [w, t, d]);
    b.board("back.panel", "wood", [0, (h + y) / 2, -d / 2 + t / 2], [w, h - y, t]);
    b.board(
      "shelf.writing",
      "inset",
      [0, y + t * 0.24, d * (0.18 + p.pullout)],
      [w * 0.88, t * 0.49, d * 0.55],
    );
    const sideH = (h - y) * 0.39;
    b.board("shelf.mail", "inset", [0, y + sideH, -d * 0.3], [w, t, d * 0.36]);
    row(p.cells + 1, (w - t) / 2, (x, i) => {
      b.board(
        "divider." + String(i),
        "wood",
        [x, y + sideH / 2, -d * 0.31],
        [t * 0.51, sideH, d * 0.32],
      );
    });
    // Unroll along straight/quarter-turn/straight stations in arc-length
    // order. Closure crops the path, never deforms a hinge or changes its radius.
    const A = d * 0.87 - r,
      B = (r * Math.PI) / 2,
      C = h - y - r - t;
    const station = (arc: number): V => {
      if (arc <= A) return [0, h, -d / 2 + arc];
      if (arc < A + B) {
        const a = (arc - A) / r;
        return [0, h - r + r * Math.cos(a), d * 0.37 - r + r * Math.sin(a)];
      }
      return [0, h - r - (arc - A - B), d * 0.37];
    };
    const total = A + B + C;
    for (const sign of sides) {
      // Exposed tracks remain visible even when the shutter is mostly retracted.
      const edge = Array.from({ length: 17 }, (_, i): V => {
        const v = station((total * i) / 16);
        return [sign * w * 0.483, v[1], v[2]];
      });
      b.bend("track." + side(sign), "wood", edge, t * 0.64);
      b.board(
        "cheek." + side(sign),
        "wood",
        [(sign * (w - t)) / 2, y + (h - y - r) * 0.5, -d * 0.06],
        [t, h - y - r, d * 0.86],
      );
    }
    const segments = Math.max(2, Math.ceil(p.bars * p.closure));
    for (let i = 0; i < segments; i++) {
      const a = station((total * p.closure * i) / segments),
        q = station((total * p.closure * (i + 1)) / segments);
      const len = Math.hypot(q[1] - a[1], q[2] - a[2]),
        angle = Math.atan2(a[1] - q[1], q[2] - a[2]);
      b.board(
        "shutter." + String(i),
        "inset",
        mix(a, q, 0.5),
        [w * 0.95, t * 0.52, len * 0.98],
        [angle, 0, 0],
      );
    }
    const tip = station(total * p.closure);
    b.rod(
      "handle.pull",
      "metal",
      [-w * 0.13, tip[1], tip[2]],
      [w * 0.13, tip[1], tip[2]],
      t * 0.65,
    );
    b.mount("work", [0, y + t * 0.5, d * (0.34 + p.pullout)]);
  }
}
/** Demonstrations are ordinary editable controls. No recipe reads a title. */
export default register(new RolltopBuilder(controls), {
  id: "rolltop",
  name: "Roll-top secretary",
  category: "Tables",
  description:
    "A sliding tambour wraps around a quarter-circle return over pigeonholes and a pull-out writing shelf.",
  mass: 54,
  examples: [
    ["Clerk", "Partly open shutter with six paper slots.", { ...walnut }],
    [
      "Merchant",
      "Dense closed roll with brass fittings.",
      { ...oak, closure: 1, bars: 26, radius: 0.76, turn: 0.85, cells: 8 },
    ],
    [
      "Secretary",
      "Short painted shutter, open office and extended writing shelf.",
      { ...ash, inset: 0x487070, closure: 0.3, bars: 12, cells: 4, pullout: 0.4, turn: 0 },
    ],
  ],
});
