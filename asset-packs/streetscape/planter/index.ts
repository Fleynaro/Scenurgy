import type { Assembly } from "../construction/assembly";
import { add, sample, type V } from "../construction/frame";
import {
  count,
  finish,
  range,
  seed,
  stockChoice,
  stone,
  tint,
  toggle,
  wood,
  type Values,
} from "../construction/inputs";
import { register } from "../construction/provider";
const controls = {
  width: range("Bed width", 1.9, 0.5, 4, 0.01, "m"),
  depth: range("Bed depth", 0.92, 0.45, 2.8, 0.01, "m"),
  height: range("Soil line", 0.55, 0.12, 1.35, 0.01, "m"),
  round: toggle("Elliptical bed", false),
  wall: stockChoice("Wall stock", "stone", "wood", "metal"),
  taper: range("Base / upper diameter", 0.83, 0.5, 1.2),
  rim: range("Lip height fraction", 0.14, 0.04, 0.28),
  ribs: count("Wall flutes", 24, 0, 60),
  bands: count("Decorative courses", 1, 0, 4),
  clumps: count("Plant crowns", 19, 0, 36),
  density: range("Occupied radius", 0.94, 0.04, 1),
  spread: range("Foliage reach", 0.15, 0.05, 0.32, 0.01, "m"),
  growth: range("Maximum stem rise", 0.44, 0.14, 0.9, 0.01, "m"),
  drop: range("Wilting", 0.1),
  blades: count("Leaves per crown", 6, 2, 8),
  flowering: range("Bloom chance", 0.86),
  petals: count("Petals per bloom", 6, 3, 8),
  size: range("Blossom radius", 0.079, 0.024, 0.14, 0.001, "m"),
  seed,
  soil: tint("Topsoil", 0x503625),
  leaf: tint("Foliage", 0x487638),
  bloom: tint("Petals", 0xcf2455),
  heart: tint("Flower centre", 0xffc542),
  ...finish,
  stone,
  wood,
};
type Settings = Values<typeof controls>;

/** A curbside open soil surface, from low bed edging to a tall pot. The wall
 * and its fill share a silhouette; unlike a flower vase this is never hollow. */
class PlanterBuilder {
  readonly controls = controls;
  /** @param w - Analytic plan. @param p - Candidate controls. */
  compose(w: Assembly, p: Settings) {
    const x = p.width / 2,
      z = p.depth / 2,
      h = p.height,
      r = h * p.rim;
    const at = (y: number): V => [0, y, 0];
    const size = (k: number): readonly [number, number] => [x * k, z * k];
    const slope = (t: number) => p.taper + (1 - p.taper) * t;
    w.foot("bed", at(0));
    w.datum("soil", at(h));
    // The body stops below the top of the rim. A separately identifiable
    // thin soil pad sits on it; no coplanar top polygons are exposed.
    const seam = h - r * 0.71,
      soilSkin = Math.min(0.008, r * 0.32);
    w.rod(
      "bed",
      "base",
      "wall",
      p.wall,
      at(0),
      at(seam),
      size(p.taper),
      { taper: 1 / p.taper, broad: true },
      p.round,
    );
    w.rod(
      "bed",
      "rim",
      "lip",
      p.wall,
      at(seam),
      at(h - soilSkin),
      size(1.04),
      { broad: true },
      p.round,
    );
    w.rod(
      "bed",
      "soil",
      "loam",
      "soil",
      at(h - soilSkin),
      at(h),
      size(0.91),
      { broad: true },
      p.round,
    );
    for (let i = 0; i < p.bands; i++) {
      const t = (i + 1) / (p.bands + 1);
      w.rod(
        "bed",
        "band",
        String(i),
        "trim",
        at(seam * (t - 0.018)),
        at(seam * (t + 0.018)),
        size(slope(t) * 1.04),
        { last: 1, broad: true },
        p.round,
      );
    }
    for (let i = 0; i < p.ribs; i++) {
      const a = (2 * Math.PI * i) / p.ribs,
        c = Math.cos(a),
        s = Math.sin(a);
      // Intersect a radial line with the square instead of clustering relief
      // in the four corners. Multiply by the actual ellipse axes afterwards.
      const scale = p.round ? 0.993 : 1 / Math.max(Math.abs(c), Math.abs(s));
      const flute = (t: number): V => [
        x * c * scale * slope(t),
        seam * t,
        z * s * scale * slope(t),
      ];
      w.rod("bed", "rib", String(i), p.wall, flute(0.04), flute(0.96), Math.min(x, z) * 0.034, {
        last: 0,
      });
    }
    // Each crown is addressed before LOD pruning so the same flower cannot
    // jump between plants when a petal or an unrelated course disappears.
    for (let i = 0; i < p.clumps; i++) {
      const a = i * Math.PI * (3 - Math.sqrt(5)),
        r = Math.sqrt((i + 0.45) / p.clumps) * p.density * 0.81;
      const c = Math.cos(a),
        s = Math.sin(a);
      const radius = p.round ? r : r / Math.max(Math.abs(c), Math.abs(s));
      this.crown(w, p, i, [x * radius * c, h, z * radius * s]);
    }
  }
  /** @param w - Assembly. @param p - Growth and palette.
   * @param index - Stable occurrence. @param origin - Soil contact in metres.
   * The first pair of thick blades and each blossom's central disc survive
   * far. Smaller foliage, rays and anthers drop without sprouting new parts. */
  private crown(w: Assembly, p: Settings, index: number, origin: V) {
    const group = "plant." + String(index);
    const rnd = (tag: string) => sample(p.seed, group + "." + tag);
    const rise = p.growth * (0.56 + rnd("height") * 0.44) * (1 - p.drop * 0.43);
    const direction = rnd("bearing") * 2 * Math.PI;
    const point = (a: number, r: number, h: number): V =>
      add(origin, [Math.cos(a) * r, h, Math.sin(a) * r]);
    const flower = point(direction, p.spread * (rnd("lean") - 0.5) * 0.48, rise);
    const flowering = rnd("flower") < p.flowering;
    if (flowering)
      w.rod(group, "stem", "peduncle", "leaf", origin, flower, 0.007, {
        solid: false,
        fine: true,
        taper: 0.64,
      });
    for (let j = 0; j < p.blades; j++) {
      const a = direction + (2 * Math.PI * j) / p.blades;
      const size = p.spread * (0.55 + 0.45 * rnd("width." + String(j)));
      const y = rise * (0.36 + 0.52 * rnd("spread." + String(j))) * (1 - p.drop * 0.69);
      const leaf = point(a, size, y);
      // Local +Z is horizontal across the blade. A tapered ellipse rather
      // than a billboard retains edge thickness from an oblique camera.
      w.rod(
        group,
        "blade",
        String(j),
        "leaf",
        origin,
        leaf,
        [Math.min(size * 0.13, 0.011), size * 0.38],
        { taper: 0.075, solid: false, fine: true, last: j < 2 ? 2 : j < 4 ? 1 : 0 },
      );
    }
    if (!flowering) return;
    const size = p.size * (0.62 + 0.38 * rnd("bloom"));
    const bud = add(flower, [0, size * 0.26, 0]);
    w.rod(group, "blossom", "corolla", "bloom", flower, bud, size * 0.38, {
      taper: 1.61,
      solid: false,
      fine: true,
    });
    w.rod(group, "anther", "centre", "heart", bud, add(bud, [0, size * 0.14, 0]), size * 0.28, {
      last: 1,
      taper: 0.63,
      solid: false,
      fine: true,
    });
    for (let j = 0; j < p.petals; j++) {
      const a = direction + (2 * Math.PI * j) / p.petals;
      // The outer end hangs below the disc as the droop control approaches 1.
      const tip = add(flower, [
        Math.cos(a) * size,
        size * (0.29 - p.drop * 0.73),
        Math.sin(a) * size,
      ]);
      w.rod(group, "petal", String(j), "bloom", flower, tip, [size * 0.135, size * 0.33], {
        last: 0,
        taper: 0.55,
        solid: false,
        fine: true,
      });
    }
  }
}
export default register(new PlanterBuilder(), {
  id: "planter",
  name: "Flower beds & planters",
  category: "Greening",
  kg: 215,
  sheet: new URL("./examples.jpg", import.meta.url).href,
  description: "Raised bed edging, independently coloured foliage and seeded composite flowers.",
  presets: [
    ["Rose trough", "Fluted stone beneath carmine rosettes.", {}],
    [
      "Market tub",
      "Tall tapered oak tub with copper courses and yellow blooms.",
      {
        round: true,
        wall: "wood",
        height: 0.75,
        width: 0.95,
        depth: 0.95,
        ribs: 18,
        clumps: 11,
        bands: 3,
        bloom: 0xffab21,
        heart: 0x633128,
        trim: 0x593f39,
        size: 0.094,
        spread: 0.23,
      },
    ],
    [
      "Meadow island",
      "Low broad elliptical border filled with white flowers.",
      {
        height: 0.16,
        width: 2.6,
        depth: 1.97,
        clumps: 36,
        ribs: 0,
        round: true,
        bloom: 0xfff4e4,
        size: 0.115,
        growth: 0.57,
        blades: 7,
        spread: 0.25,
        stone: 0x847866,
      },
    ],
    [
      "Last frost",
      "Weathered raised steel bed with sparse drooping foliage.",
      {
        height: 0.46,
        width: 1.43,
        wall: "metal",
        metal: 0x49636a,
        bands: 0,
        clumps: 12,
        drop: 0.76,
        leaf: 0x828045,
        flowering: 0.12,
        wear: 0.94,
        spread: 0.26,
        growth: 0.38,
        seed: 463,
      },
    ],
  ],
});
