import { push } from "../../technical/actuators";
import { article } from "../../technical/builder";
import { detents } from "../../technical/detents";

/** Interchangeable lens camera with grip, zoom barrel, viewfinder hood and independent control hardware. The recipe uses right-handed millimetres, +Y up.
 * Presets below are complete, editable combinations after common defaults are applied. */
export default article({
  id: "camera",
  name: "Camera",
  description:
    "Interchangeable lens camera with grip, zoom barrel, viewfinder hood and independent control hardware.",
  category: "Electronics",
  axes: {
    width: [95, 191, 141, 1, "mm", "Camera body width."],
    height: [58, 146, 91, 1, "mm", "Camera body height."],
    depth: [27, 82, 52, 1, "mm", "Distance through the body."],
    lensRadius: [16, 55, 36, 1, "mm", "Front lens radius subject to body clearance."],
    extension: [22, 180, 72, 1, "mm", "Lens projection from the body."],
    rings: [1, 6, 3, 1, "", "Focus and zoom collars."],
    finder: [0, 32, 20, 1, "mm", "Raised viewfinder hood height."],
    grip: [3, 34, 18, 1, "mm", "Handgrip projection."],
  },
  examples: [
    [
      "Photo body",
      "Standard lens, broad grip and a raised finder.",
      { paint: 0x434850, trim: 0xc88444 },
    ],
    [
      "Travel rangefinder",
      "Compact body with a pancake lens and no hood.",
      {
        width: 110,
        height: 65,
        depth: 31,
        lensRadius: 21,
        extension: 25,
        finder: 0,
        grip: 7,
        rings: 1,
        paint: 0xc7c4bb,
        trim: 0x79493c,
      },
    ],
    [
      "Long focus",
      "Extended barrel with six relief bands.",
      {
        width: 164,
        height: 117,
        depth: 72,
        lensRadius: 45,
        extension: 157,
        rings: 6,
        grip: 30,
        paint: 0x243653,
        trim: 0xabcdef,
      },
    ],
  ],
  make(g, p) {
    const { width: w, height: h, depth: d, lensRadius, extension: e, rings, finder, grip } = p;
    const z = d / 2,
      x = -0.078 * w,
      y = h / 2,
      r = Math.min(lensRadius, h * 0.465, w * 0.295);
    g.box("body.shell", "shell", [0, y, 0], [w, h, d], 5);
    g.box("body.grip", "rubber", [0.387 * w, y, z], [0.205 * w, 0.95 * h, 2 * grip], 5);
    g.rod("lens.housing", "rubber", [x, y, z], [x, y, z + e], r * 0.9, r);
    g.rod("lens.face", "screen", [x, y, z + e], [x, y, z + e + 2], r * 0.82);
    g.loop("lens.trim", "accent", [x, y, z + e + 1], "xy", r * 0.88, r * 0.88, r * 0.045, 1);
    // Space knurled bands along the available barrel rather than stretching a master lens.
    for (let i = 0; i < rings; i++) {
      const a = z + (e * (i + 0.22)) / rings;
      g.rod(
        "lens.ring" + String(i),
        i ? "shell" : "steel",
        [x, y, a],
        [x, y, a + (e * 0.37) / rings],
        r * 1.025,
        r * 1.025,
        1,
      );
    }
    if (finder)
      g.box("finder.hood", "shell", [x, h + finder / 2, 0], [0.33 * w, finder, d * 0.83], 4);
    g.rod(
      "controls.dial",
      "steel",
      [-w * 0.36, h, 0],
      [-w * 0.36, h + 7, 0],
      w * 0.087,
      w * 0.087,
      1,
    );
    g.rod("controls.release", "accent", [0.38 * w, h, 4], [0.38 * w, h + 5, 4], 7, 7, 1);
    g.box("rear.screen", "screen", [-0.07 * w, y, -z], [w * 0.69, h * 0.76, 2], 1, 1);
    for (let i = 0; i < 5; i++)
      g.rod(
        "rear.button" + String(i),
        "rubber",
        [0.36 * w, h * (0.2 + 0.14 * i), -z],
        [0.36 * w, h * (0.2 + 0.14 * i), -z - 3],
        2.9,
        2.9,
        0,
        true,
      );

    if (!g.interactive) return;
    // Telescope between 75% and 125% of the configured throw. The barrel
    // scales from the mount, but its rigid glass, trim and marked collars
    // translate. Each collar keeps its width and stays centred at its own
    // fraction of the exposed tube, including on a short six-ring lens.
    const travel = e / 2;
    g.joint({
      path: ["lens"],
      id: "zoom",
      label: "Zoom extension",
      initial: 0.5,
      durationTicks: 54,
      stops: detents(["Retracted", "Short", "As built", "Long", "Extended"]),
      motions: [
        {
          kind: "axialScale",
          root: "lens.housing",
          anchor: [x, y, z],
          axis: [0, 0, 1],
          initialScale: 0.75,
          finalScale: 1.25,
        },
        { kind: "translate", root: "lens.face", delta: [0, 0, travel] },
        { kind: "translate", root: "lens.trim", delta: [0, 0, travel] },
        ...Array.from({ length: rings }, (_, i) => ({
          kind: "translate" as const,
          root: "lens.ring" + String(i),
          delta: [0, 0, (travel * (i + 0.405)) / rings] as const,
        })),
      ],
    });

    g.display("rear.screen");
    push(g, "controls.release", "Shutter release", [0, -3, 0]);
    for (let i = 0; i < 5; i++)
      push(g, "rear.button" + String(i), "Rear key " + String(i + 1), [0, 0, 1.65], 0);
    const dialX = -w * 0.36;
    g.box("controls.index", "ink", [dialX, h + 7, -w * 0.05], [w * 0.012, 1, w * 0.05], 0, 1);
    g.joint(
      {
        path: ["controls.dial"],
        id: "set",
        label: "Mode dial",
        initial: 0,
        durationTicks: 32,
        stops: detents(["1", "2", "3", "4", "5", "6", "7", "8"]),
        motions: ["controls.dial", "controls.index"].map((root) => ({
          root,
          kind: "hinge",
          axis: [0, 1, 0],
          pivot: [dialX, h + 7, 0],
          radians: (-Math.PI * 7) / 4,
        })),
      },
      1,
    );
  },
});
