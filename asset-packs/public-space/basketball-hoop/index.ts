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
import { turn, type V } from "../workshop/section";
import { register } from "../workshop/provider";

const controls = {
  height: metres("Top of rim", 3.05, 1.6, 4.1),
  reach: metres("Board front from mast", 1.29, 0.6, 2.1),
  rake: metres("Mast offset at shoulder", 0.18, -0.38, 0.58),
  mast: metres("Mast radius", 0.105, 0.055, 0.16, 0.005),
  round: toggle("Tubular mast"),
  brace: toggle("Diagonal board stays"),
  padding: metres("Post padding height", 1.24, 0, 1.5),
  width: metres("Backboard width", 1.8, 0.97, 2.3),
  depth: metres("Board thickness", 0.041, 0.023, 0.085, 0.001),
  rise: metres("Backboard height", 1.05, 0.6, 1.45),
  glazing: stock("Backboard material", "glass", "timber", "metal"),
  target: toggle("Target markings"),
  radius: metres("Clear rim radius", 0.225, 0.16, 0.32, 0.005),
  tube: metres("Rim gauge", 0.022, 0.014, 0.04, 0.001),
  gap: metres("Rim to board gap", 0.15, 0.08, 0.36),
  cords: count("Paired suspension cords", 12, 0, 20),
  length: metres("Net drop", 0.44, 0.22, 0.71),
  twist: scalar("Net twist", 58, 15, 88, 1, "°"),
  outlet: scalar("Net outlet / rim radius", 0.66, 0.41, 0.95),
  pad: tint("Padding", 0x286689),
  glass: tint("Glazing tint", 0xa4c9d1),
  paint: tint("Board marks", 0xf5f2e9),
  timber,
  cord,
  ...surface,
  trim: tint("Rim enamel", 0xe75522),
};
/** Raked support and a true open rim with crossed, tapering net cords. */
class BasketballHoopBuilder {
  readonly controls = controls;
  /** @param f - Static half-court fixture only. @param p - Independent dimensions. */
  compose(f: Fixture, p: Spec<typeof controls>) {
    const h = p.height,
      x = p.width / 2,
      d = p.reach,
      b = h - p.rise * 0.19,
      y = b + p.rise * 0.5,
      r = p.radius,
      t = p.tube,
      m = p.mast,
      shoulder = h * 0.67,
      z = d + p.gap + r + t;
    const mast = (u: number): V => [0, 0.11 + (shoulder - 0.11) * u, p.rake * u];
    f.foot("socket", [0, 0, 0]);
    f.datum("rim", [0, h, z]);
    f.box("stand.foot", "footing", "metal", [0, 0.075, 0], [5 * m, 0.15, 5 * m]);
    f.bar("stand.mast", "post", "metal", mast(0), mast(1), p.round ? m : [m, m]);
    // Measure vertical coverage, not arclength or a fraction of a fixed
    // mast. A shortened support clips its sleeve at the upper joint.
    if (p.padding)
      f.bar(
        "stand.pad",
        "pad",
        "pad",
        mast(0),
        mast(Math.min(1, p.padding / (shoulder - 0.11))),
        p.round ? 1.54 * m : [1.49 * m, 1.49 * m],
      );
    f.bar("stand.arm", "support", "metal", mast(1), [0, y, d - p.depth], m * 0.78);
    if (p.brace)
      for (const side of [-1, 1]) {
        f.bar(
          "stand.stay." + String(side),
          "brace",
          "metal",
          mast(0.82),
          [side * 0.7 * x, y - 0.18 * p.rise, d - p.depth],
          0.38 * m,
        );
      }
    f.box("target.panel", "board", p.glazing, [0, y, d - p.depth / 2], [p.width, p.rise, p.depth]);
    // Frame and target are narrow solid strips, not a second opaque sheet
    // across clear glazing. Front marks stand proud to avoid coplanar flicker.
    for (const side of [-1, 1]) {
      f.box(
        "target.jamb." + String(side),
        "sill",
        "metal",
        [side * x, y, d - p.depth / 2],
        [0.04, p.rise, p.depth + 0.024],
      );
      f.box(
        "target.edge." + String(side),
        "sill",
        "metal",
        [0, y + side * p.rise * 0.5, d - p.depth / 2],
        [p.width + 0.04, 0.04, p.depth + 0.024],
      );
      if (p.target) {
        const w = Math.min(x * 0.7, r * 1.35),
          rise = p.rise * 0.42;
        f.box(
          "target.side." + String(side),
          "marking",
          "paint",
          [side * w, h + rise / 2, d + 0.006],
          [0.035, rise, 0.012],
          { solid: false },
        );
        f.box(
          "target.line." + String(side),
          "marking",
          "paint",
          [0, h + (rise * (side + 1)) / 2, d + 0.006],
          [2 * w + 0.035, 0.035, 0.012],
          { solid: false },
        );
      }
    }
    f.box(
      "rim.hanger",
      "hanger",
      "trim",
      [0, h - t * 1.4, d + p.gap / 2],
      [0.65 * r, t * 2, p.gap + 1.2 * t],
    );
    f.bar("rim.ring", "hoop", "trim", [0, h - t, z], [0, h, z], r + t, { bore: r / (r + t) });
    for (let j = 0; j < p.cords; j++) {
      const a = (j * turn) / p.cords;
      const node = (angle: number, scale: number, drop: number): V => [
        (r + 0.5 * t) * scale * Math.cos(angle),
        h - t - drop,
        z + (r + 0.5 * t) * scale * Math.sin(angle),
      ];
      // Opposite helices form a diamond weave on a narrowed throat. Keep
      // every anchor but remove fibre micro-geometry at long viewing range.
      for (const sign of [-1, 1]) {
        const phases = Array.from({ length: 6 }, (_, i) => {
          const u = i / 5,
            angle = a + (sign * u * p.twist * Math.PI) / 180;
          return node(angle, p.outlet + (1 - p.outlet) * (1 - u) ** 2, u * p.length);
        });
        f.strand("net." + String(j) + "." + String(sign), "strand", "cord", phases, 0.0045, 1);
      }
      if (p.cords > 2)
        f.bar(
          "net.loop." + String(j),
          "strand",
          "cord",
          node(a, 1, 0),
          node(a + turn / p.cords, 1, 0),
          0.006,
          { last: 0 },
        );
    }
  }
}
export default register(new BasketballHoopBuilder(), {
  id: "basketball-hoop",
  name: "Basketball hoop",
  category: "Court equipment",
  kg: 212,
  sheet: new URL("./examples.jpg", import.meta.url).href,
  description:
    "Independent raked support, open ring, optional glass backboard and a pair of woven helices at every net anchor.",
  examples: [
    ["Glass court", "Padded mast, glazing and diamond net.", {}],
    [
      "Schoolyard",
      "Short painted board and netless ring.",
      {
        glazing: "metal",
        width: 1.2,
        rise: 0.81,
        reach: 0.88,
        height: 2.38,
        padding: 0,
        round: false,
        rake: 0,
        cords: 0,
        metal: 0x3c6754,
        wear: 0.63,
      },
    ],
    [
      "Timber panel",
      "Stained timber and narrow, steep net.",
      {
        glazing: "timber",
        width: 1.56,
        rise: 0.88,
        reach: 1.01,
        padding: 0.86,
        twist: 76,
        length: 0.61,
        timber: 0xc48146,
        metal: 0x354552,
        pad: 0x232628,
      },
    ],
    [
      "Midnight",
      "Open glass, offset steel upright and blue cords.",
      {
        target: false,
        rake: -0.21,
        brace: false,
        padding: 0,
        reach: 1.6,
        trim: 0x46b4db,
        cord: 0x5ccade,
        metal: 0x383559,
        width: 2.04,
      },
    ],
  ],
});
