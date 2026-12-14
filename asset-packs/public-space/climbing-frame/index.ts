import {
  count,
  metres,
  scalar,
  stock,
  surface,
  timber,
  tint,
  toggle,
  type Spec,
} from "../workshop/controls";
import type { Fixture } from "../workshop/fixture";
import { turn, type V } from "../workshop/section";
import { register } from "../workshop/provider";
const controls = {
  radius: metres("Base radius", 1.95, 0.9, 3.6),
  height: metres("Crown height", 1.98, 1.1, 3.7),
  sides: count("Struts per belt", 10, 5, 16),
  tiers: count("Stacked belts", 4, 2, 6),
  taper: scalar("Crown / base radius", 0.21, 0.09, 0.8),
  convexity: scalar("Meridian fullness", 0.73),
  twist: scalar("Offset per belt (in bays)", 0.5, -0.5, 0.5, 0.01),
  radiusBar: metres("Tube radius", 0.026, 0.015, 0.047, 0.001),
  joint: scalar("Hub / tube radius", 1.67, 1.15, 2.34),
  triangulate: toggle("Second diagonal"),
  footRing: toggle("Lower rail"),
  spokes: toggle("Crown spokes"),
  alternate: toggle("Alternate belt colours"),
  frame: stock("Strut material", "metal", "timber"),
  pad: tint("Joint sleeves", 0xdee8df),
  timber,
  ...surface,
};
/** Polygonal climbing dome. A ring station is computed by address, never by
 * advancing a mutable cursor; every spoke, diagonal and belt agrees exactly. */
class ClimbingFrameBuilder {
  readonly controls = controls;
  /** @param f - Independent assembly. @param p - Radius, profile and topology. */
  compose(f: Fixture, p: Spec<typeof controls>) {
    const n = p.sides,
      r = p.radiusBar;
    const point = (i: number, j: number): V => {
      const t = j / p.tiers;
      // Interpolate between a conical slope and a rounded crown. Both endpoint
      // radii remain fixed; signed twist displaces whole levels in bay units.
      const radius =
        p.radius *
        (p.taper +
          (1 - p.taper) *
            ((1 - p.convexity) * (1 - t) + p.convexity * Math.cos((t * Math.PI) / 2)));
      const a = (turn * (((i + n) % n) + p.twist * j)) / n;
      return [radius * Math.cos(a), r * 2.5 + (p.height - r * 2.5) * t, radius * Math.sin(a)];
    };
    for (let j = 0; j <= p.tiers; j++) {
      for (let i = 0; i < n; i++) {
        const k = "belt" + String(j) + "." + String(i),
          a = point(i, j);
        const base = (h: number): V => [a[0], h, a[2]];
        if (!j) {
          f.foot(k, base(0));
          f.bar(k + ".shoe", "footing", "metal", base(0), a, r * 2.15, { taper: 0.73 });
        }
        if (j || p.footRing)
          f.bar(
            k + ".rail",
            "rung",
            p.alternate && j % 2 ? "trim" : p.frame,
            a,
            point(i + 1, j),
            r,
          );
        const hub = p.joint * r;
        f.bar(k + ".hub", "joint", "pad", base(a[1] - hub * 0.8), base(a[1] + hub * 0.8), hub, {
          last: 1,
        });
        if (j < p.tiers) {
          f.bar(k + ".strut", "brace", p.frame, a, point(i, j + 1), r);
          if (p.triangulate)
            f.bar(
              k + ".diagonal",
              "brace",
              "trim",
              a,
              point(i + (p.twist > 0 ? -1 : 1), j + 1),
              r * 0.87,
            );
        } else if (p.spokes) f.bar(k + ".spoke", "support", p.frame, a, [0, p.height, 0], r);
      }
    }
    if (p.spokes)
      f.bar(
        "crown.hub",
        "joint",
        "pad",
        [0, p.height - r * 1.4, 0],
        [0, p.height + r * 1.4, 0],
        r * 2.54,
      );
    f.datum("crown", point(0, p.tiers));
  }
}
export default register(new ClimbingFrameBuilder(), {
  id: "climbing-frame",
  name: "Climbing frame",
  category: "Play structures",
  kg: 176,
  sheet: new URL("./examples.jpg", import.meta.url).href,
  description:
    "Open triangulated climbing dome, tapered climbing tower or twisted frame. Control the ring phase and meridian.",
  examples: [
    ["Sun dome", "Twisted triangular belts with sleeve joints.", {}],
    [
      "Rope tower",
      "Open vertical bays and timber climbing bars.",
      {
        radius: 1.1,
        height: 2.67,
        sides: 6,
        tiers: 6,
        taper: 0.79,
        twist: 0,
        convexity: 0,
        triangulate: false,
        spokes: false,
        frame: "timber",
        trim: 0x407c7a,
      },
    ],
    [
      "Spiral",
      "Blue half-turn lattice with a wide open crown.",
      {
        radius: 1.53,
        height: 2.63,
        sides: 9,
        tiers: 5,
        taper: 0.39,
        twist: -0.47,
        metal: 0x1161bf,
        trim: 0x20baa7,
        pad: 0xf5bd34,
        spokes: false,
      },
    ],
    [
      "Low pyramid",
      "Five ribs rise from a broad pentagonal footing.",
      {
        sides: 5,
        tiers: 3,
        height: 1.39,
        radius: 2.15,
        convexity: 0,
        taper: 0.14,
        footRing: false,
        alternate: false,
        metal: 0xcf4a3b,
        trim: 0xaa3d36,
        pad: 0x453e3d,
      },
    ],
  ],
});
