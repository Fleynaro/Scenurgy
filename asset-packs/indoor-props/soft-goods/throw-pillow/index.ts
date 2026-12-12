import { design } from "../../home/design";
import { pair, samples, tau, type P } from "../../home/forge";

export default design({
  id: "throw-pillow",
  category: "soft-goods",
  name: "Throw pillow",
  description:
    "A stuffed cushion with independent puff, corner pinch, inset tuft and contrasting piping.",
  tags: ["cushion", "pillow", "fabric"],
  palette: [0x376466, 0x7bb0a4, 0xdfb362],
  controls: {
    length: [477, 266, 724, "Main seam length.", "mm"],
    width: [413, 221, 654, "Width across the seam.", "mm"],
    puff: [93, 42, 158, "Maximum loft per side.", "mm"],
    pinch: [29, 0, 68, "Corner pull.", "%"],
    tuft: [41, 0, 73, "Depth of the central button depression.", "%"],
    button: [17, 0, 31, "Button radius.", "mm"],
    cord: [5, 1, 9, "Seam cord radius.", "mm"],
    crease: [8, 0, 17, "Ripple amplitude.", "%"],
    folds: [6, 3, 11, "Number of gather ripples."],
  },
  defaultName: "Velvet cushion",
  examples: [
    [
      "Bolster pillow",
      "Oblong shallow cushion without a centre button.",
      { length: 631, width: 279, puff: 68, button: 0, tuft: 0, body: 0x8a5436, trim: 0xe4ccaf },
    ],
    [
      "Tufted silk",
      "High loft with a deep central pinch and thick piping.",
      {
        length: 381,
        width: 399,
        puff: 129,
        tuft: 71,
        button: 28,
        cord: 7,
        body: 0x903548,
        trim: 0xcfa450,
      },
    ],
  ],
  draw(f, p) {
    const { length: l, width: w, puff: h } = p;
    // A shared sine envelope vanishes exactly at all four seams. Opposite
    // corners narrow toward the centre without collapsing at maximum pinch.
    const surface = (u: number, v: number, s: number): P => {
      const a = 2 * u - 1,
        b = 2 * v - 1,
        edge = Math.max(0, (1 - a * a) * (1 - b * b));
      const gather = 1 + p.crease * 0.01 * Math.sin(tau * p.folds * u) * b * b;
      const fill =
        h * edge ** 0.52 * (1 - p.tuft * 0.01 * Math.exp(-12 * (a * a + b * b))) * gather;
      return [
        0.5 * l * a * (1 - p.pinch * 0.002 * (1 - b * b)),
        h + s * fill,
        0.5 * w * b * (1 - p.pinch * 0.002 * (1 - a * a)),
      ];
    };
    for (const s of pair) {
      f.sheet(
        "cover." + String(s),
        s === 1 ? "cloth" : "lining",
        f.sides,
        f.sides,
        (u, v) => surface(s === 1 ? 1 - u : u, v, s),
        false,
      );
      const k = (s + 1) / 2;
      f.tube(
        "long-pipe." + String(s),
        "seam",
        samples(f.steps, (t) => surface(t, k, 1)),
        p.cord,
      );
      f.tube(
        "short-pipe." + String(s),
        "seam",
        samples(f.steps, (t) => surface(k, t, 1)),
        p.cord,
      );
    }
    if (p.button) f.orb("button", "seam", surface(0.5, 0.5, 1), [p.button, 6, p.button], true);
  },
});
