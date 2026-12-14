import { rotation, selector, push } from "../../technical/actuators";
import { pullout, recess } from "../../technical/recesses";
import { article } from "../../technical/builder";

/** Front-loading washer with separate drum glass, seal, detergent drawer, controls and service hatch. The recipe uses right-handed millimetres, +Y up.
 * Presets below are complete, editable combinations after common defaults are applied. */
export default article({
  id: "washing-machine",
  name: "Washing machine",
  description:
    "Front-loading washer with separate drum glass, seal, detergent drawer, controls and service hatch.",
  category: "Appliances",
  axes: {
    width: [470, 810, 604, 1, "mm", "Housing width."],
    height: [650, 1140, 857, 1, "mm", "Counter height."],
    depth: [390, 855, 595, 1, "mm", "Housing depth."],
    diameter: [260, 640, 458, 1, "mm", "Requested porthole diameter before fitting to the front."],
    rim: [9, 65, 35, 1, "mm", "Width of the door rim."],
    buttons: [1, 7, 4, 1, "", "Small selector keys."],
    plinth: [20, 97, 57, 1, "mm", "Lower service panel height."],
    handle: [0, 39, 19, 1, "mm", "Depth of the catch; zero makes it flush."],
  },
  examples: [
    [
      "Front loader",
      "Standard-width unit with an enamel housing.",
      { paint: 0xf2f0ea, trim: 0x3080a1 },
    ],
    [
      "Slim studio",
      "Shallow case with a narrow rim and fewer controls.",
      {
        width: 514,
        depth: 418,
        height: 777,
        diameter: 386,
        buttons: 2,
        rim: 17,
        paint: 0x97bbc1,
        trim: 0x405662,
      },
    ],
    [
      "Commercial drum",
      "Large steel body and a broad access ring.",
      {
        width: 758,
        depth: 799,
        height: 1076,
        diameter: 601,
        rim: 56,
        buttons: 6,
        paint: 0x838c97,
        trim: 0xffa237,
        metallic: 0.76,
      },
    ],
  ],
  make(g, p) {
    const { width: w, height: h, depth: d, diameter, rim, buttons, plinth, handle } = p;
    const z = d / 2,
      y = plinth + (h * 0.81 - plinth) / 2,
      r = Math.min(diameter / 2, w * 0.454, (h * 0.81 - plinth) * 0.46),
      lip = Math.min(rim, r * 0.32);
    if (!g.interactive) g.box("cabinet.case", "shell", [0, h / 2, 0], [w, h, d], 10);
    else {
      // Across all cabinet sizes the fitted r leaves space for a square
      // flange, a circular gasket and a continuous drum, never a black disk
      // in front of an uncut body. The gasket stays put while the drum can turn.
      const edge = r + 6,
        bore = r - lip,
        clear = 2 * edge;
      recess(g, "cabinet", {
        width: w,
        depth: d,
        bottom: 0,
        top: h * 0.81,
        x: 0,
        y,
        clearWidth: clear,
        clearHeight: clear,
      });
      g.frontBore("port.flange", "shell", [0, y, z - 6], 12, bore, edge, true);
      g.frontBore("port.gasket", "rubber", [0, y, z + 9], 18, bore, r + 4);
      g.frontBore("drum.liner", "steel", [0, y, 0], d - 24, bore, bore + 4);
      // A bottom lifter gives the open drum a depth reference without ever
      // closing the optical path through the centre.
      g.box("drum.lifter", "steel", [0, y - bore + 4, 0], [bore * 0.28, 11, d * 0.8], 3);
      g.hinge("porthole", "Loading door", [-r - 2, y, z + 44], [0, -1, 0], Math.PI * 0.56, [
        "door",
      ]);
      const tray = { x: -w * 0.326, y: h * 0.904, clearWidth: w * 0.25, clearHeight: h * 0.105 };
      recess(g, "console", { ...tray, width: w, depth: d, bottom: h * 0.81, top: h });
      pullout(g, "drawer", "Detergent drawer", {
        ...tray,
        z: z - 5,
        depth: d * 0.62,
        divided: true,
      });
    }
    g.box("cabinet.skirt", "rubber", [0, plinth / 2, z], [w - 15, plinth, 11], 3);
    // Concentric rings share a plane convention: seal behind the frame, drum below the outer glass.
    if (!g.interactive) g.rod("door.seal", "rubber", [0, y, z], [0, y, z + 19], r + 4);
    // The 12-chord middle-tier glass is inscribed in a 16-chord rim.
    // The 4% seating lip keeps their projections overlapping at every angle.
    if (g.interactive) g.frontBore("door.rim", "steel", [0, y, z + 31], 26, (r - lip) * 0.96, r);
    else g.rod("door.rim", "steel", [0, y, z + 18], [0, y, z + 44], r, r - 3);
    g.rod("door.glass", "screen", [0, y, z + 44], [0, y, z + 52], r - lip);
    g.loop("door.inner", "rubber", [0, y, z + 51], "xy", r - lip, r - lip, 5, 1);
    if (handle)
      g.box(
        "door.latch",
        "accent",
        [r - lip * 0.5, y, z + 44 + (g.interactive ? Math.max(handle - 23, 0) : 0)],
        [lip * 0.72, r * 0.44, 2 * handle],
        4,
      );
    g.box("drawer.front", "shell", [-w * 0.326, h * 0.904, z + 4], [w * 0.27, h * 0.12, 18], 5);
    g.box(
      "drawer.recess",
      "rubber",
      [-w * 0.326, h * 0.895, z + 14],
      [w * 0.21, h * 0.028, 5],
      2,
      1,
    );
    // The drawer and dial must both be usable on the narrowest front.
    const knob = g.interactive ? Math.min(h * 0.06, w * 0.108) : h * 0.06;
    g.rod(
      "control.knob",
      "accent",
      [-w * 0.07, h * 0.902, z],
      [-w * 0.07, h * 0.902, z + 41],
      knob,
    );
    g.box("control.display", "screen", [w * 0.254, h * 0.926, z], [w * 0.36, h * 0.071, 10], 2);
    for (let i = 0; i < buttons; i++)
      g.box(
        "control.key" + String(i),
        "steel",
        [w * (0.075 + (0.35 * (i + 0.5)) / buttons), h * 0.856, z],
        [(w * 0.24) / buttons, 14, 12],
        3,
        1,
      );
    g.rod(
      "service.cap",
      "steel",
      [w * 0.4, plinth * 0.5, z + 4],
      [w * 0.4, plinth * 0.5, z + 9],
      plinth * 0.36,
      plinth * 0.36,
      0,
    );

    rotation(g, "drum", "Drum rotation", [0, y, 0], [0, 0, 1]);
    selector(g, "control.knob", "Programme dial", [-w * 0.07, h * 0.902, z + 41], knob);
    g.display("control.display");
    for (let i = 0; i < buttons; i++)
      push(g, "control.key" + String(i), "Panel key " + String(i + 1), [0, 0, -3.5]);
  },
});
