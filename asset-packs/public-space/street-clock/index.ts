import type { AssetConstruction } from "@scenurgy/asset-sdk";
import { inlays } from "../workshop/lighting";
import {
  count,
  metres,
  scalar,
  stock,
  stone,
  surface,
  tint,
  toggle,
  lighting,
  type Spec,
} from "../workshop/controls";
import type { Fixture } from "../workshop/fixture";
import { turn, type V } from "../workshop/section";
import { register } from "../workshop/provider";
const controls = {
  clearance: metres("Clearance beneath case", 2.25, 1.3, 4.5),
  radius: metres("Clock radius", 0.64, 0.28, 1.35),
  depth: metres("Case depth", 0.21, 0.09, 0.42),
  post: metres("Post radius", 0.095, 0.045, 0.16, 0.005),
  plinth: metres("Foot height", 0.36, 0.14, 0.72),
  shoulder: scalar("Post taper", 0.68, 0.45, 1),
  bands: count("Column bands", 3, 0, 8),
  bezel: scalar("Bezel width / radius", 0.088, 0.045, 0.18, 0.001),
  turned: toggle("Turned column"),
  twin: toggle("Second dial on reverse"),
  ticks: count("Marks per hour", 5, 1, 5),
  hours: count("Hour", 10, 0, 11),
  minutes: count("Minute", 8, 0, 59),
  hand: scalar("Minute hand reach", 0.74, 0.56, 0.85),
  finial: metres("Finial rise", 0.27, 0, 0.7),
  stand: stock("Post stock", "metal", "stone", "trim"),
  glow: toggle("Backlit dial", false),
  paint: tint("Dial enamel", 0xf3e7cc),
  ...lighting,
  stone,
  ...surface,
};
/** One static dial or a synchronized pair. Clock time is a durable assignment,
 * never sampled from system time during viewer reload or recipe replay. */
class StreetClockBuilder {
  readonly controls = controls;
  /** @param p - Authored display time and case. @param stock - Checked hands and dials.
   * @param level - Actual display detail. Both hands share a 12:1 gear and one
   * clock setting. The opposing dial is mirrored so it too reads clockwise. */
  preview(p: Spec<typeof controls>, stock: AssetConstruction, level: number) {
    const start = p.hours * 60 + p.minutes;
    // Quarter-hour detents keep the menu finite without rounding an edited time.
    // 0 and 719 are distinct dial positions. No host wall clock participates.
    const minuteTicks = [
      ...new Set([...Array.from({ length: 48 }, (_, i) => 15 * i), 719, start]),
    ].sort((a, b) => a - b);
    const pivot: V = [0, p.clearance + p.radius, 0];
    return {
      joints: [
        {
          id: "time",
          label: "Set clock",
          initial: start / 719,
          durationTicks: 540,
          stops: minuteTicks.map((minute) => ({
            id: "minute." + String(minute),
            label:
              String(Math.floor(minute / 60) || 12) + ":" + String(minute % 60).padStart(2, "0"),
            value: minute / 719,
          })),
          motions: (p.twin ? [1, -1] : [1]).flatMap((side) =>
            (["hour", "minute"] as const).map((hand) => ({
              root: (side === 1 ? "front." : "rear.") + hand,
              kind: "hinge" as const,
              pivot,
              axis: [0, 0, 1] as const,
              radians: (-side * turn * 719) / (hand === "hour" ? 720 : 60),
            })),
          ),
        },
      ],
      ...inlays(
        p,
        stock,
        level,
        "dial light",
        2.4 * p.radius,
        ([x, y, z]) => [x, y, Math.sign(z) * (p.depth / 2 + 0.13 * p.radius)],
        2,
      ),
    };
  }

  /** @param f - Fixture in local metres. @param p - Checked clock configuration. */
  compose(f: Fixture, p: Spec<typeof controls>) {
    const h = p.clearance,
      r = p.radius,
      mid = h + r,
      t = p.post,
      d = p.depth / 2,
      rim = r * (1 - p.bezel);
    const axis = (y: number): V => [0, y, 0],
      face = (z: number): V => [0, mid, z];
    f.foot("socket", axis(0));
    f.datum("hub", face(d));
    f.bar("column.foot", "footing", p.stand, axis(0), axis(p.plinth), t * 2.55, { taper: 0.68 });
    f.bar("column.shaft", "post", p.stand, axis(p.plinth), axis(h + 0.02), p.turned ? t : [t, t], {
      taper: p.shoulder,
    });
    for (let i = 0; i < p.bands; i++) {
      const k = (i + 0.5) / p.bands,
        y = p.plinth + (h - p.plinth) * k;
      f.bar(
        "column.collar." + String(i),
        "collar",
        "trim",
        axis(y - 0.065 * t),
        axis(y + 0.065 * t),
        1.23 * t * (1 - k + k * p.shoulder),
        { last: 1 },
      );
    }
    f.bar("column.shoulder", "cap", p.stand, axis(h - t), axis(h + t * 0.42), t * 0.88, {
      taper: 1.74,
    });
    f.bar("case.drum", "wall", "metal", face(-d), face(d), r);
    if (p.finial) {
      f.bar(
        "case.finial",
        "cap",
        "trim",
        axis(mid + r - 0.018),
        axis(mid + r + p.finial),
        0.12 * r,
        { taper: 0.11 },
      );
    }
    for (const s of p.twin ? [1, -1] : [1]) {
      const k = s === 1 ? "front" : "rear";
      const on = (depth: number): V => face(s * (d + depth));
      f.bar(k + ".rim", "rim", "trim", on(0), on(0.056 * r), r, { bore: rim / r, solid: false });
      f.bar(k + ".dial", "face", p.glow ? "light" : "paint", on(0), on(0.02 * r), rim, {
        solid: false,
      });
      // Adjacent hands move in separate depth planes even at midnight.
      // Reflection in X on the back keeps both faces clockwise to their reader.
      const point = (fraction: number, length: number, z: number): V => [
        s * rim * length * Math.sin(turn * fraction),
        mid + rim * length * Math.cos(turn * fraction),
        s * (d + z * r),
      ];
      for (let i = 0; i < 12 * p.ticks; i++) {
        const major = i % p.ticks === 0,
          at = (l: number) => point(i / (12 * p.ticks), l, 0.032);
        f.bar(
          k + ".tick." + String(i),
          "tick",
          "metal",
          at(major ? 0.77 : 0.884),
          at(0.951),
          [r * (major ? 0.022 : 0.006), r * 0.009],
          { last: major ? 2 : 0, solid: false },
        );
      }
      for (const [name, angle, reach, width, z] of [
        ["hour", (p.hours + p.minutes / 60) / 12, p.hand * 0.69, 0.044, 0.056],
        ["minute", p.minutes / 60, p.hand, 0.025, 0.089],
      ] as const) {
        f.bar(
          k + "." + name,
          "hand",
          "metal",
          point(angle, -0.14, z),
          point(angle, reach, z),
          [r * width, r * 0.013],
          { taper: 0.66, solid: false },
        );
      }
      f.bar(k + ".boss", "hub", "trim", on(0.019 * r), on(0.12 * r), 0.08 * r, {
        solid: false,
        taper: 0.8,
      });
    }
  }
}
export default register(new StreetClockBuilder(), {
  id: "street-clock",
  name: "Street clock",
  category: "Civic landmarks",
  kg: 145,
  sheet: new URL("./examples.jpg", import.meta.url).href,
  description:
    "A freestanding pedestal clock with a true rear dial, user-set display time and independent dial furniture.",
  examples: [
    ["Brass dial", "Turned column and brass rim.", {}],
    [
      "White enamel",
      "Broad minimalist single face.",
      {
        finial: 0,
        turned: false,
        twin: false,
        bands: 0,
        ticks: 1,
        trim: 0xe63725,
        metal: 0x263135,
        paint: 0xf4f5f0,
        minutes: 42,
        hours: 1,
        radius: 0.88,
      },
    ],
    [
      "After dark",
      "Backlit dial and cool metal.",
      {
        glow: true,
        light: 0xb2eef0,
        emission: 0.7,
        stand: "trim",
        trim: 0x587b8b,
        radius: 0.52,
        clearance: 1.84,
        finial: 0,
        hours: 7,
        minutes: 21,
        ticks: 2,
      },
    ],
    [
      "Stone base",
      "Tall column with aged fittings.",
      {
        stand: "stone",
        post: 0.15,
        plinth: 0.68,
        bands: 6,
        wear: 0.71,
        radius: 0.79,
        clearance: 2.8,
        finial: 0.48,
        trim: 0xa38559,
        paint: 0xe4d3a8,
        hours: 5,
        minutes: 53,
      },
    ],
  ],
});
