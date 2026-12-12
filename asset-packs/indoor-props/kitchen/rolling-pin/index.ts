import { design } from "../../home/design";
import { pair, samples, type P } from "../../home/forge";

export default design({
  id: "rolling-pin",
  category: "kitchen",
  name: "Rolling pin",
  description:
    "A rolling barrel with contrasting end grain, turned grips and raised bearing collars.",
  tags: ["kitchen", "baking", "dough"],
  palette: [0xd2995f, 0x773e27, 0xebb972],
  controls: {
    length: [285, 170, 450, "Straight barrel length.", "mm"],
    radius: [35, 21, 53, "Barrel radius at its centre.", "mm"],
    taper: [9, 0, 31, "Reduction at the ends.", "%"],
    handle: [96, 55, 149, "Exposed grip length per end.", "mm"],
    grip: [17, 11, 20, "Maximum grip radius.", "mm"],
    waist: [66, 45, 91, "Grip waist radius relative to its end.", "%"],
    collar: [8, 3, 18, "Axle collar width.", "mm"],
    rings: [2, 0, 4, "Burnished rings near the ends."],
  },
  defaultName: "Honey beech",
  examples: [
    [
      "Heavy bakery pin",
      "Large parallel barrel, wide bearing collars and short handles.",
      { length: 387, radius: 47, taper: 0, handle: 69, collar: 17, rings: 3 },
    ],
    [
      "Confectioner",
      "Tapered small barrel with long dark grips.",
      {
        radius: 24,
        length: 219,
        handle: 129,
        grip: 14,
        taper: 23,
        body: 0xdab788,
        accent: 0x482213,
        rings: 1,
      },
    ],
  ],
  draw(f, p) {
    const { length: l, radius: r, grip: g, handle: h, collar: c } = p;
    const x = (a: number): P => [a, r, 0];
    // A common axle keeps both handles coaxial as the barrel tapers. Its full
    // centre radius, not the cap radius, determines table contact.
    const end = r * (1 - p.taper / 100);
    f.tube(
      "roller",
      "wood",
      samples(f.steps, (t) => x((t - 0.5) * l)),
      (t) => r - (r - end) * (2 * t - 1) ** 4,
      f.sides,
    );
    for (const s of pair) {
      const axis = (d: number) => x(s * (l / 2 + d));
      const handle = (t: number) => axis(c + t * h);
      f.rod("bearing." + String(s), "edge", axis(0), axis(c), Math.min(end, g) * 0.88);
      f.tube(
        "grip." + String(s),
        "handle",
        samples(f.steps, handle),
        (t) => g * (p.waist * 0.01 + (1 - p.waist * 0.01) * Math.sin(Math.PI * t * 0.79)),
      );
      for (let i = 0; i < p.rings && f.level < 2; i++) {
        const u = 0.67 + i * 0.07;
        f.rod(
          "ring." + String(s) + "." + String(i),
          "inlay",
          handle(u),
          handle(u + 0.028),
          1.02 * g,
          1.02 * g,
          f.wire,
        );
      }
    }
  },
});
