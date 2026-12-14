import { design } from "../../home/design";
import { samples, tau, type P } from "../../home/forge";

export default design({
  id: "curtain",
  category: "soft-goods",
  name: "Draped curtain",
  description:
    "Hanging fabric with adjustable pleats, tieback gather, contrasting hems and individual suspension loops.",
  tags: ["curtain", "drapes", "window", "textile"],
  palette: [0x27566b, 0xb49459, 0xd9b077],
  controls: {
    width: [1430, 531, 2611, "Width along top.", "mm"],
    drop: [2160, 822, 3340, "Length from header to floor.", "mm"],
    folds: [10, 4, 17, "Pleats across the fabric."],
    wave: [64, 14, 118, "Pleat amplitude.", "mm"],
    gather: [39, 0, 78, "Local narrowing at tie.", "%"],
    pull: [17, 0, 56, "Sideways draw at tie.", "%"],
    height: [46, 25, 74, "Tie location from bottom.", "%"],
    hem: [73, 28, 127, "Width of lower border.", "mm"],
    loops: [9, 4, 16, "Suspension rings."],
    rod: [19, 9, 29, "Curtain rod radius.", "mm"],
    tie: [51, 0, 86, "Optional sash width.", "mm"],
  },
  defaultName: "Drawing room",
  examples: [
    [
      "Flat linen",
      "Quiet folds with no tieback.",
      { width: 1760, drop: 2358, wave: 28, gather: 0, pull: 0, tie: 0, body: 0xe3d3b1, folds: 7 },
    ],
    [
      "Stage drape",
      "Deep folds drawn strongly to one side.",
      {
        width: 1955,
        drop: 2781,
        wave: 107,
        gather: 70,
        pull: 37,
        folds: 14,
        body: 0x811b37,
        trim: 0xd7aa44,
      },
    ],
  ],
  draw(f, p) {
    const { width: w, drop: h, wave: a, rod: r } = p;
    const y = p.height * 0.01;
    // The Gaussian weight reaches exactly one at the tie. Taper it at both
    // ends so every top loop is still seated on the support rod.
    const point = (u: number, v: number, offset = 0): P => {
      const t = Math.exp(-29 * (v - y) ** 2) * Math.min(1, (1 - v) * 6, v * 6);
      return [
        w * ((u - 0.5) * (1 - p.gather * 0.01 * t) - p.pull * 0.01 * t),
        h * v,
        offset + a * (1 - 0.62 * t) * Math.sin(u * p.folds * tau),
      ];
    };
    const cols = p.folds * ([10, 6, 3] as const)[f.level];
    f.sheet("cloth", "cloth", f.steps, cols, (u, v) => point(v, u));
    f.sheet("hem", "lining", 2, cols, (u, v) => point(v, (u * p.hem) / h, 2.5));
    if (p.tie) f.sheet("sash", "seam", 2, cols, (u, v) => point(v, y + ((u - 0.5) * p.tie) / h, 3));
    f.rod("rod", "edge", [-w * 0.57, h + r * 2, 0], [w * 0.57, h + r * 2, 0], r, r, f.sides);
    // Connect each loop to the actual cloth sample below it, including the
    // depth of the local fold, not just its projected X coordinate.
    for (let i = 0; i < p.loops; i++) {
      const root = point(i / (p.loops - 1), 1);
      f.tube(
        "ring." + String(i),
        "edge",
        samples(
          f.steps,
          (t) =>
            [root[0], h + r * 2 + r * 1.5 * Math.cos(t * tau), r * 1.5 * Math.sin(t * tau)] as P,
        ),
        4,
        Math.max(4, f.wire / 2),
        false,
      );
      f.rod("tab." + String(i), "lining", root, [root[0], h + 0.5 * r, 0], 7);
    }

    if (f.live) {
      // Project each hanger onto its new point along the stationary rod.
      // The fabric gathers, but rings and tabs translate rigidly. The
      // tightest pack still has enough pitch for the 14 mm wide tabs.
      const pack = Math.max(0.19, (15 * (p.loops - 1)) / w);
      const cloth = ["cloth", "hem", ...(p.tie ? ["sash"] : [])];
      f.live.add({
        id: "open",
        path: ["drape"],
        label: "Draw curtain",
        initial: 0,
        durationTicks: 85,
        outputs: [
          ...cloth.map((part) => ({
            part,
            kind: "axialScale" as const,
            anchor: [-w / 2, 0, 0] as P,
            axis: [1, 0, 0] as P,
            initialScale: 1,
            finalScale: pack,
          })),
          ...Array.from({ length: p.loops }, (_, i) =>
            ["ring.", "tab."].map((key) => ({
              part: key + String(i),
              kind: "translate" as const,
              delta: [(w * (pack - 1) * i) / (p.loops - 1), 0, 0] as P,
            })),
          ).flat(),
        ],
      });
    }
  },
});
