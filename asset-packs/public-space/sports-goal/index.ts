import {
  count,
  metres,
  scalar,
  stock,
  surface,
  timber,
  tint,
  toggle,
  cord,
  type Spec,
} from "../workshop/controls";
import type { Fixture } from "../workshop/fixture";
import type { V } from "../workshop/section";
import { register } from "../workshop/provider";
const controls = {
  width: metres("Clear opening width", 5, 1.2, 8),
  height: metres("Clear opening height", 2.1, 0.8, 3.2),
  depth: metres("Ground depth", 1.48, 0.56, 2.6),
  shoulder: scalar("Top / base depth", 0.49, 0.12, 1),
  gauge: metres("Post radius", 0.052, 0.023, 0.09, 0.001),
  brace: scalar("Rear / front gauge", 0.61, 0.39, 1),
  round: toggle("Tubular mouth"),
  frame: stock("Goal material", "metal", "timber"),
  markings: count("Painted bands per post", 4, 0, 10),
  roof: toggle("Rear upper bar"),
  net: toggle("Net"),
  columns: count("Net bays across", 25, 4, 42),
  rows: count("Net bays high", 11, 3, 20),
  chambers: count("Side and roof bays", 6, 2, 12),
  slack: scalar("Rear net sag / depth", 0.16, 0, 0.4),
  fibre: metres("Cord radius", 0.005, 0.003, 0.011, 0.001),
  paint: tint("Marker bands", 0xbf332c),
  cord,
  timber,
  ...surface,
  metal: tint("Goal frame", 0xf3eee5),
};
/** A single goal. Its clear rectangle excludes the radii of both posts and the
 * underside of the crossbar; the mesh, not a transparent wall, owns net hits. */
class SportsGoalBuilder {
  readonly controls = controls;
  /** @param f - Static goal. @param p - Opening, returns and mesh controls. */
  compose(f: Fixture, p: Spec<typeof controls>) {
    const r = p.gauge,
      x = p.width / 2 + r,
      h = p.height + r,
      d = p.depth,
      q = d * p.shoulder,
      b = p.brace * r;
    const profile = p.round ? r : ([r, r] as const);
    for (const sign of [-1, 1]) {
      const k = "upright" + String(sign),
        a = x * sign;
      f.foot(k, [a, 0, 0]);
      f.foot(k + ".rear", [a, 0, -d]);
      f.bar(k + ".leg", "post", p.frame, [a, 0, 0], [a, h, 0], profile);
      f.bar(k + ".foot", "sill", "trim", [a, b, 0], [a, b, -d], b);
      f.bar(k + ".return", "support", "trim", [a, h, 0], [a, h, -q], b);
      f.bar(k + ".stay", "brace", "trim", [a, h, -q], [a, b, -d], b);
      const gap = h / (p.markings + 0.5);
      for (let i = 0; i < p.markings; i++) {
        const y = (i + 0.62) * gap;
        f.bar(
          k + ".band." + String(i),
          "marking",
          "paint",
          [a, y - 0.21 * gap, 0],
          [a, y + 0.21 * gap, 0],
          p.round ? r * 1.03 : [r * 1.03, r * 1.03],
          { solid: false },
        );
      }
    }
    f.bar("frame.crossbar", "crossbar", p.frame, [-x - r, h, 0], [x + r, h, 0], profile);
    f.bar("frame.base", "sill", "trim", [-x, b, -d], [x, b, -d], b);
    if (p.roof) f.bar("frame.rear", "beam", "trim", [-x, h, -q], [x, h, -q], b);
    f.datum("mouth", [0, p.height / 2, 0]);
    if (!p.net) return;
    // The common sampled centre line makes vertical and horizontal threads
    // meet exactly, even with slack. Half-width and half-height hats vanish
    // along each boundary, so no endpoint moves off a support.
    const rear = (u: number, t: number): V => [
      u * x,
      b + (h - b) * t,
      -(d * (1 - t) + q * t) - p.slack * d * (1 - Math.abs(u)) * (1 - Math.abs(2 * t - 1)),
    ];
    const weave = (id: string, points: V[], i: number) => {
      f.strand(
        "net." + id + "." + String(i),
        "strand",
        "cord",
        points,
        p.fibre,
        i % 2 === 0 ? 1 : 0,
      );
    };
    for (let i = 1; i < p.columns; i++) {
      const u = (2 * i) / p.columns - 1;
      weave("warp", [[x * u, h, 0], rear(u, 1), rear(u, 0.5), rear(u, 0)], i);
    }
    for (let i = 1; i < p.rows; i++) {
      const t = i / p.rows,
        y = b + (h - b) * t;
      weave("weft", [[-x, y, 0], rear(-1, t), rear(0, t), rear(1, t), [x, y, 0]], i);
    }
    for (let i = 1; i < p.chambers; i++) {
      const u = i / p.chambers;
      weave(
        "return",
        [
          [-x, b, -d * u],
          [-x, h, -q * u],
          [x, h, -q * u],
          [x, b, -d * u],
        ],
        i,
      );
    }
    if (!p.roof)
      f.strand("net.ridge", "strand", "cord", [rear(-1, 1), rear(1, 1)], p.fibre * 1.5, 1);
  }
}
export default register(new SportsGoalBuilder(), {
  id: "sports-goal",
  name: "Sports goal",
  category: "Court equipment",
  kg: 74,
  sheet: new URL("./examples.jpg", import.meta.url).href,
  description:
    "A single open goal with independent return geometry, marks and a sagging, optically open net.",
  examples: [
    ["Five-a-side", "Shallow return with a white woven net.", {}],
    [
      "Pitch",
      "Deep unmarked frame and broad mesh.",
      {
        width: 7.32,
        height: 2.44,
        gauge: 0.06,
        depth: 2.1,
        shoulder: 0.72,
        columns: 39,
        rows: 15,
        markings: 0,
        trim: 0x546b65,
      },
    ],
    [
      "Indoor",
      "Square red-banded posts and blue net.",
      {
        width: 3,
        height: 2,
        depth: 1.12,
        shoulder: 0.8,
        markings: 7,
        round: false,
        cord: 0x518aa8,
        slack: 0.04,
        columns: 18,
      },
    ],
    [
      "Training",
      "Unnetted portable timber frame.",
      {
        width: 1.85,
        height: 1.14,
        depth: 0.84,
        shoulder: 0.23,
        markings: 0,
        net: false,
        roof: false,
        frame: "timber",
        round: false,
        wear: 0.6,
      },
    ],
  ],
});
