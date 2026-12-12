import { design } from "../../home/design";
import { samples, tau, type P } from "../../home/forge";

export default design({
  id: "pitcher",
  category: "tableware",
  name: "Pitcher",
  description: "An earthen jug with a locally pulled ceramic lip and mounted handle.",
  tags: ["jug", "clay", "water", "serving"],
  palette: [0xad6841, 0x56412e, 0xf6dfaf],
  controls: {
    radius: [89, 59, 123, "Belly radius.", "mm"],
    height: [214, 144, 299, "Height before forming the lip.", "mm"],
    waist: [64, 44, 82, "Neck radius relative to belly.", "%"],
    lip: [39, 13, 61, "Forward projection.", "mm"],
    lipLift: [17, 0, 34, "Peak lip lift.", "mm"],
    pinch: [6, 3, 17, "Concentration of the pouring arc."],
    handle: [55, 31, 84, "Loop extension.", "mm"],
    grip: [8, 5, 13, "Ear cross section.", "mm"],
    bands: [3, 0, 5, "Waist stripe count."],
  },
  defaultName: "Terracotta jug",
  examples: [
    [
      "Oil jug",
      "Tall neck with a tightly pinched pourer.",
      { height: 259, waist: 44, pinch: 15, lip: 25, handle: 44, bands: 1, body: 0x636742 },
    ],
    [
      "Water server",
      "Broad mouth and pulled lip.",
      {
        height: 161,
        radius: 102,
        waist: 75,
        pinch: 4,
        lip: 51,
        lipLift: 13,
        handle: 61,
        bands: 4,
        body: 0x327074,
        accent: 0x255a5a,
      },
    ],
  ],
  draw(f, p) {
    const { radius: r, height: h } = p;
    const n = (r * p.waist) / 100;
    f.turn("body", "ceramic", [
      [0, 0],
      [0.7 * r, 0],
      [0.94 * r, h * 0.19],
      [r, h * 0.45],
      [r * 0.92, h * 0.59],
      [n, 0.8 * h],
      [n - 5, 0.8 * h],
      [r * 0.92 - 5, 0.59 * h],
      [r - 5, h * 0.45],
      [r * 0.94 - 5, h * 0.19],
      [0.7 * r, 6],
      [0, 6],
    ]);
    // Only the front arc lifts, while the first section still meets the waist.
    const mouth = (t: number, a: number): P => {
      const pull = Math.max(0, Math.cos(a)) ** p.pinch * t * t;
      const q = n * (1 + 0.12 * t);
      return [
        q * Math.cos(a) + p.lip * pull,
        h * (0.8 + 0.2 * t) + p.lipLift * pull,
        q * Math.sin(a),
      ];
    };
    f.sheet("neck", "ceramic", f.steps / 2, f.sides, (t, u) => mouth(t, u * tau));
    f.tube(
      "lip",
      "glaze",
      samples(f.sides, (t) => mouth(1, t * tau)),
      3.5,
      f.wire,
      false,
    );
    f.tube(
      "loop",
      "slip",
      samples(
        f.steps,
        (t) =>
          [
            -n - (r - n) * t - p.handle * Math.sin(Math.PI * t),
            h * (0.69 + 0.234 * Math.cos(Math.PI * t)),
            0,
          ] as P,
      ),
      p.grip,
    );
    for (let i = 0; i < p.bands && f.level < 2; i++) {
      const t = 0.1 + i * 0.17;
      f.ring("line." + String(i), "glaze", r * (1 - 0.08 * t), h * (0.45 + 0.14 * t), 1.35);
    }
  },
});
