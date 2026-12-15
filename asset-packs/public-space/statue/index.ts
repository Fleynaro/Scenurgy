import {
  count,
  metres,
  scalar,
  stock,
  stone,
  surface,
  toggle,
  type Spec,
} from "../workshop/controls";
import type { Fixture } from "../workshop/fixture";
import { register } from "../workshop/provider";
import type { V } from "../workshop/section";

const controls = {
  width: metres("Lower step width", 2.84, 2.1, 4.4),
  round: toggle("Circular base", true),
  steps: count("Granite courses", 3, 1, 6),
  rise: metres("Step rise", 0.14, 0.07, 0.25),
  drum: metres("Pedestal height", 1.31, 0.45, 2.85),
  dedication: toggle("Dedication plate", true),
  stature: metres("Statue height", 2.69, 1.65, 3.85),
  stride: scalar("Stride", 0.47),
  build: scalar("Shoulder breadth", 0.57),
  gesture: scalar("Raised hand", 0.7),
  reading: toggle("Open book", false),
  cloak: toggle("Draped cloak", true),
  folds: count("Flutes in cloak", 9, 5, 12),
  staff: toggle("Walking staff", false),
  figure: stock("Figure material", "metal", "trim", "stone"),
  stone,
  ...surface,
};
type Sculpture = Spec<typeof controls>;
/** @param f - Local geometry inventory. @param p - Stone profile and surveyed scale.
 * @returns Walking surface, metres. Size the bronze sole from both feet at
 * maximum stance instead of shrinking it with a narrow decorative shaft. */
function plinth(f: Fixture, p: Sculpture) {
  const axis = (y: number): V => [0, y, 0];
  f.foot("centre", axis(0));
  for (let i = 0; i < p.steps; i++) {
    const r = (p.width / 2) * (1 - (0.32 * i) / p.steps);
    f.bar(
      "base.step." + String(i),
      "step",
      "stone",
      axis(i * p.rise),
      axis((i + 1) * p.rise),
      p.round ? r : [r, r],
    );
  }
  const low = p.rise * p.steps,
    top = low + p.drum,
    r = Math.max(0.128 * p.stature, 0.194 * p.width);
  f.bar("plinth.drum", "stem", "stone", axis(low), axis(top), [r, r], { taper: 0.875 });
  for (const [k, y] of [low, top - 0.12].entries())
    f.box("plinth.cornice." + String(k), "cap", "stone", axis(y + 0.06), [
      r * 2.12,
      0.12,
      r * 2.12,
    ]);
  const scale = Math.max(0.138 * p.stature, 0.185 * p.width);
  f.box("plinth.sole", "footing", p.figure, axis(top + 0.044), [scale * 2, 0.088, scale * 2]);
  if (p.dedication) {
    const h = Math.min(0.46, (p.drum - 0.24) * 0.81),
      w = r * 1.46;
    const z = r * 0.94 + 0.036,
      y = low + p.drum * 0.5;
    f.box("base.plate", "plaque", "metal", [0, y, z], [w, h, 0.086], { last: 1 });
    for (const s of [-1, 1])
      for (const t of [-1, 1])
        f.box(
          "base.stud." + String(s) + "." + String(t),
          "bolt",
          "trim",
          [s * w * 0.436, y + t * h * 0.35, z + 0.048],
          [0.026, 0.026, 0.015],
          { last: 0 },
        );
    // Three inset text rules give a low-relief dedication from street
    // height. No invented public name or template year is stamped on it.
    for (const [i, length] of [0.51, 0.67, 0.39].entries()) {
      f.box(
        "base.script." + String(i),
        "plaque",
        "trim",
        [0, y + h * (1 - i) * 0.18, z + 0.045],
        [w * length, h * (i === 0 ? 0.069 : 0.036), 0.012],
        { last: 1 },
      );
    }
    f.datum("plate", [0, y, z + 0.043]);
  }
  return top + 0.088;
}

/** Static sculptural stock; no actor, wardrobe or animation component.
 * Body stations are fractions of the chosen sole-to-crown height. Sleeves
 * meet their named elbows even when the orator's gesture is changed. */
class Statue {
  readonly controls = controls;
  /** @param f - Stable local semantic and metric inventory.
   * @param p - The stance, drapery, gesture and stone courses are independent. */
  compose(f: Fixture, p: Sculpture) {
    const h = p.stature,
      base = plinth(f, p),
      finish = p.figure;
    const at = (x: number, t: number, z: number): V => [x * h, base + t * h, z * h];
    const up = (y: number) => at(0, y, 0);
    const hips = 0.088 + 0.024 * p.build,
      shoulder = 0.102 + 0.035 * p.build;
    f.datum("sole", up(0));
    for (const s of [-1, 1]) {
      const k = s === 1 ? "near" : "far",
        z = 0.043 * p.stride * s,
        x = s * 0.071;
      const ankle = at(x, 0.059, z),
        knee = at(x * 0.86, 0.282, z * 0.66 + 0.016);
      f.box(k + ".shoe", "shoe", finish, at(x, 0.019, z + 0.026), [
        h * 0.061,
        h * 0.038,
        h * 0.125,
      ]);
      f.bar(k + ".calf", "leg", finish, ankle, knee, h * 0.023, { taper: 1.75 });
      f.bar(k + ".boot", "shoe", finish, at(x, 0.031, z), at(x, 0.112, z), h * 0.031, {
        taper: 1.11,
      });
      f.bar(k + ".thigh", "leg", finish, knee, at(s * 0.054, 0.532, -0.008), h * 0.042, {
        taper: 1.44,
      });
    }
    // A broad taper, the belt, shoulder yoke and contrasting sash read as
    // a single coat. Cape seams on the rear stay with the bust at all scales.
    f.bar("coat.skirt", "torso", finish, up(0.386), up(0.587), h * hips * 1.09, { taper: 0.79 });
    f.bar("coat.bust", "torso", finish, up(0.564), up(0.783), h * hips * 0.86, { taper: 1.22 });
    f.bar("coat.yoke", "torso", finish, up(0.782), up(0.84), h * hips * 1.05, { taper: 0.51 });
    f.bar("coat.belt", "collar", "trim", up(0.575), up(0.593), h * hips * 0.902, { last: 1 });
    f.bar("coat.neck", "profile", finish, up(0.828), up(0.901), h * 0.035);
    f.bar("coat.collar", "collar", finish, up(0.823), up(0.852), h * 0.054, {
      taper: 0.85,
      last: 1,
    });
    if (p.cloak) {
      const hem = at(0, 0.137, -0.089);
      f.bar(
        "mantle.fold",
        "cloak",
        finish,
        hem,
        at(0, 0.791, -0.058),
        [h * shoulder * 1.12, h * 0.047],
        { taper: 0.83 },
      );
      for (let j = 0; j < p.folds; j++) {
        const x = shoulder * 0.99 * ((2 * j) / (p.folds - 1) - 1);
        f.bar(
          "mantle.rib." + String(j),
          "cloak",
          finish,
          at(x, 0.143, -0.136),
          at(0.684 * x, 0.791, -0.091),
          h * 0.012,
          { last: 1, taper: 0.59, solid: false },
        );
      }
      f.strand(
        "mantle.sash",
        "cloak",
        finish,
        [
          at(-0.083, 0.781, 0.062),
          at(-0.045, 0.73, hips),
          at(0.034, 0.702, hips),
          at(0.088, 0.733, 0.053),
        ],
        h * 0.014,
        1,
      );
    }
    for (const s of [-1, 1]) {
      const id = s < 0 ? "west" : "east";
      const top = at(s * shoulder * 0.78, 0.772, 0);
      const raised = s < 0 && !p.reading;
      const low = p.reading
        ? at(s * 0.132, 0.651, 0.04)
        : raised
          ? at(-0.164 - 0.073 * p.gesture, 0.608 + 0.13 * p.gesture, 0.046)
          : at(0.127, 0.607, 0);
      const palm = p.reading
        ? at(s * 0.083, 0.686, 0.16)
        : raised
          ? at(-0.213 - 0.108 * p.gesture, 0.521 + 0.394 * p.gesture, 0.16)
          : p.staff
            ? at(0.154, 0.582, 0.114)
            : at(0.133, 0.476, 0.045);
      f.bar(id + ".sleeve", "sleeve", finish, top, low, 0.054 * h, { taper: 0.78 });
      f.bar(id + ".elbow", "sleeve", finish, low, palm, 0.042 * h, { taper: 0.615 });
      const blend = (t: number): V => [
        low[0] * (1 - t) + palm[0] * t,
        low[1] * (1 - t) + palm[1] * t,
        low[2] * (1 - t) + palm[2] * t,
      ];
      f.bar(id + ".cuff", "collar", finish, blend(0.68), blend(0.78), h * 0.035, { last: 1 });
      f.bar(id + ".hand", "hand", finish, blend(0.91), blend(1.18), h * 0.029, { taper: 0.81 });
      // The thumb and fingers finish the cast; without them the cuff
      // reads as the exposed end of a dowel from the side of the square.
      const end = blend(1.18);
      f.bar(id + ".fingers", "hand", finish, blend(1.11), blend(1.34), h * 0.024, {
        last: 1,
        taper: 0.54,
      });
      f.bar(
        id + ".thumb",
        "hand",
        finish,
        palm,
        [end[0] - s * h * 0.023, end[1] + h * 0.016, end[2] + h * 0.01],
        h * 0.012,
        { last: 1, taper: 0.76 },
      );
      f.datum(id + "-hand", palm);
      if (p.reading) {
        const a = at(0, 0.721, 0.17),
          b = at(s * 0.112, 0.728, 0.151);
        f.bar(id + ".cover", "book", "trim", a, b, [0.038 * h, 0.063 * h]);
        f.bar(
          id + ".pages",
          "book",
          "stone",
          at(0, 0.726, 0.173),
          at(s * 0.109, 0.733, 0.153),
          [0.037 * h, 0.058 * h],
          { last: 1 },
        );
      }
    }
    if (p.staff && !p.reading) {
      f.bar("wand.stem", "staff", finish, at(0.109, 0, 0.105), at(0.162, 0.688, 0.116), h * 0.009, {
        solid: false,
      });
      f.bar(
        "wand.tip",
        "cap",
        "trim",
        at(0.162, 0.678, 0.116),
        at(0.166, 0.724, 0.117),
        h * 0.017,
        { last: 1, taper: 0.54 },
      );
    }
    const lean = p.reading ? 0.025 : 0.009;
    const crown = (t: number, y: number) => at(0, t, lean + y);
    f.bar("head.chin", "profile", finish, crown(0.857, 0.011), crown(0.915, 0.001), 0.032 * h, {
      taper: 1.664,
    });
    f.bar("head.face", "face", finish, crown(0.91, 0.002), crown(0.96, 0), h * 0.053, {
      taper: 0.97,
    });
    f.bar("head.crown", "hair", finish, crown(0.956, 0), crown(0.991, 0), h * 0.055, {
      taper: 0.66,
    });
    f.bar("head.hair", "hair", finish, crown(0.984, -0.002), crown(1, -0.003), h * 0.044, {
      taper: 0.38,
      last: 1,
    });
    f.bar("head.nose", "face", finish, crown(0.899, 0.062), crown(0.94, 0.05), h * 0.011, {
      taper: 0.553,
      last: 1,
    });
    f.bar(
      "head.lip",
      "face",
      finish,
      at(-0.018, 0.889, lean + 0.052),
      at(0.018, 0.889, lean + 0.052),
      h * 0.0036,
      { last: 1 },
    );
    f.datum("face", crown(0.924, 0.054));
    for (const s of [-1, 1]) {
      f.bar(
        "head.brow." + String(s),
        "face",
        finish,
        at(0.006 * s, 0.932, lean + 0.052),
        at(0.039 * s, 0.937, lean + 0.038),
        0.006 * h,
        { last: 0, taper: 0.4 },
      );
      f.bar(
        "head.ear." + String(s),
        "profile",
        finish,
        at(0.051 * s, 0.9, lean),
        at(0.053 * s, 0.928, lean - 0.003),
        0.008 * h,
        { last: 1, taper: 1.18 },
      );
    }
  }
}

export default register(new Statue(), {
  id: "statue",
  name: "Figurative monument",
  category: "Civic landmarks",
  kg: 4300,
  sheet: new URL("./examples.jpg", import.meta.url).href,
  description:
    "A static, original sculpture with separate stance, cloak, book, staff, gesture, casting and pedestal.",
  examples: [
    ["Orator", "Green metal cloak over circular granite courses.", {}],
    [
      "Scholar",
      "Stone reader on a low square pedestal.",
      {
        reading: true,
        figure: "stone",
        stature: 2.07,
        drum: 0.86,
        round: false,
        stone: 0xd7ccad,
        folds: 11,
        steps: 2,
      },
    ],
    [
      "Wayfarer",
      "Wide stance, pointing hand and survey staff.",
      {
        staff: true,
        gesture: 0.42,
        stride: 0.96,
        cloak: false,
        figure: "trim",
        trim: 0x8b683e,
        steps: 4,
        stone: 0xb9b0a2,
        round: false,
        build: 0.77,
      },
    ],
    [
      "Lookout",
      "Pale stepped drum with a brushed silhouette.",
      {
        staff: true,
        gesture: 0.92,
        stature: 3.42,
        drum: 1.78,
        folds: 6,
        build: 0.31,
        width: 3.44,
        steps: 4,
        metal: 0x464848,
        trim: 0xb39c72,
        stone: 0xcdc6b9,
      },
    ],
  ],
});
