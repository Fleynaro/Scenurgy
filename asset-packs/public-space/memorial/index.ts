import type { AssetConstruction } from "@scenurgy/asset-sdk";
import { inlays } from "../workshop/lighting";
import {
  count,
  metres,
  scalar,
  stock,
  stone,
  surface,
  toggle,
  lighting,
  type Spec,
} from "../workshop/controls";
import type { Fixture } from "../workshop/fixture";
import { turn, type V } from "../workshop/section";
import { register } from "../workshop/provider";
const controls = {
  width: metres("Lowest plinth width", 2.24, 1.2, 5),
  steps: count("Plinth courses", 3, 1, 7),
  step: metres("Rise per course", 0.14, 0.07, 0.28),
  inset: scalar("Total edge retreat", 0.24, 0.06, 0.38),
  round: toggle("Circular plinth", false),
  drum: metres("Pedestal height", 1.1, 0.44, 2.5),
  pedestal: scalar("Pedestal width / upper course", 0.73, 0.5, 0.9),
  height: metres("Shaft height", 3.85, 0.65, 7),
  widthRatio: scalar("Shaft / pedestal width", 0.72, 0.45, 0.89),
  taper: scalar("Head / shaft width", 0.62, 0.24, 1),
  turned: toggle("Turned shaft", false),
  tip: metres("Terminal height", 0.72, 0, 2),
  terminal: scalar("Terminal top / base", 0.08, 0.03, 0.99),
  flutes: count("Standing ribs", 0, 0, 20),
  plaque: toggle("Blank dedication plate"),
  studs: toggle("Corner fasteners"),
  bands: count("Shaft rings", 2, 0, 5),
  base: stock("Pedestal material", "stone", "metal"),
  core: stock("Shaft material", "stone", "metal", "trim"),
  illuminated: toggle("Luminous rings", false),
  ...lighting,
  stone,
  ...surface,
};
/** Standalone stepped monument with a tapered, optionally ribbed shaft. */
class MemorialBuilder {
  readonly controls = controls;
  /** @param p - Same tapered section as the surveyed shaft. @param stock - Ring station poses.
   * @param level - Rendered level. The light sits just outside the actual
   * powered ring, not at the bounding-box centre inside solid masonry. */
  preview(p: Spec<typeof controls>, stock: AssetConstruction, level: number) {
    const base = p.steps * p.step + p.drum;
    const radius =
      (p.widthRatio * p.pedestal * p.width * (1 - p.inset)) / (p.round ? 2 * Math.SQRT2 : 2);
    return inlays(p, stock, level, "Shaft rings", Math.max(1.1, p.width), ([x, y]) => [
      x,
      y,
      1.055 * radius * (1 + ((p.taper - 1) * (y - base)) / p.height) + 0.01,
    ]);
  }

  /** @param f - Static local plan. @param p - Independent section controls. */
  compose(f: Fixture, p: Spec<typeof controls>) {
    const centre = (y: number): V => [0, y, 0];
    const stock = (r: number, round: boolean) => (round ? r : ([r, r] as const));
    f.foot("centre", centre(0));
    for (let i = 0; i < p.steps; i++) {
      const radius = (p.width / 2) * (1 - (i * p.inset) / p.steps);
      f.bar(
        "base.step." + String(i),
        "step",
        p.base,
        centre(i * p.step),
        centre((i + 1) * p.step),
        stock(radius, p.round),
      );
    }
    const a = p.steps * p.step,
      b = a + p.drum,
      r = (p.pedestal * p.width * (1 - p.inset)) / 2;
    // Clear the square pedestal corners when it stands on circular stock.
    const d = p.round ? r / Math.SQRT2 : r,
      shaft = p.widthRatio * d;
    f.box("base.body", "footing", p.base, centre((a + b) / 2), [2 * d, p.drum, 2 * d]);
    for (const [label, y] of [
      ["lower", a + 0.085 * p.drum],
      ["upper", b - 0.085 * p.drum],
    ] as const) {
      f.box("base." + label, "collar", p.base, centre(y), [d * 2.17, 0.17 * p.drum, d * 2.17]);
      f.box(
        "base." + label + ".line",
        "inlay",
        "trim",
        centre(y),
        [d * 2.19, 0.038 * p.drum, d * 2.19],
        { last: 1 },
      );
    }
    if (p.plaque) {
      const mid = (a + b) / 2,
        h = 0.45 * p.drum;
      f.box("base.plate", "plaque", "trim", [0, mid, d + 0.009], [1.46 * d, h, 0.018]);
      if (p.studs)
        for (const x of [-1, 1])
          for (const y of [-1, 1]) {
            const at = (z: number): V => [x * 0.61 * d, mid + 0.38 * h * y, d + z];
            f.bar(
              "base.stud." + String(x) + "." + String(y),
              "bolt",
              "metal",
              at(0.018),
              at(0.03),
              Math.min(0.018, 0.049 * d),
              { last: 0, taper: 0.78 },
            );
          }
    }
    const top = b + p.height,
      head = p.taper * shaft;
    f.bar("spire.body", "stem", p.core, centre(b), centre(top), stock(shaft, p.turned), {
      taper: p.taper,
    });
    for (let i = 0; i < p.flutes; i++) {
      const angle = (turn * (i + 0.5)) / p.flutes,
        dx = Math.cos(angle),
        dz = Math.sin(angle);
      // Ray / square intersection: scale by inverse max norm. A round
      // profile instead uses unit Euclidean distance in every direction.
      const m = p.turned ? 1 : 1 / Math.max(Math.abs(dx), Math.abs(dz));
      const at = (t: number): V => [
        dx * m * (shaft + t * (head - shaft)),
        b + t * p.height,
        dz * m * (shaft + t * (head - shaft)),
      ];
      f.bar("spire.rib." + String(i), "inlay", "trim", at(0.04), at(0.96), 0.041 * shaft, {
        taper: p.taper,
        last: 1,
      });
    }
    for (let i = 0; i < p.bands; i++) {
      const t = (i + 0.5) / p.bands,
        y = b + t * p.height,
        radius = 1.055 * (shaft + t * (head - shaft)),
        thick = p.height * 0.014;
      f.bar(
        "spire.band." + String(i),
        "collar",
        p.illuminated ? "light" : "trim",
        centre(y - thick),
        centre(y + thick),
        stock(radius, p.turned),
        { solid: false },
      );
    }
    if (p.tip)
      f.bar("spire.tip", "cap", "trim", centre(top), centre(top + p.tip), stock(head, p.turned), {
        taper: p.terminal,
      });
    f.datum("apex", centre(top + p.tip));
  }
}
export default register(new MemorialBuilder(), {
  id: "memorial",
  name: "Plinth and spire",
  category: "Civic landmarks",
  kg: 3200,
  sheet: new URL("./examples.jpg", import.meta.url).href,
  description:
    "Stepped stone or metal monument. Turn the shaft, trim the point and add radial fluting independently.",
  examples: [
    ["Obelisk", "Square courses and a narrow golden terminal.", {}],
    [
      "Colonnade",
      "Round fluted shaft with a flat collar.",
      {
        round: true,
        turned: true,
        flutes: 16,
        tip: 0.21,
        terminal: 0.88,
        taper: 0.92,
        bands: 0,
        steps: 5,
        trim: 0xb29c76,
        width: 3.3,
      },
    ],
    [
      "Iron marker",
      "Low weathered memorial with dark ribs.",
      {
        height: 1.8,
        steps: 1,
        drum: 0.72,
        flutes: 8,
        core: "metal",
        trim: 0x854f32,
        metal: 0x3b4443,
        tip: 0,
        bands: 1,
        wear: 0.82,
      },
    ],
    [
      "Polar beacon",
      "Needle of steel and illuminated rings.",
      {
        height: 5.5,
        turned: true,
        bands: 5,
        illuminated: true,
        emission: 2.1,
        tip: 1.3,
        core: "metal",
        base: "metal",
        plaque: false,
        taper: 0.35,
        light: 0x99ffff,
        trim: 0xb7d7da,
      },
    ],
  ],
});
