import { article } from "../../technical/builder";
import { detents } from "../../technical/detents";
import { turn } from "../../technical/mesh";

/** Traditional geared crank drill with a timber grip, visible drive wheel, spindle and auxiliary knob. The recipe uses right-handed millimetres, +Y up.
 * Presets below are complete, editable combinations after common defaults are applied. */
export default article({
  id: "hand-drill",
  name: "Hand drill",
  description:
    "Traditional geared crank drill with a timber grip, visible drive wheel, spindle and auxiliary knob.",
  category: "Workshop",
  axes: {
    length: [128, 258, 188, 1, "mm", "Axial frame length without the rear handle."],
    gripLength: [58, 149, 101, 1, "mm", "Turned handle length."],
    gripRadius: [9, 28, 18, 1, "mm", "Handle radius."],
    wheel: [28, 77, 54, 1, "mm", "Radius of the crank wheel."],
    spokes: [3, 12, 6, 1, "", "Number of wheel spokes."],
    offset: [0.42, 0.91, 0.76, 0.01, "", "Crank radius relative to wheel radius."],
    knob: [13, 53, 32, 1, "mm", "Distance across the turning knob."],
    collar: [11, 29, 19, 1, "mm", "Chuck shoulder radius."],
  },
  examples: [
    ["Cabinet shop", "Red frame with a brass hand wheel.", { paint: 0x983a31, trim: 0xddae56 }],
    [
      "Small hand brace",
      "Short handle with a narrow four-spoke drive.",
      {
        length: 139,
        gripLength: 72,
        gripRadius: 12,
        wheel: 35,
        spokes: 4,
        collar: 12,
        paint: 0x444952,
        trim: 0xbd9261,
      },
    ],
    [
      "Long frame drill",
      "Ten spokes and a long crank arm.",
      {
        length: 227,
        gripLength: 137,
        wheel: 70,
        spokes: 10,
        offset: 0.84,
        knob: 49,
        paint: 0x255d58,
        trim: 0xd58b47,
      },
    ],
  ],
  make(g, p) {
    const { length: l, gripLength, gripRadius: r, wheel, spokes, offset, knob, collar } = p;
    g.rod("drive.axle", "steel", [-l / 2, 0, 0], [l / 2, 0, 0], 10);
    g.rod("handle.stem", "wood", [-l / 2 - gripLength, 0, 0], [-l / 2, 0, 0], r, r * 0.62);
    g.rod(
      "handle.cap",
      "shell",
      [-l / 2 - gripLength - 6, 0, 0],
      [-l / 2 - gripLength, 0, 0],
      r * 0.85,
      r,
    );
    g.rod("front.chuck", "steel", [l / 2, 0, 0], [l / 2 + 48, 0, 0], collar, collar * 0.5);
    // Keep the wheel above the axial frame, with its crank rotating in the same XZ plane.
    g.rod("wheel.hub", "shell", [0, 0, 0], [0, 26, 0], 11);
    g.loop("wheel.rim", "accent", [0, 18, 0], "xz", wheel, wheel, 5);
    for (let i = 0; i < spokes; i++)
      g.rod(
        "wheel.spoke" + String(i),
        "shell",
        [0, 18, 0],
        [wheel * Math.cos((turn * i) / spokes), 18, wheel * Math.sin((turn * i) / spokes)],
        4,
        3,
        1,
        true,
      );
    g.box("crank.lever", "steel", [0, 29, (wheel * offset) / 2], [12, 7, wheel * offset + 8], 2);
    g.rod("crank.knob", "wood", [0, 29, wheel * offset], [0, 29 + knob, wheel * offset], 8, 12);

    if (!g.interactive) return;
    // A half crank drives a 3:1 pinion. A small brass inlay on the moving
    // chuck makes its angle observable even on a rotationally symmetric cone.
    g.rod(
      "front.index",
      "brass",
      [l / 2 + 48, collar * 0.3, 0],
      [l / 2 + 49, collar * 0.3, 0],
      collar * 0.11,
      collar * 0.11,
      1,
      true,
    );
    const swivel = {
      kind: "hinge" as const,
      pivot: [0, 0, 0] as const,
      axis: [0, 1, 0] as const,
      radians: Math.PI,
    };
    const spindle = { ...swivel, axis: [1, 0, 0] as const, radians: -3 * Math.PI };
    g.joint({
      path: ["drive"],
      id: "crank",
      label: "Hand crank",
      initial: 0,
      durationTicks: 72,
      stops: detents(["0°", "45°", "90°", "135°", "180°"]),
      motions: [
        { root: "wheel", ...swivel },
        { root: "crank", ...swivel },
        { root: "front", ...spindle },
      ],
    });
  },
});
