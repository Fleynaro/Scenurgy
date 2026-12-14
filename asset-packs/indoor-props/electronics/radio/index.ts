import { selector } from "../../technical/actuators";
import { article } from "../../technical/builder";
import { detents } from "../../technical/detents";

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

    if (!g.interactive) return;
    // The dial window spans 0.091w..0.421w; the original needle is not at
    // its midpoint. Link the first knob to that exact mechanical vernier.
    const initial = 221 / 330;
    const tx = w * (0.067 + 0.19 / knobs),
      knob = Math.min((w * 0.16) / knobs, h * 0.126);
    g.box(
      "controls.index",
      "dial",
      [tx, h * 0.29 + knob * 0.45, z + 19.5],
      [knob * 0.1, knob * 0.5, 1.2],
      0,
      1,
    );
    const twist = {
      kind: "hinge" as const,
      pivot: [tx, h * 0.29, z] as const,
      axis: [0, 0, 1] as const,
      radians: -Math.PI * 1.5,
    };
    g.joint(
      {
        path: ["tuner"],
        id: "tune",
        label: "Tuning needle",
        initial,
        durationTicks: 72,
        stops: detents(
          Array.from({ length: 21 }, (_, i) => "Mark " + String(i + 1)),
          initial,
        ),
        motions: [
          { kind: "translate", root: "tuner.needle", delta: [w * 0.33, 0, 0] },
          { root: "controls.dial0", ...twist },
          { root: "controls.index", ...twist },
        ],
      },
      1,
    );
    // A cabinet without a mast, or with just its short terminal, cannot
    // telescope. Shorten only along the tilted mast and keep the foot fixed.
    if (aerial > 12)
      g.joint({
        path: ["tuner"],
        id: "extend",
        label: "Aerial",
        initial: 1,
        durationTicks: 47,
        stops: detents(["Nested", "Half", "Extended"]),
        motions: [
          {
            root: "tuner.aerial",
            kind: "axialScale",
            anchor: [w * 0.4, h, -d * 0.3],
            axis: [0.18, 1, 0],
            initialScale: Math.max(12 / aerial, 0.16),
            finalScale: 1,
          },
        ],
      });

    for (let i = 1; i < knobs; i++)
      selector(
        g,
        "controls.dial" + String(i),
        "Auxiliary dial " + String(i),
        [w * (0.067 + (0.38 * (i + 0.5)) / knobs), h * 0.29, z + 19],
        knob * 0.84,
      );
    g.display("tuner.window", "Dial backlight", "dial", 0, 0.73, 0xffbd67);
  },
});
