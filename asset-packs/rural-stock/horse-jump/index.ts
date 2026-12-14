import type { Yard } from "../workshop/assembly";
import {
  choice,
  count,
  dial,
  flag,
  joinery,
  m,
  pigment,
  type Settings,
} from "../workshop/settings";
import { sides } from "../workshop/stock";
import { register } from "../workshop/provider";

const controls = {
  span: m("Clear distance", 2.85, 1.2, 4.8),
  height: m("Top pole axis", 1.12, 0.65, 1.8),
  poleCount: count("Jump poles", 3, 1, 4),
  diameter: m("Pole diameter", 0.085, 0.055, 0.105, 0.005),
  spread: dial("Stack reach", 0.7, 0.5, 0.85),
  stripes: count("Paint bands per pole", 5, 0, 13),
  coverage: dial("Band fraction", 0.47, 0.12, 0.88),
  square: flag("Plank instead of round pole", false),
  gauge: m("Standard width", 0.11, 0.08, 0.16),
  wing: m("Wing span", 0.48, 0.23, 0.9),
  slats: count("Wing pickets", 5, 0, 9),
  rake: dial("Wing fall", 0.35, 0, 0.65),
  feet: m("Foot length", 0.86, 0.54, 1.36),
  flags: flag("Marker pennants", true),
  stock: choice("Standard stock", "wood", "metal"),
  rail: choice("Pole stock", "metal", "wood"),
  ...joinery,
  wood: pigment("Timber stain", 0xe5dabe),
  metal: pigment("Frame coating", 0xb83732),
  trim: pigment("Hardware", 0x263b55),
  stripe: pigment("Paint bands", 0xfff4d7),
};
type Params = Settings<typeof controls>;
/** A single stationary schooling obstacle. No jumping logic, course routing
 * or safety rating is attached to the two physical standards. */
class HorseJumpBuilder {
  readonly controls = controls;
  /** @param w - Survey. @param p - Checked pole and wing controls. */
  compose(w: Yard, p: Params) {
    const a = p.span / 2,
      t = p.gauge,
      h = p.height + 0.32,
      d = p.diameter,
      f = p.stock;
    for (const s of sides) {
      const group = s < 0 ? "west" : "east",
        x = (a + t / 2) * s,
        b = x + p.wing * s,
        outer = h * (1 - p.rake),
        depth = t * 0.66;
      w.box([group, "base", 0], f, [x, depth / 2, 0], [1.42 * t, depth, p.feet]);
      for (const j of sides) w.foot(group + "." + String(j), [x, 0, j * p.feet * 0.43]);
      w.box([group, "post", "inner"], f, [x, (h + depth) / 2, 0], [t, h - depth, t]);
      w.box([group, "post", "outer"], f, [b, outer / 2, 0], [t * 0.8, outer, t * 0.8]);
      w.foot(group + ".outer", [b, 0, 0]);
      w.box(
        [group, "rail", "base"],
        f,
        [(x + b) / 2, depth + t / 3, 0],
        [p.wing, 0.62 * t, 0.65 * t],
      );
      w.beam(
        [group, "rail", "top"],
        f,
        [x, h - t / 2, 0],
        [b, outer - t / 2, 0],
        t * 0.8,
        t * 0.64,
        { across: [0, 0, 1] },
      );
      w.box([group, "cap", 0], "trim", [x, h, 0], [1.35 * t, t * 0.56, 1.35 * t], {
        end: [0.54 * t, 0.54 * t],
      });
      // Pickets occupy the opening between the actual post faces. Evaluating
      // the top line at each station lets a steep wing taper continuously.
      for (let i = 0; i < p.slats; i++) {
        const pitch = (p.wing - t * 0.9) / p.slats,
          dx = t * 0.5 + (0.5 + i) * pitch;
        const y = h - ((h - outer) * dx) / p.wing - t / 2;
        w.box(
          [group, "slat", i],
          i % 2 ? f : "stripe",
          [x + s * dx, (depth + y) / 2, 0],
          [pitch * 0.78, y - depth, t * 0.4],
        );
      }
      if (p.flags) {
        w.rod([group, "post", "pennant"], "trim", [x, h, 0], [x, h + 0.38, 0], 0.022);
        w.beam(
          [group, "marker", 0],
          s > 0 ? "metal" : "stripe",
          [x, h + 0.26, 0],
          [x + s * 0.295, h + 0.26, 0],
          0.195,
          0.013,
          { across: [0, 1, 0], end: [0.022, 0.013] },
        );
      }
      for (let i = 0; i < 11; i++) {
        const y = 0.23 + ((p.height - 0.15) * i) / 10;
        w.rod([group, "stud", i], "trim", [x, y, t / 2], [x, y, t * 0.59], 0.017, { last: 0 });
      }
    }
    const section = { round: !p.square };
    for (let i = 0; i < p.poleCount; i++) {
      // Minimum pitch at the lowest four-pole setting still separates collars
      // from the pole below. A single pole stays at the exact requested height.
      const y = p.height - (i * p.spread * (p.height - 0.22)) / Math.max(1, p.poleCount - 1);
      const group = "bar." + String(i);
      w.beam([group, "pole", 0], p.rail, [-a, y, 0], [a, y, 0], d, d, section);
      for (const s of sides) {
        w.box(
          [group, "saddle", s],
          "trim",
          [s * (a - 0.42 * t), y - d / 2 - 0.011, 0],
          [t, 0.022, 1.34 * d],
        );
        w.datum(group + "." + String(s), [s * a, y, 0]);
      }
      for (let j = 0; j < p.stripes; j++) {
        const pitch = p.span / p.stripes,
          x = (j + 0.5) * pitch - a,
          b = (p.coverage * pitch) / 2;
        w.beam([group, "stripe", j], "stripe", [x - b, y, 0], [x + b, y, 0], d + 0.002, d + 0.002, {
          ...section,
          solid: false,
        });
      }
    }
  }
}
export default register(new HorseJumpBuilder(), {
  id: "horse-jump",
  name: "Schooling jump",
  category: "Husbandry",
  kg: 74,
  description: "Two wing standards and independently painted rails; one stationary obstacle.",
  sheet: new URL("./examples.jpg", import.meta.url).href,
  examples: [
    ["Show ring", "Raked white pickets and three banded poles.", {}],
    [
      "First pole",
      "Low plain timber with a single jump bar.",
      {
        height: 0.66,
        poleCount: 1,
        rail: "wood",
        flags: false,
        slats: 0,
        wing: 0.28,
        stripes: 0,
        span: 2.3,
        wear: 0.75,
      },
    ],
    [
      "Club wall",
      "Four striped planks and high standards.",
      {
        height: 1.53,
        poleCount: 4,
        diameter: 0.105,
        square: true,
        stock: "metal",
        wing: 0.76,
        slats: 8,
        rake: 0.08,
        metal: 0x193c76,
        trim: 0xe6b755,
        coverage: 0.7,
        stripes: 4,
      },
    ],
    [
      "Meadow rails",
      "Alternating spruce and mustard under a long drop.",
      {
        height: 1.24,
        poleCount: 2,
        wing: 0.84,
        slats: 4,
        rake: 0.59,
        stock: "metal",
        metal: 0x3a674e,
        stripe: 0xc3ad5e,
        flags: false,
        stripes: 8,
      },
    ],
  ],
});
