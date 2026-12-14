import { design } from "../../home/design";
import { pair, samples, tau, type P } from "../../home/forge";

export default design({
  id: "rolled-towel",
  category: "soft-goods",
  name: "Rolled towel",
  description:
    "A tight cloth roll with visible spiral ends, woven edge stripes and an optional central tie.",
  tags: ["towel", "bath", "spa", "cloth"],
  palette: [0xe8d6ba, 0x416577, 0x93612e],
  controls: {
    length: [344, 181, 534, "Roll length.", "mm"],
    radius: [73, 42, 109, "Outer radius.", "mm"],
    turns: [4, 2, 7, "Wound layers."],
    core: [16, 8, 32, "Inside radius relative to outer roll.", "%"],
    hem: [11, 6, 22, "Width of folded selvedge.", "mm"],
    lines: [3, 0, 5, "Stripes per end."],
    tie: [24, 0, 45, "Width of optional centre sash.", "mm"],
    bias: [11, 0, 24, "Offset of sash from middle.", "%"],
  },
  defaultName: "Spa bundle",
  examples: [
    [
      "Hand towel",
      "Short roll and close bands without sash.",
      { length: 213, radius: 58, turns: 5, tie: 0, lines: 4, body: 0xbfcfd4 },
    ],
    [
      "Linen roll",
      "Wide bundle with one contrasting edge.",
      {
        length: 457,
        radius: 89,
        turns: 3,
        hem: 19,
        lines: 1,
        tie: 41,
        body: 0xc99971,
        accent: 0x75393a,
      },
    ],
  ],
  draw(f, p) {
    const { radius: r, length: l } = p;
    const axis = (x: number): P => [x, r, 0];
    f.rod("roll", "cloth", axis(-l / 2), axis(l / 2), r, r, f.sides);
    for (const s of pair) {
      const x = (l * s) / 2;
      f.rod("hem." + String(s), "lining", axis(x), axis(x - s * p.hem), r + 1, r + 1, f.sides);
      // An Archimedean spiral keeps winding spacing constant. The terminal
      // quarter turn never needs a separate cap or a straight radial join.
      if (f.level < 2)
        f.tube(
          "winding." + String(s),
          "lining",
          samples(f.steps * p.turns, (t) => {
            const d = r * (p.core / 100 + (1 - p.core / 100) * t),
              a = t * p.turns * tau;
            return [x + s * 1.5, r + d * Math.cos(a), d * Math.sin(a)] as P;
          }),
          1.75,
          ([6, 4, 3] as const)[f.level],
        );
      for (let i = 0; i < p.lines; i++) {
        const u = x - s * (p.hem + 7 + i * 7);
        f.rod(
          "stripe." + String(s) + "." + String(i),
          "lining",
          axis(u),
          axis(u - s * 3),
          r + 1,
          r + 1,
          f.sides,
        );
      }
    }
    if (p.tie) {
      const x = (l * p.bias) / 100;
      f.rod("sash", "seam", axis(x - p.tie / 2), axis(x + p.tie / 2), r + 2, r + 2, f.sides);
    }
  },
});
