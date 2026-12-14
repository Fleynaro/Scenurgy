import { detents } from "../../technical/detents";
import { article } from "../../technical/builder";
import { turn } from "../../technical/mesh";

/** Desk telephone with raised dial, cradled handset and a swept helical cord. The recipe uses right-handed millimetres, +Y up.
 * Presets below are complete, editable combinations after common defaults are applied. */
export default article({
  id: "rotary-phone",
  name: "Rotary telephone",
  description: "Desk telephone with raised dial, cradled handset and a swept helical cord.",
  category: "Appliances",
  axes: {
    width: [159, 314, 225, 1, "mm", "Width across the telephone base."],
    depth: [153, 342, 229, 1, "mm", "Depth of the base."],
    height: [42, 133, 83, 1, "mm", "Base height."],
    dialRadius: [37, 88, 59, 1, "mm", "Radius of the dial before fitting."],
    holes: [8, 12, 10, 1, "", "Number of finger positions."],
    receiver: [186, 363, 278, 1, "mm", "Overall receiver span before ear caps."],
    lift: [19, 86, 47, 1, "mm", "Height of the handset cradle."],
    coils: [0, 18, 11, 1, "", "Number of cord coils. Zero removes the flex."],
  },
  examples: [
    [
      "Home telephone",
      "Cream case with dark dial and a coiled cord.",
      { paint: 0xd7caac, trim: 0x465051 },
    ],
    [
      "Lacquered exchange",
      "Large dark enamel case with a broad receiver.",
      {
        width: 273,
        depth: 304,
        height: 113,
        dialRadius: 79,
        receiver: 329,
        lift: 59,
        paint: 0x292625,
        trim: 0xb58848,
        metallic: 0.36,
      },
    ],
    [
      "Compact desk set",
      "Short cradle and brightly coloured case.",
      {
        width: 183,
        depth: 185,
        receiver: 204,
        coils: 7,
        lift: 29,
        paint: 0xab3837,
        trim: 0xefe2bb,
      },
    ],
  ],
  make(g, p) {
    const { width: w, depth: d, height: h, dialRadius, holes, receiver, lift, coils } = p;
    const r = Math.min(dialRadius, w * 0.414, d * 0.294),
      y = h + lift,
      z = -d * 0.285;
    g.box("base.housing", "shell", [0, h / 2, 0], [w, h, d], 15);
    g.rod("dial.plate", "accent", [0, h, d * 0.147], [0, h + 12, d * 0.147], r);
    g.rod("dial.label", "dial", [0, h + 12, d * 0.147], [0, h + 15, d * 0.147], r * 0.41);
    for (let i = 0; i < holes; i++) {
      const a = (turn * i) / (holes + 1),
        x = Math.sin(a) * r * 0.718,
        b = d * 0.147 + Math.cos(a) * r * 0.718;
      g.rod(
        "dial.hole" + String(i),
        "ink",
        [x, h + 12, b],
        [x, h + 14, b],
        0.13 * r,
        0.13 * r,
        1,
        true,
      );
    }
    for (const side of [-1, 1]) {
      const x = side * receiver * 0.404;
      g.box(
        "cradle.post" + String(side),
        "shell",
        [side * Math.min(w * 0.36, receiver * 0.304), h + lift / 2, z],
        [26, lift, 39],
        6,
      );
      g.rod("handset.cup" + String(side), "shell", [x, y - 17, z], [x, y + 23, z], 32, 25);
      g.rod("handset.ring" + String(side), "accent", [x, y - 20, z], [x, y - 14, z], 31, 31, 1);
    }
    g.path(
      "handset.bridge",
      "shell",
      (t) => [receiver * 0.808 * (t - 0.5), y + 12 * Math.sin(Math.PI * t), z],
      17,
      20,
    );
    if (coils) {
      // Orient the helix in a plane perpendicular to its diagonal run. Adding an
      // axial sine instead would occasionally fold over a tight turn at small scales.
      const x = -Math.max(w * 0.54, receiver * 0.404 + 7),
        drop = y - h * 0.36,
        run = 0.58 * d,
        len = Math.hypot(drop, run);
      g.rod("cord.plug", "rubber", [-receiver * 0.404, y, z], [x, y, z], 4, 4, 1);
      g.path(
        "cord.flex",
        "rubber",
        (t) => {
          const phase = turn * coils * t,
            s = (7 * Math.sin(phase)) / len;
          return [x + 7 * Math.cos(phase), y - drop * t + run * s, z + run * t + drop * s];
        },
        2.1,
        coils * 16,
        1,
      );
      g.rod(
        "cord.socket",
        "rubber",
        [x, h * 0.36, z + run],
        [-w * 0.47, h * 0.36, z + run],
        4,
        4,
        1,
      );
    }

    if (!g.interactive) return;
    // The centre label stays on its spindle. The asymmetric finger pattern
    // turns one pitch per stop; omit the channel when fine holes disappear.
    g.joint(
      {
        id: "turn",
        path: ["dial"],
        label: "Finger wheel",
        initial: 0,
        durationTicks: 65,
        stops: detents([
          "Rest",
          ...Array.from({ length: holes }, (_, i) => "Position " + String(i + 1)),
        ]),
        motions: [
          "dial.plate",
          ...Array.from({ length: holes }, (_, i) => "dial.hole" + String(i)),
        ].map((root) => ({
          root,
          kind: "hinge",
          pivot: [0, h, d * 0.147],
          axis: [0, 1, 0],
          radians: (turn * holes) / (holes + 1),
        })),
      },
      1,
    );
  },
});
