import { ferrule } from "../construction/fastener";
import {
  count,
  dial,
  finish,
  flag,
  m,
  markings,
  rubber,
  type Assignment,
} from "../construction/controls";
import { across, type Survey } from "../construction/survey";
import { fixture } from "../construction/provider";
const schema = {
  length: m("Roller length", 1.35, 0.48, 3.6),
  diameter: m("Rubber diameter", 0.49, 0.2, 1.3),
  bore: dial("Through-bore / diameter", 0.39, 0.18, 0.72),
  flange: dial("Mount overrun / diameter", 0.25, 0.15, 0.5),
  thickness: m("Backing plate", 0.031, 0.014, 0.085, 0.001),
  projection: dial("Rib rise / radius", 0.11, 0.04, 0.21),
  bands: count("Protective ribs", 5, 0, 11),
  fill: dial("Rib width / pitch", 0.35, 0.1, 0.76),
  rings: flag("Coloured end rings"),
  bolts: count("Fixings per flange", 3, 1, 7),
  rubber,
  ...finish,
  ...markings,
};
/** One fixed hollow cylindrical fender on a backplate. The mounting surface
 * is the XY plane at Z=0; the unit does not construct a boat or a quay. */
class DockFender {
  /** @param w - Local mount drawing. @param p - Diameter, bearing and rib pattern. */
  readonly draw = (w: Survey, p: Assignment<typeof schema>) => {
    const d = p.diameter,
      r = d / 2,
      len = p.length,
      b = p.thickness,
      t = p.flange * d,
      h = d + 2 * t,
      y = h / 2,
      z = b + r * (1 + p.projection),
      sides = p.bands + 2;
    w.piece("mount.plate.back", "steel", [0, y, b / 2], [len + 0.08, h, b], { bevel: 0.011 });
    // A shallow saddle bridges the rib clearance so the cylinder still has
    // a physical seat when the director requests no outer ribbing at all.
    w.piece(
      "mount.rail.saddle",
      "rubber",
      [0, y, b + r * p.projection * 0.65],
      [len * 0.9, d * 0.32, r * p.projection * 1.3],
      { bevel: 0.009 },
    );
    w.piece(
      "drum.barrel.sleeve",
      "rubber",
      [0, y, z],
      [d, d, len],
      { bore: p.bore, rotation: across },
      "sleeve",
    );
    const pitch = len / sides,
      outer = d * (1 + p.projection);
    for (let i = 0; i < sides; i++) {
      const end = i === 0 || i === sides - 1;
      if (end && !p.rings) continue;
      // The outer rib owns only the added annulus: keeping its inner
      // diameter equal to the core avoids painting over the axial bore.
      w.piece(
        `drum.band.${String(i)}`,
        end ? "stripe" : "rubber",
        [(i + 0.5) * pitch - len / 2, y, z],
        [outer, outer, pitch * p.fill],
        { bore: d / outer, rotation: across, solid: false },
        "sleeve",
      );
    }
    if (w.close)
      for (const side of [-1, 1]) {
        // Raised mould marks follow both cheek faces. Their through diameter
        // never intrudes into the through-bore, including the thinnest wall.
        const ident = side === 1 ? "right" : "left";
        const pitch = (1 - p.bore) * d;
        for (let j = 0; j < (w.ultra ? 2 : 1); j++) {
          const outside = d - (0.16 + j * 0.4) * pitch;
          w.piece(
            `${ident}.band.${String(j)}`,
            "rubber",
            [side * (len / 2 + d * 0.003), y, z],
            [outside, outside, d * 0.009],
            { last: 0, rotation: across, bore: 1 - (0.13 * pitch) / outside },
            "sleeve",
          );
        }
      }
    for (const side of [-1, 1])
      for (let j = 0; j < p.bolts; j++) {
        const group = side === 1 ? "upper" : "lower",
          x = len * ((j + 0.5) / p.bolts - 0.5),
          v = y + side * (r + t / 2),
          width = Math.min(0.062, t * 0.61, (len * 0.65) / p.bolts);
        w.piece(
          `${group}.washer.${String(j)}`,
          "alloy",
          [x, v, b + 0.003],
          [width, width, 0.006],
          { last: 1 },
          "pin",
        );
        w.piece(
          `${group}.bolt.${String(j)}`,
          "steel",
          [x, v, b + 0.011],
          [width * 0.63, width * 0.63, 0.011],
          { last: 0 },
          "pin",
        );
        if (w.close) ferrule(w, group, j, [x, v, b + 0.006], width, 0.0105, false);
        w.port(group + "." + String(j), [x, v, 0], "backplate");
      }
    // This datum describes the central rubber, not the crest of a rib.
    w.port("centre", [0, y, z], "axle", across);
    w.port("contact", [0, y, z + (p.bands % 2 ? outer : d) / 2], "berth");
  };
}
export default fixture({
  id: "dock-fender",
  name: "Quay fender",
  category: "Harbour",
  description: "A hollow rubber sleeve with separate ribs, fasteners and backing plate.",
  kg: 95,
  sheet: new URL("./presets.jpg", import.meta.url).href,
  schema,
  draw: new DockFender().draw,
  presets: [
    ["Ferry berth", "Sleeve with a deep axial bore.", {}],
    [
      "Plain buffer",
      "Unmarked short rubber tube.",
      { bands: 0, rings: false, length: 0.68, diameter: 0.39, bore: 0.54, wear: 0.76, bolts: 2 },
    ],
    [
      "Long rub rail",
      "Slim sleeve with tightly spaced ribs.",
      { diameter: 0.28, length: 2.55, bands: 9, bolts: 6, stripe: 0xe36a39, steel: 0x74533b },
    ],
    [
      "Heavy berth",
      "Large sleeve with high-contrast ends.",
      {
        length: 1.85,
        diameter: 1.02,
        projection: 0.16,
        bands: 3,
        bolts: 4,
        flange: 0.17,
        steel: 0x24545b,
        stripe: 0xf1ece4,
        bore: 0.3,
      },
    ],
  ],
});
