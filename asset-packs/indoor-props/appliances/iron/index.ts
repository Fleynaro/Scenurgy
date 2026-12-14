import { article } from "../../technical/builder";
import { detents } from "../../technical/detents";

/** Pressed sole with a tapered nose, arched hand grip, steam selector and filler cap. The recipe uses right-handed millimetres, +Y up.
 * Presets below are complete, editable combinations after common defaults are applied. */
export default article({
  id: "iron",
  name: "Clothes iron",
  description: "Pressed sole with a tapered nose, arched hand grip, steam selector and filler cap.",
  category: "Appliances",
  axes: {
    length: [156, 371, 276, 1, "mm", "Sole length."],
    width: [68, 169, 116, 1, "mm", "Width across the heel."],
    bodyHeight: [35, 121, 72, 1, "mm", "Tank height."],
    gripHeight: [32, 96, 61, 1, "mm", "Handle rise above the tank."],
    gripRadius: [7, 21, 15, 1, "mm", "Grip radius before fitting to the arch curvature."],
    tip: [0.19, 0.49, 0.41, 0.01, "", "Fraction of the sole tapered towards the nose."],
    ports: [0, 10, 7, 1, "", "Steam apertures along each side."],
    dial: [9, 27, 21, 1, "mm", "Temperature selector radius."],
  },
  examples: [
    ["Steam iron", "Tall steam tank and dark grip.", { paint: 0x37758a, trim: 0xf0c562 }],
    [
      "Dry press",
      "Solid, short, vent-free casting with a low arch.",
      {
        length: 191,
        width: 83,
        bodyHeight: 47,
        gripHeight: 41,
        ports: 0,
        paint: 0x414444,
        trim: 0xc1954c,
        metallic: 0.88,
      },
    ],
    [
      "Travel iron",
      "Small pointed sole with a narrow handle.",
      {
        length: 162,
        width: 75,
        gripRadius: 8,
        gripHeight: 38,
        bodyHeight: 43,
        tip: 0.47,
        dial: 12,
        paint: 0xc26b54,
        trim: 0xf2efe1,
      },
    ],
  ],
  make(g, p) {
    const { length: d, width: w, bodyHeight: h, gripHeight, gripRadius, tip, ports, dial } = p;
    // A shared station splits the flat heel from a continuous tapered sole. Both the
    // metal and the tank narrow towards the tip, but only the tank loses height.
    const joint = d * (0.5 - tip);
    g.box("sole.heel", "steel", [0, 5, (-d * tip) / 2], [w, 10, d * (1 - tip)], 4);
    g.box("tank.body", "shell", [0, h / 2 + 9, (-d * tip) / 2], [w * 0.94, h, d * (1 - tip)], 8);
    g.wedge("sole.nose", "steel", [0, 0, joint - 2], [0, 0, d * 0.5], w, w * 0.149, 10, 10);
    g.wedge(
      "tank.nose",
      "shell",
      [0, 9, joint - 3],
      [0, 9, d * 0.493],
      w * 0.94,
      w * 0.117,
      h,
      h * 0.173,
    );
    for (const side of [-1, 1]) {
      for (let i = 0; i < ports; i++)
        g.rod(
          "steam.side" + String(side) + "vent" + String(i),
          "rubber",
          [side * w * 0.45, h * 0.36, ((i / ports) * 0.38 - 0.39) * d],
          [side * w * 0.48, h * 0.36, ((i / ports) * 0.38 - 0.39) * d],
          2.8,
          2.8,
          0,
          true,
        );
    }
    // At the apex curvature is 8H/L², so a radius above L²/(8H) folds the inside of the grip.
    // Fit the requested thickness below that bound with a 20% margin for coarse chords.
    const fittedGrip = Math.min(gripRadius, (0.8 * (d * 0.53) ** 2) / (8 * gripHeight));
    g.path(
      "handle.arch",
      "rubber",
      (t) => [0, h + 7 + gripHeight * 4 * t * (1 - t), -d * 0.39 + d * 0.53 * t],
      fittedGrip,
      32,
    );
    g.rod("controls.dial", "accent", [0, h + 7, -d * 0.16], [0, h + 24, -d * 0.16], dial);
    g.rod(
      "controls.filler",
      "steel",
      [0, 9 + h * 0.72, joint + d * tip * 0.32],
      [0, 9 + h * 0.8, joint + d * tip * 0.32],
      11,
      11,
      1,
    );

    if (!g.interactive) return;
    // The temperature pointer sits on the selector's flank, not hidden
    // underneath the handle. The five ticks belong to the stationary tank.
    // These detents set the mechanical dial only, not a thermal simulation.
    const total = Math.PI * 0.8;
    for (let i = 0; i < 5; i++) {
      const angle = (i / 4 - 0.5) * total;
      g.rod(
        "tank.index" + String(i),
        "steel",
        [(dial + 2) * Math.cos(angle), h + 9, -d * 0.16 - (dial + 2) * Math.sin(angle)],
        [(dial + 5) * Math.cos(angle), h + 9, -d * 0.16 - (dial + 5) * Math.sin(angle)],
        0.83,
        0.83,
        1,
        true,
      );
    }
    g.box("controls.pointer", "ink", [dial, h + 17, -d * 0.16], [1.5, 13, 2.2], 0, 1);
    g.joint(
      {
        path: ["controls"],
        id: "heat",
        label: "Temperature dial",
        initial: 0.5,
        durationTicks: 30,
        stops: detents(["Min", "Low", "Medium", "High", "Max"]),
        motions: ["controls.dial", "controls.pointer"].map((root) => ({
          root,
          kind: "hinge",
          pivot: [0, h + 9, -d * 0.16],
          axis: [0, 1, 0],
          radians: total,
        })),
      },
      1,
    );
  },
});
