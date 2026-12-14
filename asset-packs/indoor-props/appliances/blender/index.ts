import { rotation, push } from "../../technical/actuators";
import { article } from "../../technical/builder";

/** Tapered transparent jug with a measuring scale, side handle, removable lid and powered base. The recipe uses right-handed millimetres, +Y up.
 * Presets below are complete, editable combinations after common defaults are applied. */
export default article({
  id: "blender",
  name: "Blender",
  description:
    "Tapered transparent jug with a measuring scale, side handle, removable lid and powered base.",
  category: "Appliances",
  axes: {
    base: [120, 246, 171, 1, "mm", "Drive housing width."],
    motorHeight: [82, 230, 147, 1, "mm", "Drive casing height."],
    jarHeight: [134, 352, 239, 1, "mm", "Height of the glass body."],
    mouth: [58, 121, 89, 1, "mm", "Jug opening radius."],
    heel: [34, 77, 54, 1, "mm", "Seating ring radius before fitting to the drive."],
    handle: [25, 78, 47, 1, "mm", "Handle stand-off at its apex."],
    marks: [2, 12, 7, 1, "", "Graduations on the jug."],
    keys: [1, 8, 4, 1, "", "Front control buttons."],
  },
  examples: [
    [
      "Glass jug",
      "Conical mixing jug with a row of pushbuttons.",
      { paint: 0x317774, trim: 0xeeb654 },
    ],
    [
      "Bar mixer",
      "Wide container on a low all-metal base.",
      {
        base: 218,
        motorHeight: 102,
        mouth: 117,
        heel: 72,
        keys: 6,
        paint: 0x97a3ac,
        trim: 0xed5c42,
        metallic: 0.76,
      },
    ],
    [
      "Tall pitcher",
      "Deep narrow jug with extended handle.",
      { jarHeight: 336, mouth: 76, handle: 73, keys: 2, paint: 0x5b4367, trim: 0xe6b586 },
    ],
  ],
  make(g, p) {
    const { base: w, motorHeight: h, jarHeight: j, mouth: r, heel, handle, marks, keys } = p;
    const foot = Math.min(heel, w * 0.42),
      top = h + j;
    g.box("drive.case", "shell", [0, h / 2, 0], [w, h, w], 13);
    g.rod("drive.coupler", "rubber", [0, h, 0], [0, h + 15, 0], foot + 6, foot);
    if (!g.interactive) g.rod("jug.glass", "glass", [0, h + 13, 0], [0, top, 0], foot, r);
    else {
      g.vessel("jug.glass", "glass", h + 13, top, foot, r, 3);
      g.rod(
        "jug.floor",
        "glass",
        [0, h + 13, 0],
        [0, h + 21, 0],
        foot,
        foot + ((r - foot) * 8) / (top - h - 13),
      );
      // The lid unseats vertically, passes left of the jug and is set on
      // the worktop (the jug's handle is on the opposite side).
      g.trajectory(
        "jug",
        "Remove blender lid",
        [
          { delta: [0, 41, 0], phase: [0, 0.19] },
          { delta: [-r - Math.max(w / 2, r, foot) - 38, 0, 0], phase: [0.19, 0.56] },
          { delta: [0, -top - 41, 0], phase: [0.56, 1] },
        ],
        ["jug.lid", "jug.stopper"],
      );
      // The drive stays seated on the floor of the open vessel. Size both
      // paddles to clear even a jug tapering toward its mouth.
      const sweep = Math.min(foot, r) * 0.64;
      g.rod("rotor.spindle", "steel", [0, h + 20, 0], [0, h + 37, 0], sweep * 0.23);
      g.box("rotor.lower", "steel", [0, h + 25, 0], [sweep * 2, 3, 7], 1);
      g.box("rotor.upper", "steel", [0, h + 32, 0], [6, 3, sweep * 1.5], 1);
      rotation(g, "rotor", "Mixer rotation", [0, h + 25, 0], [0, 1, 0]);
    }
    g.rod("jug.lid", "rubber", [0, top, 0], [0, top + 17, 0], r + 4, r);
    g.rod("jug.stopper", "accent", [0, top + 14, 0], [0, top + 33, 0], r * 0.33);
    // Interpolate both feet of the loop onto the real cone, not onto the cylinder enclosing it.
    g.path(
      "jug.handle",
      "shell",
      (t) => [
        foot + (r - foot) * (0.19 + 0.68 * t) + handle * Math.sin(Math.PI * t),
        h + 13 + (j - 13) * (0.19 + 0.68 * t),
        0,
      ],
      Math.min(9, (0.8 * ((j - 13) * 0.68) ** 2) / (Math.PI ** 2 * handle)),
    );
    for (let i = 0; i < marks; i++) {
      const t = 0.2 + (0.6 * i) / (marks - 1);
      g.box(
        "jug.mark" + String(i),
        "dial",
        [0, h + 13 + t * (j - 13), foot + t * (r - foot)],
        [i % 2 ? 14 : 29, 3, 3],
        0,
        0,
      );
    }
    for (let i = 0; i < keys; i++)
      g.box(
        "control.key" + String(i),
        i === 0 ? "accent" : "rubber",
        [w * 0.83 * ((i + 0.5) / keys - 0.5), h * 0.58, w / 2],
        [(w * 0.64) / keys, 23, 15],
        3,
        1,
      );

    for (let i = 0; i < keys; i++)
      push(g, "control.key" + String(i), "Motor key " + String(i + 1), [0, 0, -4]);
  },
});
