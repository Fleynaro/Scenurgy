import { article } from "../../technical/builder";

/** Flat brush with tapering wooden stem, metal ferrule, crimp ribs and individually grouped bristles. The recipe uses right-handed millimetres, +Y up.
 * Presets below are complete, editable combinations after common defaults are applied. */
export default article({
  id: "paintbrush",
  name: "Paintbrush",
  description:
    "Flat brush with tapering wooden stem, metal ferrule, crimp ribs and individually grouped bristles.",
  category: "Workshop",
  axes: {
    handle: [77, 235, 141, 1, "mm", "Wooden handle length."],
    thickness: [8, 32, 17, 1, "mm", "Thickness through the ferrule."],
    width: [19, 126, 66, 1, "mm", "Width of the bristle bundle."],
    hair: [24, 104, 56, 1, "mm", "Length of the visible bristles."],
    ferrule: [18, 74, 39, 1, "mm", "Length of the folded metal band."],
    strands: [4, 30, 15, 1, "", "Separate longitudinal groups in the bristle bundle."],
    spread: [0.7, 1.4, 1.08, 0.01, "", "Ratio between end width and ferrule width."],
    ridges: [0, 6, 3, 1, "", "Raised crimps on the metal band."],
  },
  examples: [
    [
      "Flat brush",
      "Wide light bristles and a coloured lacquered handle.",
      { paint: 0x387667, trim: 0xe8c691 },
    ],
    [
      "Varnish brush",
      "Broad soft bundle and a short handle.",
      {
        width: 106,
        handle: 104,
        hair: 81,
        strands: 24,
        spread: 1.24,
        paint: 0x815140,
        trim: 0x654538,
      },
    ],
    [
      "Detail brush",
      "Fine taper with narrow ferrule and long stem.",
      {
        width: 24,
        handle: 210,
        thickness: 11,
        hair: 36,
        spread: 0.78,
        strands: 7,
        paint: 0x893331,
        trim: 0xf5d693,
      },
    ],
  ],
  make(g, p) {
    const { handle: l, thickness: t, width: w, hair, ferrule: f, strands, spread, ridges } = p;
    g.rod("shaft.handle", "shell", [-l, 0, 0], [0, 0, 0], t * 0.64, t * 0.46);
    g.box("head.ferrule", "steel", [f / 2, 0, 0], [f, t, w], 2.1);
    g.box(
      "head.base",
      "accent",
      [f + hair * 0.36, 0, 0],
      [hair * 0.74, t * 0.83, w * Math.min(1, spread) * 0.94],
      2,
    );
    for (let i = 0; i < ridges; i++)
      g.box(
        "head.crimp" + String(i),
        "steel",
        [(f * (i + 0.5)) / ridges, 0, 0],
        [1.8, t + 2.3, w + 1],
        0.6,
        1,
      );
    // Each row flares along its own centreline. Hair length alternates slightly at
    // the free end, leaving a soft brush silhouette without thousands of fibres.
    for (let i = 0; i < strands; i++) {
      const z = w * ((i + 0.5) / strands - 0.5);
      g.strip(
        "bundle.tuft" + String(i),
        "accent",
        [f - 1, 0, z],
        [f + hair * (1 - 0.045 * (i % 3)), 0, z * spread],
        (w / strands) * Math.max(1, spread),
        t * (0.88 + 0.035 * (i % 3)),
        0.8,
      );
    }
  },
});
