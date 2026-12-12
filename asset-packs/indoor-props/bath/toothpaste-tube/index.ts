import { design } from "../../home/design";
import { around, orbit, origin, tau, type P } from "../../home/forge";

export default design({
  id: "toothpaste-tube",
  category: "bath",
  name: "Toothpaste tube",
  description: "A capped squeeze tube that flattens continuously toward its sealed tail.",
  tags: ["bath", "tube", "toothpaste"],
  palette: [0xe9e6d6, 0x286371, 0xd7543b],
  controls: {
    radius: [23, 15, 31, "Round shoulder radius.", "mm"],
    height: [157, 103, 212, "Body length.", "mm"],
    cap: [26, 14, 39, "Standing cap height.", "mm"],
    neck: [62, 42, 84, "Cap diameter relative to body.", "%"],
    flatten: [64, 31, 94, "Rate of flattening.", "%"],
    seam: [8, 4, 13, "Sealed edge height.", "mm"],
    label: [34, 16, 57, "Fraction of body covered by label.", "%"],
    bands: [2, 0, 4, "Stripes below label."],
    ribs: [12, 0, 21, "Cap grip ridges."],
  },
  defaultName: "Striped tube",
  examples: [
    [
      "Travel tube",
      "Short body and a substantial seam.",
      { height: 118, radius: 17, cap: 18, seam: 12, accent: 0x78405b, trim: 0xdea555 },
    ],
    [
      "Family tube",
      "Wide body with a tall cap and broad print.",
      { radius: 29, height: 185, neck: 72, cap: 35, label: 53, bands: 3, accent: 0x285178 },
    ],
  ],
  draw(f, p) {
    const { radius: r, height: h, cap: c } = p;
    const n = (r * p.neck) / 100,
      b = c + 14;
    f.cyl("cap", "grip", n, 0, c);
    if (f.level < 2)
      around(p.ribs, (a, i) => {
        f.rod("knurl." + String(i), "stripe", orbit(n, 3, a), orbit(n, c - 3, a), 1.2);
      });
    f.cyl("shoulder", "resin", n * 0.82, c, b, origin, r);
    // Flatten Z as X spreads. Printing uses the same function so the label
    // conforms even when the rate of collapse is edited after a preset.
    const surface = (t: number, a: number, offset = 0): P => {
      const k = t ** (3.5 - p.flatten * 0.029);
      return [
        (r * (1 + 0.45 * k) + offset) * Math.cos(a),
        b + h * t,
        (r * (1 - k) + k * 1.5 + offset) * Math.sin(a),
      ];
    };
    f.sheet("body", "resin", f.steps, f.sides, (t, v) => surface(t, v * tau));
    f.sheet("label", "grip", f.steps / 2, f.sides, (t, v) =>
      surface(0.29 + t * p.label * 0.01, v * tau, 0.45),
    );
    for (let i = 0; i < p.bands; i++)
      f.sheet("stripe." + String(i), "stripe", 1, f.sides, (t, v) =>
        surface(0.067 + 0.05 * i + t * 0.026, v * tau, 0.6),
      );
    f.panel("crimp", "resin", [0, b + h + p.seam / 2, 0], [r * 2.98, p.seam, 4.5], 1.9);
  },
});
