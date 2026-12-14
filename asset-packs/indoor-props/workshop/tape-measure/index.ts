import { article } from "../../technical/builder";

/** Retractable rule with a circular cassette, sprung lock, extendable blade and ruled graduations. The recipe uses right-handed millimetres, +Y up.
 * Presets below are complete, editable combinations after common defaults are applied. */
export default article({
  id: "tape-measure",
  name: "Tape measure",
  description:
    "Retractable rule with a circular cassette, sprung lock, extendable blade and ruled graduations.",
  category: "Workshop",
  axes: {
    radius: [26, 59, 41, 1, "mm", "Radius of the circular cassette."],
    depth: [21, 61, 37, 1, "mm", "Thickness of the casing."],
    extension: [18, 365, 184, 1, "mm", "Straight length of tape left outside the housing."],
    width: [9, 32, 21, 1, "mm", "Tape width before limiting to the cassette."],
    spacing: [3, 15, 5, 1, "mm", "Interval between successive graduation marks."],
    major: [3, 10, 5, 1, "", "Minor divisions between longer marks."],
    lock: [5, 29, 16, 1, "mm", "Width of the thumb switch."],
    hook: [5, 24, 12, 1, "mm", "Depth of the tape hook."],
  },
  examples: [
    [
      "Contractor tape",
      "Extended yellow scale and dark rubber bumpers.",
      { paint: 0xe2a23a, trim: 0x365363 },
    ],
    [
      "Pocket rule",
      "Small cassette and a short narrow scale.",
      {
        radius: 28,
        depth: 24,
        extension: 46,
        width: 12,
        lock: 10,
        paint: 0xb74e36,
        trim: 0xeeddb3,
      },
    ],
    [
      "Survey tape",
      "Large case with dense ruled marks.",
      {
        radius: 55,
        depth: 47,
        extension: 326,
        width: 28,
        spacing: 4,
        paint: 0x2c6970,
        trim: 0x56baba,
      },
    ],
  ],
  make(g, p) {
    const { radius: r, depth: d, extension: l, width, spacing, major, lock, hook } = p;
    const w = Math.min(width, d * 0.85),
      x = r + l;
    g.rod("housing.reel", "shell", [0, 0, -d / 2], [0, 0, d / 2], r);
    g.box("housing.shoe", "rubber", [0, -r * 0.615, 0], [r * 1.94, r * 0.78, d + 3], 5);
    g.rod("housing.medallion", "accent", [0, 0, d / 2], [0, 0, d / 2 + 4], r * 0.63);
    g.rod("housing.pivot", "steel", [0, 0, d / 2 + 4], [0, 0, d / 2 + 6], r * 0.18, r * 0.18, 1);
    g.box("housing.lock", "rubber", [0, r - 1, 0], [lock, 9, d * 0.63], 3);
    g.box("tape.scale", "dial", [r + l / 2 - 2, -r * 0.79, 0], [l + 4, 1, w], 0.32);
    g.box("tape.hook", "steel", [x, -r * 0.79 - hook / 2, 0], [2, hook, w + 2], 0.6);
    // Number marks from the free end; an extension adds marks at the housing, not a rescaled texture.
    const min = 18,
      max = 365,
      run = max - min;
    const y = -r * 0.79;
    // The original shoe stopped short of the tape on wide cassettes.
    // Hide the stock inside its physical exit, including withheld marks.
    if (g.interactive) g.box("housing.exit", "rubber", [r * 0.94, y, 0], [r * 0.12, 6, w + 1], 0.5);
    const groups = Math.max(1, Math.floor((0.52 * r) / spacing));
    const marks: {
      root: string;
      kind: "translate";
      delta: readonly [number, number, number];
      phase: readonly [number, number];
    }[] = [];
    for (let i = 1; i * spacing < (g.interactive ? max : l); i++) {
      // Meter graduations move *with* the hook: scaling the ink would
      // change the ruler. Feed each bank from a hidden stack in the
      // housing. Members of one bank have the same transform, keeping
      // moving draws bounded even at the finest 3 mm graduation pitch.
      const head = (1 + Math.floor((i - 1) / groups) * groups) * spacing;
      const start = Math.max(min, head - r * 0.18);
      const phase = (start - min) / run;
      if (g.interactive)
        marks.push({
          root: "scale.mark" + String(i),
          kind: "translate",
          delta: [max - start, 0, 0],
          phase: [phase, 1],
        });
      g.box(
        "scale.mark" + String(i),
        i % major ? "ink" : "accent",
        [
          g.interactive ? r + Math.max(start, l) - i * spacing : x - i * spacing,
          -r * 0.79 + 0.6,
          w * 0.15,
        ],
        [0.78, 0.37, i % major ? w * 0.31 : w * 0.66],
        0,
        i % major ? 0 : 1,
      );
    }
    if (g.interactive)
      g.joint({
        id: "extension",
        label: "Tape extension",
        path: ["tape"],
        durationTicks: 90,
        initial: (l - min) / run,
        motions: [
          {
            root: "tape.scale",
            kind: "axialScale",
            axis: [1, 0, 0],
            anchor: [r - 4, y, 0],
            initialScale: 1,
            finalScale: (max + 4) / (min + 4),
          },
          { root: "tape.hook", kind: "translate", delta: [run, 0, 0] },
          ...marks,
        ],
      });
  },
});
