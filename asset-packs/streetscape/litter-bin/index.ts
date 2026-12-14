import type { Assembly } from "../construction/assembly";
import type { V } from "../construction/frame";
import {
  count,
  finish,
  range,
  stockChoice,
  tint,
  toggle,
  wood,
  stone,
  type Values,
} from "../construction/inputs";
import { register } from "../construction/provider";

const controls = {
  units: count("Collection apertures", 1, 1, 4),
  gap: range("Gap between envelopes", 0.13, 0.025, 0.6, 0.005, "m"),
  height: range("Rim height", 0.84, 0.44, 1.45, 0.01, "m"),
  radius: range("Outer stave apothem", 0.24, 0.16, 0.46, 0.01, "m"),
  walls: count("Facets around opening", 18, 4, 24),
  gauge: range("Stave thickness", 0.024, 0.015, 0.036, 0.001, "m"),
  seams: range("Open seam fraction", 0.13, 0, 0.45),
  foot: range("Raised pedestal height", 0.076, 0.035, 0.19, 0.001, "m"),
  rim: range("Rim height", 0.06, 0.032, 0.11, 0.001, "m"),
  rings: count("Binding hoops", 2, 0, 4),
  liner: toggle("Inset rubber liner", true),
  hood: toggle("Rain hood", true),
  clearance: range("Aperture height", 0.23, 0.12, 0.37, 0.01, "m"),
  overhang: range("Hood / casing radius", 1.14, 1, 1.48),
  crown: range("Hood rise", 0.09, 0.02, 0.24, 0.01, "m"),
  nose: range("Top / bottom radius", 0.79, 0.12, 1),
  alternate: toggle("Alternate rim finish", false),
  wallStock: stockChoice("Stave stock", "wood", "metal", "stone", "paint"),
  hoodStock: stockChoice("Hood stock", "metal", "wood", "paint"),
  paint: tint("Aperture coating", 0x34796b),
  lining: tint("Liner", 0x262833),
  wood,
  stone,
  ...finish,
};

/** The rim consists of tangential facets, never a filled disc pretending
 * to be a hole. A separate floor sits inside the foot of the basket. */
class LitterBinBuilder {
  readonly controls = controls;
  /** @param w - Measured member survey. @param p - Bin row and section. */
  compose(w: Assembly, p: Values<typeof controls>) {
    const r = p.radius,
      t = p.gauge,
      n = p.walls,
      halfAngle = Math.PI / n,
      round = n !== 4,
      outer = (r + t * 0.65) / Math.cos(halfAngle),
      cover = outer * p.overhang,
      roof = p.height + p.clearance,
      step = 2 * (p.hood ? cover : outer) + p.gap;
    for (let i = 0; i < p.units; i++) {
      const group = "basket." + String(i),
        x = (i - (p.units - 1) / 2) * step,
        marker = i % 2 && p.alternate ? "trim" : "paint",
        at = (y: number): V => [x, y, 0];
      w.foot(group, at(0));
      w.datum(group + ".mouth", at(p.height));
      w.rod(group, "base", "shoe", "metal", at(0), at(p.foot), r * 0.91, { taper: 1.06 }, round);
      // A flat plate below, clear centre above. Polygon circumscription
      // ensures the narrowest corner touches even a widely spaced stave.
      w.rod(
        group,
        "floor",
        "pan",
        "metal",
        at(p.foot * 0.72),
        at(p.foot + 0.02),
        round ? outer : r + t * 0.61,
        { broad: true },
        round,
      );
      for (let j = 0; j < n; j++) {
        const angle = j * halfAngle * 2,
          id = String(j),
          place = (height: number, d: number): V => [
            x - d * Math.sin(angle),
            height,
            d * Math.cos(angle),
          ],
          width = (apothem: number) => 2 * apothem * Math.tan(halfAngle),
          exposed = p.height - p.rim - p.foot;
        // The wall width is based on the inner junction. Rim and binding
        // use the outer edge to close corner seams, independent of slat pitch.
        w.box(
          group,
          "stave",
          id,
          p.wallStock,
          place(p.foot + exposed / 2, r),
          [width(r - t / 2) * (1 - p.seams), exposed, t],
          { angle },
        );
        w.box(
          group,
          "rim",
          id,
          marker,
          place(p.height - p.rim / 2, r - 0.25 * t),
          [width(r + t * 0.65), p.rim, t * 1.8],
          { angle },
        );
        if (p.liner)
          w.box(
            group,
            "liner",
            id,
            "lining",
            place(p.foot + exposed / 2, r - t * 0.78),
            [width(r - t * 0.53), exposed, t * 0.49],
            { angle },
          );
        for (let k = 0; k < p.rings; k++) {
          const y = p.foot + (exposed * (k + 1)) / (p.rings + 1);
          w.box(
            group,
            "band",
            id + "." + String(k),
            "metal",
            place(y, r + t * 0.52),
            [width(r + t * 0.65), Math.min(0.031, exposed * 0.1), t * 0.24],
            { angle, last: 1 },
          );
          w.rod(
            group,
            "fastener",
            id + "." + String(k),
            "trim",
            place(y, r + t * 0.58),
            place(y, r + t * 0.8),
            0.006,
            { last: 0, fine: true },
          );
        }
      }
      if (p.hood) {
        // Side brackets attach to actual side facets. For an odd number of
        // sides the closest two staves, rather than ideal +/- X, are used.
        for (const side of [-1, 1]) {
          const a = 2 * halfAngle * Math.round((n * side) / 4),
            support = (height: number): V => [x - r * Math.sin(a), height, r * Math.cos(a)];
          w.rod(
            group,
            "brace",
            side === 1 ? "left" : "right",
            "metal",
            support(p.height - p.rim * 0.5),
            support(roof + 0.007),
            0.021,
          );
        }
        w.rod(
          group,
          "hood",
          "cap",
          p.hoodStock,
          at(roof),
          at(roof + p.crown),
          round ? cover : (r + t * 0.65) * p.overhang,
          { broad: true, taper: p.nose },
          round,
        );
        w.rod(
          group,
          "band",
          "edge",
          marker,
          at(roof - 0.009),
          at(roof + 0.003),
          round ? cover * 1.012 : (r + t * 0.65) * p.overhang * 1.012,
          { broad: true, last: 1 },
          round,
        );
      }
    }
  }
}
export default register(new LitterBinBuilder(), {
  id: "litter-bin",
  name: "Street litter bins",
  category: "Sanitation",
  kg: 58,
  sheet: new URL("./examples.jpg", import.meta.url).href,
  description: "Open-top pitched staves, separate floor, lining and independent rain hoods.",
  presets: [
    ["Garden bin", "Timber slats, twin binding strips and weather cover.", {}],
    [
      "Separated waste",
      "Side-by-side square receptacles with independent colour markers.",
      {
        units: 2,
        walls: 4,
        wallStock: "metal",
        rings: 0,
        seams: 0.02,
        hood: false,
        alternate: true,
        rim: 0.082,
        trim: 0xebad2d,
        paint: 0x3383c4,
        metal: 0x4f636e,
      },
    ],
    [
      "Old precinct",
      "Octagonal stone containers with a heavy cast rim.",
      {
        units: 2,
        walls: 8,
        height: 0.64,
        gap: 0.28,
        wallStock: "stone",
        seams: 0.04,
        hood: false,
        rings: 1,
        paint: 0x665041,
        stone: 0xcfb995,
        wear: 0.78,
        lining: 0x322e27,
      },
    ],
    [
      "Rain bank",
      "Three compact raised lids in alternating trims.",
      {
        units: 3,
        gap: 0.055,
        walls: 14,
        height: 0.91,
        foot: 0.148,
        wallStock: "metal",
        rings: 0,
        seams: 0.25,
        hoodStock: "paint",
        crown: 0.15,
        nose: 0.48,
        overhang: 1.09,
        alternate: true,
        metal: 0x4a5262,
        trim: 0xe5cc64,
        paint: 0x499997,
        clearance: 0.18,
      },
    ],
  ],
});
