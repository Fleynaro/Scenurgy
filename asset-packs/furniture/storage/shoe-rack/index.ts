import { FurnitureBuilder, register } from "../../catalog/provider";
import { studio, dial, count, hardware, ash, oak, ebony, type Inputs } from "../../catalog/stock";
import { type Workshop, row, side, sides } from "../../catalog/workshop";

/** Centimetre-stepped body envelope, independent finish channels and joinery ratios. */
const controls = {
  ...studio([0.92, 0.84, 0.34]),
  ...hardware,
  tiers: count("Inclined tiers", 3, 1, 6),
  bars: count("Slats per tier", 4, 2, 8),
  angle: dial("Requested shelf angle (degrees)", 11, 0, 22, 1),
  stop: dial("Toe lip / depth", 0.08, 0, 0.13),
  stock: dial("Post thickness (m)", 0.034, 0.02, 0.05, 0.002),
  clear: dial("Lowest tier / height", 0.16, 0.1, 0.26),
};
/** Tiered inclined open slats run between paired stiles with toe stops and a separate raised top shelf. */
export class ShoeRackBuilder extends FurnitureBuilder<typeof controls> {
  /** @param b - Material-blind workshop in right-handed metres. @param p - Checked physical controls. */
  override compose(b: Workshop, p: Inputs<typeof controls>) {
    const { width: w, height: h, depth: d } = p;
    const t = p.stock,
      x = (w - t) / 2,
      z = d * 0.4,
      dy = (h * (1 - p.clear)) / p.tiers;
    for (const s of sides)
      for (const q of sides) {
        const id = side(s) + "." + side(q);
        b.board("post." + id, "wood", [s * x, (h - t) / 2, q * z], [t, h - t, t]);
        b.foot(id, [s * x, 0, q * z]);
      }
    b.board("top.cover", "inset", [0, h - t / 2, 0], [w + t, t, d]);
    // Limit pitch against inter-tier clearance and the lowest front contact.
    // This is a requested maximum, not permission to force a slat into the floor.
    const a = Math.min((p.angle * Math.PI) / 180, Math.atan2(Math.min(dy * 0.6, h * p.clear), d));
    for (let i = 0; i < p.tiers; i++) {
      const y = h * p.clear + dy * i,
        id = String(i);
      for (const s of sides)
        b.board("rail." + id + "." + side(s), "metal", [s * x, y, 0], [t, t, d * 0.94], [a, 0, 0]);
      row(p.bars, z, (q, j) => {
        b.board(
          "slat." + id + "." + String(j),
          "inset",
          [0, y - q * Math.sin(a), q * Math.cos(a)],
          [2 * x, t * 0.52, (d * 0.69) / p.bars],
          [a, 0, 0],
        );
      });
      if (p.stop > 0)
        b.board(
          "lip." + id,
          "metal",
          [0, y - z * Math.sin(a) + p.stop * d * 0.5, z * Math.cos(a)],
          [2 * x, p.stop * d, t * 0.62],
        );
      b.mount("shelf." + String(i), [0, y + t * 0.26, 0]);
    }
  }
}
/** Demonstrations are ordinary editable controls. No recipe reads a title. */
export default register(new ShoeRackBuilder(controls), {
  id: "shoe-rack",
  name: "Shoe rack",
  category: "Storage",
  description:
    "Tiered inclined open slats run between paired stiles with toe stops and a separate raised top shelf.",
  mass: 10,
  examples: [
    ["Entry", "Three sloped open racks with brass toe stops.", { ...ash }],
    [
      "Boot room",
      "Two deep tiers with raised toe rails.",
      { ...oak, tiers: 2, bars: 6, stop: 0.12, depth: 0.45 },
    ],
    [
      "Locker",
      "Compact dark stand with flat shelving.",
      { ...ebony, tiers: 5, angle: 0, stop: 0, height: 1.15, bars: 3 },
    ],
  ],
});
