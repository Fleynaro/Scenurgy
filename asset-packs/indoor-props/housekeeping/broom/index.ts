import { design } from "../../home/design";
import { origin, samples, type P } from "../../home/forge";

export default design({
  id: "broom",
  category: "housekeeping",
  name: "Broom",
  description: "Bound straw reeds in a flared fan with a fitted wooden handle.",
  tags: ["sweep", "straw", "cleaning"],
  palette: [0xc69447, 0x845634, 0xb84928],
  controls: {
    length: [1060, 600, 1460, "Handle length above socket.", "mm"],
    shaft: [14, 9, 22, "Pole radius.", "mm"],
    bristles: [252, 148, 341, "Brush length.", "mm"],
    spread: [234, 130, 359, "Width at the tips.", "mm"],
    bundle: [68, 39, 103, "Width at top of binding.", "mm"],
    tufts: [22, 11, 33, "Reed clusters across the fan."],
    layers: [3, 2, 4, "Depth rows."],
    curl: [19, 0, 55, "Side bend at the tips.", "mm"],
    bands: [3, 1, 5, "Binding row count."],
    cap: [32, 0, 61, "Painted crown length.", "mm"],
  },
  defaultName: "Hearth broom",
  examples: [
    [
      "Village besom",
      "Heavy branches and a long staff.",
      {
        length: 1320,
        bristles: 312,
        bundle: 96,
        spread: 186,
        curl: 36,
        bands: 1,
        body: 0x8a6336,
        accent: 0x56371e,
      },
    ],
    [
      "Pantry brush",
      "Short narrow brush with close bindings.",
      { length: 721, bristles: 166, spread: 178, bundle: 48, bands: 4, trim: 0x338792, cap: 47 },
    ],
  ],
  draw(f, p) {
    const { bristles: h, shaft: r, length: l } = p;
    // Taper thickness and width separately; rows and columns, not draw order,
    // identify each individual tuft even after material batching.
    for (let i = 0; i < p.layers; i++)
      for (let j = 0; j < p.tufts; j++) {
        const u = (j + 0.5) / p.tufts - 0.5,
          z = i - (p.layers - 1) / 2;
        const radius = Math.min(9, (0.59 * p.spread) / p.tufts);
        f.tube(
          "reeds." + String(i) + "." + String(j),
          "straw",
          samples(
            f.steps / 2,
            (t) =>
              [
                u * (p.spread * (1 - t) ** 1.5 + p.bundle * t) + p.curl * (1 - t) ** 2,
                h * t,
                z * (14 - 6 * t) + Math.sin(j * 1.8) * (1 - t) * 3,
              ] as P,
          ),
          (t) => radius * (1 - 0.45 * t),
          ([6, 4, 3] as const)[f.level],
        );
      }
    f.rod("shaft", "handle", [0, h * 0.8, 0], [0, h + l, 0], r);
    f.cyl("socket", "handle", p.bundle * 0.41, h * 0.83, h + 27, origin, r + 4);
    for (let i = 0; i < p.bands; i++) {
      const t = 0.6 + i * 0.067;
      const w = p.spread * (1 - t) ** 1.5 + p.bundle * t;
      f.panel(
        "binding." + String(i),
        "stripe",
        [p.curl * (1 - t) ** 2, h * t, 0],
        [w + 12, 11, p.layers * 12 + 3],
        9,
      );
    }
    if (p.cap) f.cyl("cap", "stripe", r + 1, h + l - p.cap, h + l + 2);
  },
});
