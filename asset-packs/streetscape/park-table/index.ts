import type { Assembly } from "../construction/assembly";
import { count, finish, range, tint, toggle, wood, type Values } from "../construction/inputs";
import { register } from "../construction/provider";
const controls = {
  seats: count("Seat count", 4, 2, 6),
  radius: range("Table radius", 0.55, 0.42, 0.72, 0.01, "m"),
  seatGap: range("Radial separation", 0.37, 0.32, 0.5, 0.01, "m"),
  back: toggle("Seat backs", true),
  shade: toggle("Parasol", true),
  spread: range("Canopy radius", 1.45, 1.15, 1.85, 0.05, "m"),
  height: range("Canopy clearance", 2.12, 1.94, 2.36, 0.01, "m"),
  crown: range("Canopy rise", 0.39, 0.18, 0.6, 0.01, "m"),
  ...finish,
  wood,
  paint: tint("Canopy fabric", 0x317866),
};
/** A small social cluster, not a bench stretched across a pedestrian route. */
class ParkTable {
  readonly controls = controls;
  /** @param w - Survey with independent seating anchors.
   * @param p - Seat spacing and shade profile, local metres. */
  compose(w: Assembly, p: Values<typeof controls>) {
    w.foot("table", [0, 0, 0]);
    w.rod("table", "base", "foot", "metal", [0, 0, 0], [0, 0.08, 0], 0.26);
    w.rod("table", "post", "shaft", "metal", [0, 0.08, 0], [0, 0.73, 0], 0.068);
    w.rod("table", "cap", "top", "wood", [0, 0.72, 0], [0, 0.78, 0], p.radius, { broad: true });
    w.datum("table", [0, 0.78, 0]);
    for (let i = 0; i < p.seats; i++) {
      const a = (2 * Math.PI * i) / p.seats,
        r = p.radius + p.seatGap;
      const x = r * Math.sin(a),
        z = r * Math.cos(a),
        k = "chair." + String(i);
      w.foot(k, [x, 0, z]);
      w.datum(k, [x, 0.465, z], Math.PI - a);
      w.rod(k, "post", "shaft", "metal", [x, 0, z], [x, 0.42, z], 0.044);
      w.box(k, "seat", "pad", "wood", [x, 0.43, z], [0.47, 0.07, 0.42], { angle: -a });
      if (p.back) {
        const bx = x + 0.195 * Math.sin(a),
          bz = z + 0.195 * Math.cos(a);
        for (const s of [-1, 1])
          w.box(
            k,
            "post",
            String(s),
            "metal",
            [bx + 0.17 * s * Math.cos(a), 0.62, bz - 0.17 * s * Math.sin(a)],
            [0.028, 0.42, 0.028],
            { angle: -a, last: 1 },
          );
        w.box(k, "back", "slat", "wood", [bx, 0.8, bz], [0.46, 0.18, 0.044], {
          angle: -a,
          last: 1,
        });
      }
    }
    if (!p.shade) return;
    const h = p.height,
      r = p.spread;
    w.rod("shade", "post", "spindle", "metal", [0, 0.78, 0], [0, h + p.crown + 0.075, 0], 0.027);
    w.rod("shade", "roof", "canvas", "paint", [0, h + 0.085, 0], [0, h + p.crown, 0], r, {
      taper: 0.026,
      broad: true,
      solid: false,
    });
    w.rod("shade", "band", "valance", "paint", [0, h, 0], [0, h + 0.085, 0], r, {
      broad: true,
      solid: false,
    });
    for (let i = 0; i < 8; i++) {
      const a = (Math.PI * i) / 4;
      w.rod(
        "shade",
        "rib",
        String(i),
        "trim",
        [0, h - 0.19, 0],
        [r * 0.93 * Math.cos(a), h + 0.02, r * 0.93 * Math.sin(a)],
        0.013,
        { last: 0, fine: true },
      );
    }
  }
}
export default register(new ParkTable(), {
  id: "park-table",
  name: "Park café table",
  category: "Social",
  kg: 95,
  description: "A round table with independent seats, optional backs, sunshade and fittings.",
  sheet: new URL("./examples.jpg", import.meta.url).href,
  presets: [
    ["Garden", "Four timber seats, green parasol.", {}],
    ["Reading terrace", "Two chairs facing one another.", { seats: 2, shade: false }],
    [
      "Pavement café",
      "Three seats and a terracotta awning.",
      { seats: 3, paint: 0xa84530, spread: 1.25, height: 1.98 },
    ],
    [
      "Picnic circle",
      "Six stools under a wider canopy.",
      { seats: 6, back: false, radius: 0.7, spread: 1.8, paint: 0xecc470 },
    ],
  ],
});
