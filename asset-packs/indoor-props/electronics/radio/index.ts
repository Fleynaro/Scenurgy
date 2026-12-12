import { article } from "../../technical/builder";

/** Portable receiver with vernier dial, pierced grille, tuning knobs, carrying loop and telescopic aerial. The recipe uses right-handed millimetres, +Y up.
 * Presets below are complete, editable combinations after common defaults are applied. */
export default article({
  id: "radio",
  name: "Radio receiver",
  description:
    "Portable receiver with vernier dial, pierced grille, tuning knobs, carrying loop and telescopic aerial.",
  category: "Electronics",
  axes: {
    width: [170, 530, 325, 1, "mm", "Width across the front."],
    height: [102, 320, 196, 1, "mm", "Cabinet height."],
    depth: [55, 220, 110, 1, "mm", "Front to rear cabinet depth."],
    slats: [5, 22, 13, 1, "", "Raised grille bars."],
    knobs: [1, 5, 2, 1, "", "Independent knobs below the dial."],
    dialHeight: [20, 69, 42, 1, "mm", "Dial height before fitting into the upper half."],
    handle: [0, 88, 49, 1, "mm", "Clear handle height. Zero removes the handle."],
    aerial: [0, 370, 121, 1, "mm", "Extended antenna height."],
  },
  examples: [
    [
      "Transistor set",
      "Turquoise fascia and a portable arch.",
      { paint: 0x2b807d, trim: 0xe2b773 },
    ],
    [
      "Table receiver",
      "Broad stationary cabinet with no aerial or handle.",
      {
        width: 490,
        height: 265,
        depth: 192,
        knobs: 4,
        slats: 19,
        handle: 0,
        aerial: 0,
        paint: 0x794029,
        trim: 0xd3a568,
      },
    ],
    [
      "Pocket receiver",
      "Small sealed case with a long external aerial.",
      {
        width: 172,
        height: 125,
        depth: 59,
        aerial: 300,
        slats: 7,
        knobs: 1,
        handle: 0,
        paint: 0x30405a,
        trim: 0xf38153,
      },
    ],
  ],
  make(g, p) {
    const { width: w, height: h, depth: d, slats, knobs, dialHeight, handle, aerial } = p;
    const z = d / 2,
      dh = Math.min(dialHeight, h * 0.32);
    g.box("cabinet.body", "shell", [0, h / 2, 0], [w, h, d], 9);
    g.box("grille.cloth", "fabric", [-w * 0.215, h * 0.5, z], [w * 0.49, h * 0.81, 5], 2);
    for (let i = 0; i < slats; i++)
      g.box(
        "grille.slat" + String(i),
        "accent",
        [-w * 0.215, h * (0.12 + (0.76 * (i + 0.5)) / slats), z + 4],
        [w * 0.485, (h * 0.28) / slats, 4],
        0.6,
        1,
      );
    g.box("tuner.window", "dial", [w * 0.256, h * 0.69, z + 3], [w * 0.375, dh, 8], 2);
    for (let i = 0; i < 21; i++)
      g.box(
        "tuner.mark" + String(i),
        "ink",
        [w * (0.091 + (0.33 * i) / 20), h * 0.69, z + 7],
        [1, dh * (i % 5 ? 0.24 : 0.53), 1],
        0,
        0,
      );
    g.box("tuner.needle", "accent", [w * 0.312, h * 0.69, z + 8], [2, dh * 0.85, 1], 0, 1);
    for (let i = 0; i < knobs; i++) {
      const x = w * (0.067 + (0.38 * (i + 0.5)) / knobs),
        r = Math.min((w * 0.16) / knobs, h * 0.126);
      g.rod("controls.base" + String(i), "brass", [x, h * 0.29, z], [x, h * 0.29, z + 9], r);
      g.rod(
        "controls.dial" + String(i),
        "rubber",
        [x, h * 0.29, z + 8],
        [x, h * 0.29, z + 19],
        r * 0.84,
        r * 0.78,
        1,
      );
    }
    // A shallow ellipse would fold its tube at the feet when the requested rise
    // tends to zero. Below that limit keep a constant X derivative with a parabola.
    if (handle)
      g.path(
        "carry.arch",
        "rubber",
        (t) =>
          handle * handle < w * 0.31 * 8
            ? [w * 0.62 * (t - 0.5), h + 4 * handle * t * (1 - t), 0]
            : [-w * 0.31 * Math.cos(t * Math.PI), h + handle * Math.sin(t * Math.PI), 0],
        6,
      );
    if (aerial)
      g.rod(
        "tuner.aerial",
        "steel",
        [w * 0.4, h, -d * 0.3],
        [w * 0.4 + aerial * 0.18, h + aerial, -d * 0.3],
        3,
        1.35,
      );
  },
});
