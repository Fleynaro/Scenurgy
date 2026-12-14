import { article } from "../../technical/builder";
import { type Point } from "../../technical/mesh";

/** Jointed task lamp with two separate arms, articulated hinge hardware, angled shade and broad circular foot. The recipe uses right-handed millimetres, +Y up.
 * Presets below are complete, editable combinations after common defaults are applied. */
export default article({
  id: "desk-lamp",
  name: "Desk lamp",
  description:
    "Jointed task lamp with two separate arms, articulated hinge hardware, angled shade and broad circular foot.",
  category: "Lighting",
  axes: {
    radius: [55, 154, 94, 1, "mm", "Radius of the weighted foot."],
    lift: [120, 486, 284, 1, "mm", "Height of the main elbow above the stand."],
    reach: [89, 401, 221, 1, "mm", "Horizontal throw from elbow to shade."],
    setback: [0, 148, 66, 1, "mm", "Elbow displacement behind the hinge."],
    shade: [37, 140, 91, 1, "mm", "Radius of the shade mouth."],
    length: [47, 229, 125, 1, "mm", "Length of the shade."],
    angle: [0, 68, 28, 1, "deg", "Forward tilt of the head from vertical."],
    bars: [1, 3, 2, 1, "", "Link bars per stage."],
    lightColor: [0, 0xffffff, 0xffd58d, 1, "", "Emissive glass colour, packed sRGB8."],
    brightness: [
      0,
      2,
      0.58,
      0.01,
      "",
      "Self-emission, not a scene light or luminous flux. Zero gives an unlit material.",
    ],
  },
  examples: [
    [
      "Architect lamp",
      "Twin upper and lower links, broad enamel reflector.",
      { paint: 0x276c68, trim: 0xd9a15d, metallic: 0.52 },
    ],
    [
      "Reading light",
      "Low compact arm with a short downward reflector.",
      {
        radius: 67,
        lift: 176,
        reach: 137,
        bars: 1,
        shade: 63,
        length: 78,
        setback: 20,
        angle: 9,
        paint: 0xb34830,
        trim: 0xe1c98e,
      },
    ],
    [
      "Inspection lamp",
      "Long three-bar arm with cool-coloured glass.",
      {
        lift: 418,
        reach: 348,
        angle: 47,
        shade: 88,
        length: 114,
        bars: 3,
        paint: 0x526371,
        trim: 0xa2d1d9,
        lightColor: 0xe1f2ff,
      },
    ],
  ],
  make(g, p) {
    const { radius: r, lift, reach, setback, shade, length, angle, bars } = p;
    const a = (angle * Math.PI) / 180,
      top = lift + Math.max(72, length * 0.64),
      x = reach - setback;
    g.rod("foot.base", "shell", [0, 0, 0], [0, 23, 0], r, r * 0.9);
    g.rod("foot.switch", "accent", [r * 0.52, 19, 0], [r * 0.52, 30, 0], 9);
    for (let i = 0; i < bars; i++) {
      const z = (i - (bars - 1) / 2) * 15;
      g.rod("links.lower" + String(i), "shell", [0, 24, z], [-setback, lift, z], 5.7);
      g.rod("links.upper" + String(i), "shell", [-setback, lift, z], [x, top, z], 5.7);
    }
    for (const [i, [u, v]] of (
      [
        [0, 27],
        [-setback, lift],
        [x, top],
      ] as const
    ).entries())
      g.rod("joints.pin" + String(i), "accent", [u, v, -26], [u, v, 26], 12);
    // The emitter shares the shade axis. It remains just ahead of the opaque mouth
    // when the operator tilts the lamp, avoiding a hidden light behind a solid cap.
    const at = (t: number): Point => [x + Math.sin(a) * t, top - Math.cos(a) * t, 0];
    g.rod("shade.socket", "rubber", at(0), at(length * 0.23), shade * 0.26);
    g.rod("shade.reflector", "shell", at(length * 0.18), at(length), shade * 0.36, shade);
    g.rod("shade.lip", "accent", at(length - 4), at(length + 3), shade * 1.02, shade * 1.02, 1);
    g.rod("shade.diffuser", "glow", at(length + 2), at(length + 6), shade * 0.89);
    // Rating and geometric emission are independent. The practical sits
    // just outside the actual diffuser, not at the centre of the shade.
    g.practical(
      "lamp",
      "shade.diffuser",
      at(length + 9),
      p.lightColor,
      1.15,
      0.8,
      p.brightness || 0.58,
      p.brightness > 0,
    );
  },
});
