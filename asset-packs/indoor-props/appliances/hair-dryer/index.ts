import { article } from "../../technical/builder";
import { detents } from "../../technical/detents";

/** Handheld air dryer with tapered nozzle, inlet filter, hanging loop and grip controls. The recipe uses right-handed millimetres, +Y up.
 * Presets below are complete, editable combinations after common defaults are applied. */
export default article({
  id: "hair-dryer",
  name: "Hair dryer",
  description:
    "Handheld air dryer with tapered nozzle, inlet filter, hanging loop and grip controls.",
  category: "Appliances",
  axes: {
    length: [135, 368, 249, 1, "mm", "Motor casing length."],
    radius: [29, 78, 54, 1, "mm", "Outer housing radius."],
    nozzle: [20, 134, 92, 1, "mm", "Concentrator extension."],
    outlet: [0.25, 0.85, 0.49, 0.01, "", "Relative outlet radius."],
    handle: [85, 223, 165, 1, "mm", "Handle length."],
    sweep: [0, 60, 36, 1, "mm", "Handle offset at the heel."],
    keys: [0, 3, 2, 1, "", "Slider switch count."],
    vents: [3, 13, 7, 1, "", "Inlet ribs across the end cap."],
  },
  examples: [
    [
      "Home dryer",
      "Rounded shell, tapered nozzle and two sliders.",
      { paint: 0x6c426d, trim: 0xf3bc96 },
    ],
    [
      "Compact dryer",
      "Short handle and broad diffuser.",
      {
        length: 151,
        radius: 37,
        nozzle: 34,
        outlet: 0.75,
        handle: 92,
        keys: 1,
        paint: 0x317283,
        trim: 0xefe6cf,
      },
    ],
    [
      "Salon concentrator",
      "Long narrow nozzle with extended swept grip.",
      {
        length: 288,
        nozzle: 127,
        outlet: 0.32,
        sweep: 57,
        keys: 3,
        paint: 0x273543,
        trim: 0xc88859,
      },
    ],
  ],
  make(g, p) {
    const { length: w, radius: r, nozzle, outlet, handle: h, sweep, keys, vents } = p;
    g.rod("motor.body", "shell", [-w / 2, h, 0], [w / 2, h, 0], r, r * 0.84);
    g.rod("nozzle.cone", "rubber", [w / 2, h, 0], [w / 2 + nozzle, h, 0], r * 0.83, r * outlet);
    g.rod(
      "nozzle.throat",
      "ink",
      [w / 2 + nozzle, h, 0],
      [w / 2 + nozzle + 2, h, 0],
      r * outlet * 0.78,
    );
    g.rod("grip.handle", "shell", [-w * 0.21 - sweep, 0, 0], [-w * 0.21, h, 0], 19, 26);
    g.loop("grip.loop", "rubber", [-w * 0.21 - sweep, -8, 0], "xy", 12, 11, 3, 1);
    g.rod("inlet.filter", "rubber", [-w / 2, h, 0], [-w / 2 - 6, h, 0], r * 0.91);
    for (let i = 0; i < keys; i++) {
      const t = 0.17 + (0.32 * (i + 0.5)) / keys;
      g.box(
        "grip.switch" + String(i),
        "accent",
        [-w * 0.21 - sweep * (1 - t), h * t, 21],
        [14, (h * 0.23) / keys, 14],
        3,
        1,
      );
    }
    // A chord across a circular filter is twice sqrt(r² − offset²).
    for (let i = 0; i < vents; i++) {
      const offset = r * 0.8 * ((2 * (i + 0.5)) / vents - 1);
      g.box(
        "inlet.slat" + String(i),
        "steel",
        [-w / 2 - 7, h + offset, 0],
        [3, 2, 2 * Math.sqrt((r * 0.9) ** 2 - offset ** 2)],
        0,
        0,
      );
    }

    if (!g.interactive) return;
    // Withdraw the fitted concentrator until its collar is clear, then
    // rest it on its wider end's tangent. The rear motor grille and grip
    // stay on the stand. A broad outlet can be wider than the collar.
    g.rod("motor.outlet", "ink", [w / 2, h, 0], [w / 2 + 1, h, 0], r * 0.73);
    // The hanging loop sets the rest plane at every LOD, below the
    // handle's swept base: loop centre minus radius minus tube radius.
    const low = -8 - 11 - 3;
    g.joint({
      path: ["nozzle"],
      id: "release",
      label: "Concentrator",
      initial: 0,
      durationTicks: 58,
      stops: detents(["Fitted", "Clear", "Removed"]),
      motions: [
        { root: "nozzle", kind: "translate", delta: [0.22 * w, 0, 0], phase: [0, 0.5] },
        {
          root: "nozzle",
          kind: "translate",
          delta: [0, low + Math.max(0.83, outlet) * r - h, 0],
          phase: [0.5, 1],
        },
      ],
    });

    for (let i = 0; i < keys; i++) {
      const root = "grip.switch" + String(i);
      // Each rocker slides in the rake of the grip by less than the
      // clearance between adjacent switch shoes, even on a compact grip.
      const travel = 0.078 / keys;
      g.joint(
        {
          path: [root],
          id: "slide",
          label: "Grip switch " + String(i + 1),
          initial: 0,
          durationTicks: 9,
          motions: [{ root, kind: "translate", delta: [sweep * travel, h * travel, 0] }],
        },
        1,
      );
    }
  },
});
