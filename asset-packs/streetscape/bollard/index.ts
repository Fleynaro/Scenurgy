import { galleryLightRig, type AssetConstruction, type GalleryModel } from "@scenurgy/asset-sdk";
import type { Assembly } from "../construction/assembly";
import { add, type V } from "../construction/frame";
import {
  count,
  finish,
  lamp,
  range,
  stockChoice,
  stone,
  toggle,
  wood,
  type Values,
} from "../construction/inputs";
import { register } from "../construction/provider";

const controls = {
  posts: count("Posts", 3, 1, 8),
  pitch: range("Spacing", 1.55, 0.8, 3.6, 0.01, "m"),
  rise: range("Increment per post", 0, -0.18, 0.18, 0.01, "m"),
  height: range("Shoulder height", 0.9, 0.34, 1.7, 0.01, "m"),
  radius: range("Body radius", 0.099, 0.045, 0.23, 0.001, "m"),
  taper: range("Upper / lower radius", 0.85, 0.45, 1.15),
  foot: range("Shoe / body radius", 1.32, 1, 1.6),
  stock: stockChoice("Body stock", "metal", "stone", "wood"),
  round: toggle("Turned section", true),
  cap: range("Crown height", 0.06, 0, 0.22, 0.01, "m"),
  capTaper: range("Crown tip ratio", 0.55, 0.1, 1),
  rings: count("Marker rings", 2, 0, 5),
  luminous: toggle("Luminous rings", true),
  ropes: count("Suspended links", 0, 0, 3),
  slack: range("Sag as share of shoulder height", 0.18, 0, 0.24),
  gauge: range("Link radius", 0.014, 0.007, 0.024, 0.001, "m"),
  ...finish,
  ...lamp,
  wood,
  stone,
};

/** One verge fixture or a bounded chain of independent pavement contacts. */
class BollardBuilder {
  readonly controls = controls;
  /** @param p - Checked row. @param stock - The same marker inventory as
   * the visible geometry. @returns Wiring for real luminous rings only.
   * One post is one head, never two independently powered halves. */
  practicals(
    p: Values<typeof controls>,
    stock: AssetConstruction,
  ): Pick<GalleryModel, "stage" | "lightControls"> {
    if (!p.luminous || !p.rings || !p.light) return {};
    const parts = new Map(stock.parts.map((part) => [String(part.id), part.pose.position]));
    const heads = Array.from({ length: p.posts }, (_, i) => {
      const id = "bollard." + String(i);
      const lens = id + ".band.0";
      const centre = parts.get(lens);
      if (!centre) throw Error("Missing luminous collar");
      // Place the preview spill just outside the front of the top marker.
      // Its taper is measured at the lower edge, not the mast's crown.
      const radius = p.radius * (1 + 0.9 * (p.taper - 1)) * 1.055;
      return {
        id,
        lens,
        linkedLenses: Array.from({ length: p.rings - 1 }, (_, k) => id + ".band." + String(k + 1)),
        label: "Marker " + String(i + 1) + " power",
        at: add(centre, [0, 0, radius + 0.008]),
        color: p.light,
        range: 1.6 * p.height,
        intensity: 0.24 * p.height * p.height,
        emission: p.emission || 0.8,
        on: p.emission > 0,
        continuous: true,
      };
    });
    const { lights, lightControls } = galleryLightRig(heads);
    return { stage: { profile: "landscape", floor: "earth", sky: "day", lights }, lightControls };
  }
  /** @param w - Street survey. @param p - Bounded post row settings. */
  compose(w: Assembly, p: Values<typeof controls>) {
    const h = p.height,
      r = p.radius;
    const point = (i: number, y: number): V => [
      (i - (p.posts - 1) / 2) * p.pitch,
      i * p.rise + y,
      0,
    ];
    for (let i = 0; i < p.posts; i++) {
      const id = "bollard." + String(i),
        at = (y: number) => point(i, y);
      w.foot(id, at(0));
      w.datum(id, at(h));
      w.rod(id, "post", "core", p.stock, at(0), at(h), r, { taper: p.taper }, p.round);
      w.rod(
        id,
        "base",
        "sole",
        p.stock,
        at(0),
        at(h * 0.12),
        r * p.foot,
        { taper: 0.94, last: 1 },
        p.round,
      );
      w.rod(
        id,
        "collar",
        "skirt",
        "trim",
        at(h * 0.09),
        at(h * 0.13),
        r * p.foot * 0.985,
        { last: 0 },
        p.round,
      );
      if (p.cap > 0)
        w.rod(
          id,
          "cap",
          "crown",
          p.stock,
          at(h),
          at(h + p.cap),
          r * p.taper * 1.1,
          { taper: p.capTaper },
          p.round,
        );
      for (let k = 0; k < p.rings; k++) {
        const t = 0.94 - k * 0.073;
        const radius = r * (1 + (t - 0.04) * (p.taper - 1)) * 1.055;
        w.rod(
          id,
          "band",
          String(k),
          p.luminous ? "light" : "trim",
          at(h * (t - 0.04)),
          at(h * t),
          radius,
          { solid: false },
          p.round,
        );
      }
      for (let j = 0; j < p.ropes && p.posts > 1; j++) {
        // Keep the lowest link above grade, even with three runs. The sag
        // polynomial 4t(1-t) is dimensionless and equals 1 at the midpoint.
        const y = h * (0.72 - j * 0.19),
          v = at(y);
        w.rod(
          id,
          "collar",
          "ring." + String(j),
          "trim",
          add(v, [0, -p.gauge, 0]),
          add(v, [0, p.gauge, 0]),
          r * (1 + (y / h) * (p.taper - 1)) + p.gauge * 0.72,
          { last: 1 },
          p.round,
        );
        if (i === p.posts - 1) continue;
        const link = (t: number) => point(i + t, y - h * p.slack * 4 * t * (1 - t));
        for (let k = 0; k < 8; k++) {
          const a = link(k / 8),
            b = link((k + 1) / 8),
            d = add(b, a, -1);
          // Capped segments overlap by 1.5% of their length at interior seams.
          w.rod(
            "link." + String(i),
            "cable",
            String(j) + "." + String(k),
            "metal",
            add(a, d, -0.015),
            add(b, d, 0.015),
            p.gauge,
          );
        }
      }
    }
  }
}
export default register(new BollardBuilder(), {
  id: "bollard",
  name: "Bollards & link barriers",
  category: "Boundaries",
  kg: 96,
  sheet: new URL("./examples.jpg", import.meta.url).href,
  description: "Turned or squared posts, accent collars and catenary-like suspended strands.",
  presets: [
    ["Night markers", "Paired glowing rings and spun crowns.", {}],
    [
      "Harbour strand",
      "Stone quayside posts with twin low cables.",
      {
        stock: "stone",
        posts: 4,
        radius: 0.16,
        rings: 1,
        luminous: false,
        ropes: 2,
        slack: 0.16,
        height: 1.12,
        trim: 0x8f6142,
        stone: 0xaf9a80,
      },
    ],
    [
      "Bridle trail",
      "Weathered timber tether posts on rising ground.",
      {
        stock: "wood",
        round: false,
        ropes: 1,
        rings: 0,
        rise: 0.13,
        cap: 0.14,
        capTaper: 0.13,
        wear: 0.96,
        pitch: 1.29,
        wood: 0x805739,
      },
    ],
    [
      "Concourse studs",
      "Short square guide lights with cyan bands.",
      {
        height: 0.45,
        posts: 5,
        radius: 0.118,
        round: false,
        taper: 0.64,
        pitch: 0.89,
        light: 0x4effe0,
        emission: 1.55,
        cap: 0.03,
        rings: 3,
        metal: 0x244360,
      },
    ],
  ],
});
