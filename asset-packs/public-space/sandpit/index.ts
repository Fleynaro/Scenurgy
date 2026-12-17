import {
  count,
  metres,
  scalar,
  surface,
  timber,
  tint,
  toggle,
  type Spec,
} from "../workshop/controls";
import type { Fixture } from "../workshop/fixture";
import { register } from "../workshop/provider";

const controls = {
  width: metres("Outer board width", 1.94, 1.3, 3.4),
  depth: metres("Outer board depth", 1.78, 1.2, 3.1),
  rim: metres("Rim height", 0.29, 0.2, 0.42),
  planks: count("Courses of timber", 2, 1, 3),
  ledge: metres("Seating board breadth", 0.2, 0.12, 0.32),
  paired: toggle("Opposed seating boards"),
  fill: scalar("Sand height / rim height", 0.7, 0.38, 0.91),
  sand: tint("Mineral grains", 0xcbb181),
  timber,
  ...surface,
};

/** Local Y=0 bears on the play apron. Walls retain a lower bed, never cover
 * the top with timber. Separated plank courses have a real joint line. */
class SandpitBuilder {
  readonly controls = controls;
  compose(f: Fixture, p: Spec<typeof controls>) {
    const w = p.width,
      d = p.depth,
      t = 0.055,
      cap = 0.029,
      h = p.rim,
      course = h / p.planks;
    for (const s of [-1, 1]) {
      for (let j = 0; j < p.planks; j++) {
        const y = (j + 0.5) * course;
        f.box(
          "end" + s + ".plank" + j,
          "board",
          "timber",
          [0, y, (s * (d - t)) / 2],
          [w, course - 0.003, t],
        );
        f.box(
          "side" + s + ".plank" + j,
          "board",
          "timber",
          [(s * (w - t)) / 2, y, 0],
          [t, course - 0.003, d - 2 * t],
        );
      }
      if (p.paired || s < 0)
        f.box(
          "perch" + s + ".board",
          "seat",
          "timber",
          [0, h + cap / 2, (s * (d + t - p.ledge)) / 2],
          [w + 0.025, cap, p.ledge],
        );
      for (const z of [-1, 1]) {
        const x = s * (w / 2 - t - 0.034),
          tip = z * (d / 2 - t - 0.034),
          group = "corner" + s + "_" + z;
        f.foot(group, [x, 0, tip]);
        f.box(group + ".cleat", "brace", "timber", [x, h / 2, tip], [0.068, h, 0.068]);
        f.bar(
          group + ".head",
          "bolt",
          "metal",
          [s * (w / 2 - 0.002), h * 0.67, tip],
          [s * (w / 2 + 0.003), h * 0.67, tip],
          0.01,
          { last: 0 },
        );
      }
    }
    const height = h * p.fill;
    f.box(
      "bed.sand",
      "inlay",
      "sand",
      [0, height / 2, 0],
      [w - 2 * t + 0.002, height, d - 2 * t + 0.002],
    );
    f.datum("sand-surface", [0, height, 0]);
  }
}
export default register(new SandpitBuilder(), {
  id: "sandpit",
  name: "Courtyard sandpit",
  category: "Play structures",
  kg: 143,
  description:
    "Low retaining boards and real seated edges around an independently filled bed of procedural mineral grains.",
  examples: [
    ["Boarded square", "Two opposing perches and a warm, shallow bed.", {}],
    [
      "Narrow garden bed",
      "One short-ended bench above three narrow retaining courses.",
      { width: 1.55, depth: 2.63, paired: false, planks: 3, ledge: 0.16, fill: 0.54 },
    ],
    [
      "Long communal pit",
      "A wide, low two-sided timber play bed.",
      { width: 3.15, depth: 1.72, rim: 0.24, ledge: 0.28, fill: 0.81 },
    ],
  ],
});
