import { article } from "../../technical/builder";
import { type Point } from "../../technical/mesh";

/** Crossed plier jaws with a central pivot, opposing grips and individually spaced serrations. The recipe uses right-handed millimetres, +Y up.
 * Presets below are complete, editable combinations after common defaults are applied. */
export default article({
  id: "pliers",
  name: "Pliers",
  description:
    "Crossed plier jaws with a central pivot, opposing grips and individually spaced serrations.",
  category: "Workshop",
  axes: {
    length: [70, 210, 126, 1, "mm", "Pivot to handle heel."],
    jaw: [20, 85, 48, 1, "mm", "Pivot to jaw tip."],
    spread: [21, 92, 57, 1, "mm", "Grip centre spacing at the heels."],
    gap: [0, 26, 7, 1, "mm", "Inside separation at the jaw tips."],
    cheek: [5, 15, 9, 1, "mm", "Width behind each working face."],
    grip: [5, 14, 9, 1, "mm", "Handle covering radius."],
    pivot: [7, 24, 14, 1, "mm", "Pivot casting radius."],
    teeth: [0, 13, 7, 1, "", "Serration count on each working face."],
  },
  examples: [
    [
      "Combination pliers",
      "Bright insulated grips and short shaped jaws.",
      { paint: 0xc44938, trim: 0xf4bb4d },
    ],
    [
      "Long nose",
      "Slender extended working faces with a compact grip.",
      {
        length: 103,
        jaw: 79,
        spread: 37,
        cheek: 6,
        pivot: 10,
        gap: 3,
        paint: 0x316457,
        trim: 0x92ce97,
      },
    ],
    [
      "Wide grip",
      "Large pivot and broad handle spread.",
      {
        length: 185,
        spread: 82,
        grip: 13,
        pivot: 21,
        cheek: 13,
        gap: 17,
        teeth: 11,
        paint: 0x335675,
        trim: 0xf58a49,
      },
    ],
  ],
  make(g, p) {
    const { length: l, jaw, spread, gap, cheek, grip: r, pivot, teeth } = p;
    for (const side of [-1, 1]) {
      const z = (side * (gap + cheek)) / 2,
        tail = -side * Math.max(spread / 2, r * 1.12);
      g.strip(
        "jaw.stock" + String(side),
        "steel",
        [0, 0, 0],
        [jaw * 0.54, 0, z],
        cheek * 1.26,
        11,
        1,
      );
      g.box("jaw.tip" + String(side), "steel", [jaw * 0.756, 0, z], [jaw * 0.49, 11, cheek], 1.25);
      // Two arm centre lines cross under the pivot disc; rubber only covers the grasp zone.
      const at = (t: number): Point => [-l * t, 0, tail * Math.sin(t * 1.45)];
      g.rod("shaft.arm" + String(side), "steel", at(0), at(0.49), cheek * 0.55);
      g.rod("grip.sleeve" + String(side), "shell", at(0.36), at(1), r * 0.82, r);
      g.rod("grip.heel" + String(side), "accent", at(0.92), at(1), r * 1.03, r * 1.07, 1);
      for (let i = 0; i < teeth; i++)
        g.box(
          "jaw.side" + String(side) + "ridge" + String(i),
          "rubber",
          [jaw * (0.56 + (0.4 * (i + 0.5)) / teeth), 0, z - side * cheek * 0.47],
          [(jaw * 0.21) / teeth, 10, 0.8],
          0,
          0,
        );
    }
    g.rod("pivot.boss", "steel", [0, -8, 0], [0, 8, 0], pivot);
    g.rod("pivot.pin", "rubber", [0, 8, 0], [0, 9, 0], pivot * 0.44, pivot * 0.44, 1);
    if (!g.interactive) return;
    // Travel stops at the first limit: either the working faces meet or
    // the hand grips touch. A build with short jaws and a narrow handle
    // cannot close like a different set of pliers. The pivot stays fixed.
    const offset = Math.max(spread / 2, r * 1.12);
    const jawStop = Math.atan2(Math.max(0, gap / 2 - 0.4), jaw * 1.002);
    const heelStop = Math.atan2(Math.max(0, offset * Math.sin(1.45) - r * 1.08), l);
    const sleeveStop = Math.atan2(Math.max(0, offset * Math.sin(0.36 * 1.45) - r * 0.83), l * 0.36);
    const close = Math.min(jawStop, heelStop, sleeveStop);
    const range = close + Math.PI / 11;
    g.joint({
      id: "spread",
      path: ["jaw"],
      label: "Spread pliers",
      initial: close / range,
      durationTicks: 35,
      motions: [-1, 1].flatMap((side) =>
        [
          ...["jaw.stock", "jaw.tip", "shaft.arm", "grip.sleeve", "grip.heel"].map(
            (id) => id + String(side),
          ),
          ...Array.from(
            { length: teeth },
            (_, i) => "jaw.side" + String(side) + "ridge" + String(i),
          ),
        ].map((root) => ({
          root,
          kind: "hinge" as const,
          pivot: [0, 0, 0] as const,
          axis: [0, -side, 0] as const,
          radians: range,
        })),
      ),
    });
  },
});
