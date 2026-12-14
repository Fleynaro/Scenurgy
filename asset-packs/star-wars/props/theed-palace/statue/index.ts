import { model } from "../model";
import { arc, block, slab } from "../profiles";

/** An architectural sculpture, carved as a set of sections rather than a
 * costumed body. The dark hood opening is a recessed stone panel. */
export const statue = model(
  "statue",
  "Hooded votive",
  "Chiselled stone, pleated mantle and a slender ceremonial staff for a wall niche.",
  [0.9, 2.54, 0.88],
  { stone: 0xc6b693, dark: 0x605847, trim: 0xa6936b },
  {
    foot: [0.048, 0.03, 0.12, 0.001, "Socle height"],
    flare: [0.397, 0.34, 0.44, 0.001, "Hem spread"],
    taper: [0.277, 0.22, 0.33, 0.001, "Waist spread"],
    folds: [8, 3, 12, 1, "Mantle folds"],
    hood: [0.234, 0.19, 0.28, 0.001, "Hood half-width"],
    opening: [0.136, 0.09, 0.165, 0.001, "Hood opening"],
    staff: [true, "Processional rod"],
    bronze: [false, "Bronze rod"],
    flutes: [true, "Raised pleats"],
  },
  [
    ["Northern Hall", "Pale sentinel carved from one colour of stone.", {}],
    [
      "Ceremonial",
      "Dark mineral folds with a bronze staff.",
      { stone: 0x80705f, dark: 0x2d2b2c, trim: 0x976c34, bronze: true, folds: 12, foot: 0.107 },
    ],
    [
      "Archive niche",
      "Small votive without a rod.",
      { staff: false, hood: 0.267, width: 0.64, height: 1.62, depth: 0.63, folds: 5 },
    ],
  ],
  (d, p) => {
    const w = p.taper,
      b = p.flare,
      r = p.hood;
    d.add("plinth", "plinth", "stone", block(0, p.foot / 2, 0, 0.96, p.foot, 0.94, 0.37), {
      solid: true,
      foot: [0, 0, 490],
    });
    d.add(
      "mantle",
      "robe",
      "stone",
      d.lathe(
        [
          [p.foot, b, 0.336, 0, -0.052],
          [0.38, w + 0.019, 0.294, 0, -0.056],
          [0.56, w, 0.272, 0, -0.07],
          [0.734, 0.355, 0.285, 0, -0.069],
          [0.81, 0.307, 0.245, 0, -0.093],
          [0.845, 0.153, 0.116, 0, -0.095],
        ],
        20,
      ),
      { solid: true },
    );
    if (p.flutes)
      for (let i = 0; i < p.folds; i++) {
        const a = ((i + 0.5) / p.folds - 0.5) * Math.PI * 1.55,
          cu = Math.sin(a),
          v = Math.cos(a);
        const f = 0.21 / p.folds;
        d.add(
          "drape" + String(i),
          "fold",
          "stone",
          d.lathe(
            [
              [p.foot, f, f, cu * b, 0.336 * v - 0.052],
              [0.384, f * 0.81, f * 0.94, cu * (w + 0.017), 0.292 * v - 0.056],
              [0.556, 0.013, 0.013, cu * (w - 0.006), 0.26 * v - 0.07],
            ],
            8,
          ),
          { last: i % 2 ? 0 : 1 },
        );
      }
    // The cowl leans forward as it rises; this silhouette remains readable
    // from behind and leaves the inset in shade beneath the forward brow.
    d.add(
      "cowl",
      "hood",
      "stone",
      d.lathe(
        [
          [0.773, r * 1.35, 0.286, 0, -0.071],
          [0.876, r * 1.1, 0.227, 0, -0.036],
          [0.969, r * 0.8, 0.187, 0, 0.047],
          [1, r * 0.39, 0.103, 0, 0.024],
        ],
        16,
      ),
      { solid: true },
    );
    const a = p.opening;
    d.add(
      "shadow",
      "inset",
      "dark",
      slab(
        [
          [-a * 0.86, 0.798],
          [a * 0.86, 0.798],
          [a, 0.913],
          [0, 0.958],
          [-a, 0.913],
        ],
        0.114,
        0.235,
      ),
    );
    d.add(
      "brow",
      "carving",
      "stone",
      arc("front", [0, 0.877], [a + 0.065, 0.105], [0, Math.PI], 0.76, 0.108, 0.293, d.samples(20)),
    );
    if (d.relief) {
      // Double-carved brow tracing the aperture and an integral turned hem.
      // Both are proud of their parent by less than the plinth overhang.
      const bead = (r: number) =>
        arc(
          "front",
          [0, 0.877],
          [(a + 0.065) * r, 0.105 * r],
          [0, Math.PI],
          0.943,
          0.29,
          0.302,
          d.samples(20),
        );
      d.emboss("brow", bead(0.976));
      if (d.relief === 4) d.emboss("brow", bead(0.836));
      d.emboss(
        "mantle",
        d.lathe(
          [
            [p.foot, b, 0.336, 0, -0.052],
            [p.foot + 0.012, b + 0.014, 0.353, 0, -0.052],
            [p.foot + 0.028, b - 0.002, 0.333, 0, -0.052],
          ],
          24,
        ),
      );
    }
    for (const k of [-1, 1]) {
      const id = k < 0 ? "left" : "right";
      d.add(
        id + ".veil",
        "fold",
        "stone",
        d.lathe(
          [
            [0.772, 0.092, 0.159, k * (a + 0.041), 0.136],
            [0.88, 0.057, 0.098, k * (a + 0.023), 0.2],
          ],
          12,
        ),
      );
      d.add(
        id + ".sleeve",
        "sleeve",
        "stone",
        d.lathe(
          [
            [0.548, 0.077, 0.064, k * 0.319, 0.11],
            [0.609, 0.148, 0.154, k * 0.328, 0.086],
            [0.72, 0.129, 0.192, k * 0.306, -0.014],
            [0.793, 0.091, 0.092, k * 0.247, -0.059],
          ],
          12,
        ),
      );
      d.add(
        id + ".forearm",
        "sleeve",
        "stone",
        d.lathe(
          [
            [0.572, 0.072, 0.072, k * 0.303, 0.183],
            [0.627, 0.132, 0.131, k * 0.293, 0.208],
            [0.703, 0.116, 0.09, k * 0.18, 0.268],
            [0.729, 0.086, 0.093, k * 0.112, 0.314],
          ],
          12,
        ),
      );
      d.add(
        id + ".palm",
        "hands",
        "stone",
        d.lathe(
          [
            [0.707, 0.101, 0.099, k * 0.099, 0.312],
            [0.753, 0.094, 0.076, k * 0.072, 0.331],
            [0.771, 0.052, 0.046, k * 0.035, 0.356],
          ],
          12,
        ),
      );
    }
    if (p.staff)
      d.add(
        "staff",
        "staff",
        p.bronze ? "trim" : "stone",
        d.lathe(
          [
            [p.foot, 0.023, 0.023, 0, 0.381],
            [0.978, 0.023, 0.023, 0, 0.381],
          ],
          12,
        ),
      );
  },
);
