import type { Vec3 } from "@scenurgy/contracts";
import { block, turned } from "../../../shared/profiles";
import { model } from "../model";

/** A restrained festoon under a beam. The drawn path is a quadratic
 * hanging curve, not a live physics rope or an exact catenary. */
export const harness = model(
  "cable-harness",
  "Suspended cable harness",
  "A carrier with alternating suspended cable spans, jacket colours and end ferrules.",
  {
    span: [9.4, 2.2, 13.4, 0.01, "Beam span (m)"],
    sag: [2.02, 0.28, 3.75, 0.01, "Centre sag (m)"],
    cables: [3, 1, 6, 1, "Parallel lines"],
    separation: [0.21, 0.11, 0.34, 0.01, "Cable spacing (m)"],
    radius: [0.054, 0.021, 0.093, 0.001, "Outer jacket radius (m)"],
    overlap: [0.69, 0.28, 1, 0.01, "Shortest / longest run"],
    sagRatio: [0.63, 0.28, 1, 0.01, "Shallowest / deepest drop"],
    sleeves: [2, 0, 6, 1, "Witness bands per line"],
    alternate: [true, "Alternate jacket enamel"],
  },
  {
    body: 0x374250,
    dark: 0x26272b,
    edge: 0x858281,
    liner: 0x1e222a,
    accent: 0x494956,
    brass: 0x977461,
  },
  [
    ["Roof festoon", "Three trailing supply lines on a common bed.", {}],
    [
      "Single loop",
      "Heavy orange-jacketed drop with twin ferrules.",
      { cables: 1, sag: 1.32, span: 5.31, radius: 0.089, liner: 0x955231, sleeves: 4 },
    ],
    [
      "Shallow bundle",
      "Five tightly spaced runs, matching length.",
      {
        cables: 5,
        span: 11.37,
        overlap: 1,
        sag: 0.84,
        sagRatio: 0.88,
        separation: 0.14,
        radius: 0.046,
        alternate: false,
      },
    ],
  ],
  (d, p) => {
    const r = p.radius;
    if (p.cables > 1 && p.separation < 2.65 * r)
      throw RangeError("Ferrules require more lateral clearance");
    const width = (p.cables - 1) * p.separation + Math.max(0.27, 3 * r);
    d.add("rail", "carriage", "body", block(0, -0.058, 0, p.span, 0.116, width, 0.1), {
      solid: true,
    });
    d.hanger("rail", [0, 0, 0], 12 + p.cables * 7);
    for (const side of [-1, 1])
      d.add(
        "rib" + String(side),
        "flange",
        "dark",
        block(0, -0.13, side * (width * 0.5 - 0.025), p.span * 0.993, 0.073, 0.052, 0.1),
        { last: 1 },
      );
    for (let i = 0; i < p.cables; i++) {
      const t = i / Math.max(1, p.cables - 1),
        z = p.separation * (i - (p.cables - 1) / 2);
      const id = "run" + String(i),
        sag = p.sag * (1 - t * (1 - p.sagRatio));
      const half = (p.span * 0.5 - 0.174) * (1 - t * (1 - p.overlap));
      if (sag > 2.6 * half) throw RangeError("Tight cable turn exceeds the stock curvature");
      const seat = -0.256;
      d.group(id, "strand", [0, seat - sag, z]);
      for (const sx of [-1, 1]) {
        const x = sx * half;
        d.add(
          id + ".grip" + String(sx),
          "clamp",
          "dark",
          block(x, -0.153, z, 0.29, 0.102, 2.61 * r, 0.21),
          { solid: true },
        );
        d.add(
          id + ".plug" + String(sx),
          "coupling",
          "edge",
          turned(
            [
              [-0.197, 1.3 * r, 1.3 * r, x, z],
              [-0.302, 1.21 * r, 1.21 * r, x, z],
            ],
            16,
          ),
          { solid: true },
        );
      }
      // Height y = y0 - s(1-u²), u in [-1,1]. Its derivative is
      // (half,2su,0). The normalized perpendicular plus axis Z gives an
      // untwisted section even for almost-horizontal strands.
      const point = (u: number): Vec3 => [half * u, seat - sag * (1 - u * u), z];
      const row = (u: number, radius: number) => {
        const [x, y] = point(u),
          dy = 2 * sag * u,
          len = Math.hypot(half, dy);
        return Array.from({ length: 8 }, (_, k): Vec3 => {
          const a = (k * Math.PI) / 4,
            q = (radius * Math.cos(a)) / len;
          return [x - q * dy, y + q * half, z + radius * Math.sin(a)];
        });
      };
      d.add(id + ".cable", "strand", p.alternate && i % 2 ? "accent" : "liner", {
        rows: Array.from({ length: 25 }, (_, j) => row(j / 12 - 1, r)),
        round: true,
        bend: true,
      });
      for (let j = 0; j < p.sleeves; j++) {
        const u = ((j + 1) / (p.sleeves + 1)) * 2 - 1,
          delta = Math.min(0.036, (1.1 * r) / half);
        d.add(
          id + ".cuff" + String(j),
          "band",
          j % 2 ? "brass" : "edge",
          { rows: [row(u - delta, r * 1.165), row(u + delta, r * 1.165)], round: true },
          { last: 1 },
        );
      }
      // Eight chord boxes bound the sag. For a unit parabola a chord's
      // greatest distance from the arc is s/(segments²). Absorb the
      // residual locally instead of blocking the whole loop with a wall.
      const segments = 8;
      for (let j = 0; j < segments; j++) {
        const a = point((2 * j) / segments - 1),
          b = point((2 * (j + 1)) / segments - 1);
        const dx = b[0] - a[0],
          dy = b[1] - a[1],
          angle = Math.atan2(dy, dx) / 2;
        d.box(
          id + ".cable",
          [(a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5, z],
          [Math.hypot(dx, dy) + r, 2 * (r + sag / segments ** 2), 2 * r],
          [0, 0, Math.sin(angle), Math.cos(angle)],
        );
      }
    }
  },
);
