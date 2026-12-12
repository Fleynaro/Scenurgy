import { design } from "../../home/design";
import { pair, samples, type P } from "../../home/forge";

export default design({
  id: "grater",
  category: "kitchen",
  name: "Box grater",
  description:
    "A tapered four-face grater with a standing rim, continuous handle and banks of raised teeth.",
  tags: ["grater", "kitchen", "shredder"],
  palette: [0xb4bdc4, 0x31463c, 0xd8b16c],
  controls: {
    width: [114, 83, 176, "Width at the standing rim.", "mm"],
    span: [84, 56, 123, "Base depth along Z.", "mm"],
    height: [175, 114, 234, "Working face height.", "mm"],
    taper: [24, 8, 39, "Width and depth lost toward the top.", "%"],
    rows: [8, 4, 11, "Rows of raised teeth per broad face."],
    columns: [6, 3, 8, "Teeth per row."],
    pitch: [61, 30, 84, "Tooth opening relative to available pitch.", "%"],
    handle: [39, 24, 72, "Carry loop clearance.", "mm"],
    grip: [8, 5, 11, "Radius of the coated loop.", "mm"],
    foot: [11, 6, 18, "Rubber skirt height.", "mm"],
  },
  defaultName: "Box grater",
  examples: [
    [
      "Fine shredder",
      "Tall slim body with close small teeth.",
      {
        width: 97,
        span: 72,
        height: 221,
        taper: 16,
        rows: 11,
        columns: 7,
        pitch: 42,
        accent: 0x82332b,
      },
    ],
    [
      "Market grater",
      "Wide shallow body with sparse large teeth.",
      {
        width: 154,
        span: 103,
        height: 148,
        rows: 5,
        columns: 5,
        pitch: 74,
        taper: 33,
        handle: 54,
        accent: 0x724420,
      },
    ],
  ],
  draw(f, p) {
    const { width: w, span: d, height: h, taper: k, foot: y } = p;
    const factor = (u: number) => 1 - (u * k) / 100;
    f.panel("boot", "grip", [0, y / 2, 0], [w + 7, y, d + 7], 6);
    f.panel("cap", "edge", [0, y + h, 0], [w * factor(1) + 4, 6, d * factor(1) + 4], 5);
    // Face coordinates use the same taper function as the raised half-tubes.
    // At distance the tooth bank becomes sub-pixel, so skip it before sampling.
    for (const s of pair) {
      const face = (u: number, v: number): P => [
        (v - 0.5) * w * factor(u),
        y + u * h,
        s * d * 0.5 * factor(u),
      ];
      f.sheet("broad." + String(s), "steel", 1, 1, face);
      f.sheet("narrow." + String(s), "steel", 1, 1, (u, v) => [
        s * w * 0.5 * factor(u),
        y + h * u,
        (v - 0.5) * d * factor(u),
      ]);
      if (f.level === 2) continue;
      for (let i = 0; i < p.rows; i++)
        for (let j = 0; j < p.columns; j++) {
          const u = (i + 1) / (p.rows + 1),
            v = (j + 1) / (p.columns + 1);
          const a = (p.pitch * 0.005) / (p.columns + 1);
          const rise = (h * 0.44) / (p.rows + 1);
          const key = String(s) + "." + String(i) + "." + String(j);
          f.sheet("tooth." + key, "steel", 1, f.level === 0 ? 6 : 3, (t, b) => {
            const [x, Y, z] = face(u + (t * rise) / h, v + (2 * b - 1) * a);
            return [x, Y, z + s * (0.3 + 3 * (1 - t) * Math.sin(b * Math.PI))];
          });
          const [x, Y, z] = face(u, v);
          f.panel("mouth." + key, "iron", [x, Y - 0.75, z], [a * w * factor(u) * 1.68, 2, 2.5]);
        }
    }
    f.tube(
      "carry",
      "grip",
      samples(
        f.steps,
        (t) =>
          [
            w * 0.39 * factor(1) * Math.cos(t * Math.PI),
            y + h + p.handle * Math.sin(t * Math.PI),
            0,
          ] as P,
      ),
      p.grip,
    );
  },
});
