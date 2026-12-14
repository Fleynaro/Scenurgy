import { design } from "../../home/design";
import { around, origin, pair, samples, tau, type P } from "../../home/forge";

export default design({
  id: "laundry-basket",
  category: "housekeeping",
  name: "Laundry basket",
  description: "A woven open basket with upright reeds, crossing bands and twin ear loops.",
  tags: ["wicker", "laundry", "hamper"],
  palette: [0xb58550, 0x6a442b, 0xe4bd7a],
  controls: {
    radius: [277, 175, 388, "Long radius at the opening.", "mm"],
    oval: [71, 54, 97, "Short axis share.", "%"],
    base: [77, 61, 93, "Standing width relative to lip.", "%"],
    height: [314, 183, 471, "Height to the rolled edge.", "mm"],
    uprights: [24, 12, 38, "Upright reed count."],
    courses: [11, 5, 16, "Wicker row count."],
    coverage: [67, 42, 88, "Row width as a fraction of pitch.", "%"],
    gauge: [7, 4, 11, "Upright radius.", "mm"],
    loop: [57, 29, 83, "Handle rise.", "mm"],
  },
  defaultName: "Wicker hamper",
  examples: [
    [
      "Market trug",
      "Broad low basket with open weave.",
      { height: 213, radius: 332, base: 68, courses: 7, coverage: 43, loop: 77, body: 0xca9e67 },
    ],
    [
      "Linen hamper",
      "Tall rounded profile with a tight weave.",
      {
        height: 443,
        radius: 203,
        base: 90,
        oval: 95,
        courses: 16,
        coverage: 86,
        body: 0x704426,
        accent: 0x3a2920,
      },
    ],
  ],
  draw(f, p) {
    const { radius: r, height: h, gauge: w } = p;
    const q = p.oval * 0.01,
      b = r * p.base * 0.01;
    const point = (a: number, t: number, offset = 0): P => {
      const u = b + (r - b) * t + offset;
      return [u * Math.cos(a), t * h, q * u * Math.sin(a)];
    };
    f.cyl("bottom", "wood", b, 0, 9, origin, b, q);
    around(p.uprights, (a, i) => {
      f.rod(
        "upright." + String(i),
        "handle",
        point(a, 0),
        point(a, 1),
        w,
        w,
        f.level === 0 ? 8 : 4,
      );
    });
    // A whole number of weave periods closes the seam for odd stake counts.
    // Distant levels keep each receiving strip but drop the radial undulation.
    for (let i = 0; i < p.courses; i++) {
      const n = f.level === 0 ? p.uprights * 2 : f.sides;
      f.sheet("weft." + String(i), i % 3 ? "wood" : "inlay", 1, n, (u, v) => {
        const shift =
          f.level === 0 ? Math.cos(v * Math.ceil(p.uprights / 2) * tau + i * Math.PI) * w : 0;
        return point(v * tau, (i + 0.5 + ((u - 0.5) * p.coverage) / 100) / p.courses, shift);
      });
    }
    f.ring("rim", "handle", r, h, w + 2, origin, q);
    for (const s of pair)
      f.tube(
        "grip." + String(s),
        "handle",
        samples(
          f.steps,
          (t) =>
            [
              r * 0.32 * Math.cos(t * Math.PI),
              h + p.loop * Math.sin(t * Math.PI),
              s * r * q * 0.95,
            ] as P,
        ),
        w + 1,
      );
  },
});
