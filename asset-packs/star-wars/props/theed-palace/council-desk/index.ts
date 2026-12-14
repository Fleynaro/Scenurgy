import { model } from "../model";
import { arc, block, curve } from "../profiles";

/** A real concave opening faces the seated occupant at -Z; the raised
 * curved top terminates in two independent, rectangular stone returns. */
export const desk = model(
  "council-desk",
  "Council desk",
  "Swept marble tribunal, open on the occupant side, with a dark tapered apron.",
  [3.22, 0.86, 1.7],
  { stone: 0xb59b70, trim: 0xa68952, dark: 0x403327 },
  {
    cutout: [0.48, 0.37, 0.64, 0.01, "Inner opening fraction"],
    radius: [0.345, 0.31, 0.395, 0.001, "Bow half-span"],
    slab: [0.096, 0.06, 0.16, 0.001, "Slab thickness"],
    returnDepth: [0.37, 0.31, 0.49, 0.01, "Side pier depth"],
    endWidth: [0.221, 0.212, 0.285, 0.001, "End cap width"],
    cone: [true, "Projecting apron"],
    taper: [0.06, 0.04, 0.62, 0.01, "Apron toe width"],
    vein: [true, "Top inlay"],
    base: [true, "Shoe moulding"],
  },
  [
    ["Royal council", "Concave stone desk with a pointed charcoal apron.", {}],
    [
      "Blue onyx",
      "A broad blue-green slab with a heavier apron.",
      { stone: 0x436570, dark: 0x243033, trim: 0xd9ae61, slab: 0.14, taper: 0.46, cutout: 0.57 },
    ],
    [
      "Audience rail",
      "Open front and shallow returns, without metallic stringing.",
      { width: 3.86, depth: 1.24, cone: false, vein: false, base: false, stone: 0xc0b294 },
    ],
  ],
  (d, p) => {
    const a = p.radius,
      h = 1 - p.slab,
      z = -0.24;
    const sweep = (r: number, inner: number, y0: number, y1: number) =>
      arc("plan", [0, z], [a * r, 0.74 * r], [0, Math.PI], inner / r, y0, y1, 40);
    // The load point is halfway across stone, not in the rear cutout.
    d.add("body", "body", "stone", sweep(0.789, p.cutout + 0.029, 0, h), {
      solid: true,
      foot: [0, z + (0.74 * (0.789 + p.cutout + 0.029)) / 2, 340],
    });
    d.add("slab", "top", "stone", sweep(1, p.cutout, h, 1), { solid: true });
    if (p.base)
      d.add("foot", "plinth", "stone", sweep(0.838, p.cutout + 0.016, 0, 0.062), { last: 1 });
    if (p.vein) {
      d.add("fillet", "inset", "trim", sweep(0.962, 0.948, 0.999, 1.001), { last: 1 });
      d.add("bead", "lip", "trim", sweep(0.991, 0.967, h - 0.015, h), { last: 0 });
    }
    if (p.cone) {
      // A ruled, tapered *front* follows the elliptical countertop.
      // A whole cone would penetrate the well, and its upper disk would
      // protrude past the sides. Two inset curves close the dark apron.
      d.add("apron", "skirt", "dark", {
        bend: true,
        rows: curve(32, (t) => {
          const theta = (t - 0.5) * 2.3,
            s = Math.sin(theta),
            c = Math.cos(theta);
          const topX = a * 0.965 * s,
            topZ = z + 0.74 * 0.965 * c;
          const toeX = a * p.taper * s,
            toeZ = 0.443 + 0.039 * c;
          return [
            [toeX, 0.009, toeZ],
            [topX, h, topZ],
            [topX, h, topZ - 0.031],
            [toeX, 0.009, toeZ - 0.031],
          ];
        }),
      });
    }
    for (const side of [-1, 1]) {
      const id = side < 0 ? "left" : "right",
        x = side * (0.5 - p.endWidth / 2);
      const depth = p.returnDepth,
        centre = -0.5 + depth / 2;
      d.add(
        id + ".pier",
        "support",
        "stone",
        block(x, h / 2, centre, p.endWidth * 0.868, h, depth * 0.87, 0.035),
        { solid: true },
      );
      d.add(
        id + ".cap",
        "top",
        "stone",
        block(x, 1 - p.slab * 0.51, centre, p.endWidth, p.slab, depth, 0.062),
      );
      if (p.base)
        d.add(
          id + ".shoe",
          "plinth",
          "stone",
          block(x, 0.035, centre, p.endWidth * 0.977, 0.07, depth * 0.97, 0.062),
          { last: 1 },
        );
      if (p.vein)
        d.add(
          id + ".line",
          "inset",
          "trim",
          block(x, 1 - p.slab * 0.01, centre, p.endWidth * 0.78, 0.003, 0.012),
          { last: 0 },
        );
    }
  },
);
