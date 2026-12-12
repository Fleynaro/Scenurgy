import { design } from "../../home/design";
import { pair, samples, type P } from "../../home/forge";

export default design({
  id: "clothes-hanger",
  category: "housekeeping",
  name: "Clothes hanger",
  description: "A curved wooden hanger with trouser bar, arm shaping and an open metal hook.",
  tags: ["wardrobe", "coat", "hanging"],
  palette: [0xa2683a, 0xbbc5c1, 0xcd9958],
  controls: {
    span: [430, 261, 535, "Distance between arm ends.", "mm"],
    drop: [92, 52, 151, "Fall from neck to shoulders.", "mm"],
    curve: [56, 12, 88, "Steepness of the shoulders.", "%"],
    arm: [15, 9, 22, "Stock radius.", "mm"],
    tip: [77, 53, 100, "Shoulder tip thickness.", "%"],
    hook: [28, 18, 43, "Hook radius.", "mm"],
    wire: [4, 2, 7, "Hook rod radius.", "mm"],
    bar: [7, 0, 12, "Optional trouser rail radius.", "mm"],
    neck: [29, 14, 49, "Exposed hook stem.", "mm"],
  },
  defaultName: "Oak suit hanger",
  examples: [
    [
      "Coat rack",
      "Heavy stock without a lower bar.",
      { span: 487, arm: 21, tip: 98, drop: 109, bar: 0, body: 0x6a4029 },
    ],
    [
      "Child wardrobe",
      "Shortened shoulders and slim crossbar.",
      { span: 306, drop: 67, arm: 11, bar: 5, hook: 21, accent: 0xcd9d5a },
    ],
  ],
  draw(f, p) {
    const { span: w, drop: h, arm: r, hook: q } = p;
    // A quadratic shoulder redirects the tangent near the neck while preserving
    // fixed endpoints where the two arms meet the rail and central hook.
    for (const s of pair)
      f.tube(
        "shoulder." + String(s),
        "wood",
        samples(
          f.steps / 2,
          (t) => [(s * t * w) / 2, r + h * (1 - t) * (1 + p.curve * 0.01 * t), 0] as P,
        ),
        (t) => r * (1 + (p.tip * 0.01 - 1) * t),
      );
    if (p.bar) f.rod("crossbar", "wood", [-w / 2, r, 0], [w / 2, r, 0], p.bar);
    f.cyl("collar", "edge", r * 0.59, r + h, r + h + 9);
    const y = r + h + p.neck;
    f.tube(
      "hook",
      "silver",
      [
        [0, h, 0],
        ...samples(
          f.steps,
          (t) =>
            [
              q * Math.cos(-Math.PI / 2 + 1.53 * Math.PI * t),
              y + q + q * Math.sin(-Math.PI / 2 + 1.53 * Math.PI * t),
              0,
            ] as P,
        ),
      ],
      p.wire,
    );
  },
});
