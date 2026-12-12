import {
  count,
  metres,
  scalar,
  stock,
  surface,
  timber,
  toggle,
  type Spec,
} from "../workshop/controls";
import type { Fixture } from "../workshop/fixture";
import { type V } from "../workshop/section";
import { register } from "../workshop/provider";
const controls = {
  span: metres("Transverse post spacing", 3.6, 1.8, 6),
  depth: metres("End frame spacing", 4.4, 1.6, 10),
  bays: count("Longitudinal bays", 2, 1, 4),
  height: metres("Beam underside", 2.42, 1.95, 4.6),
  post: metres("Post width", 0.155, 0.08, 0.25, 0.005),
  turned: toggle("Round posts", false),
  brace: scalar("Knee fraction of half span", 0.47, 0, 0.72),
  beam: metres("Beam depth", 0.22, 0.11, 0.34),
  eaves: metres("Roof overhang", 0.36, 0.08, 0.9),
  rafters: count("Transverse rafters", 11, 3, 24),
  arch: metres("Rafter crown rise", 0.25, 0, 1.15),
  laths: count("Shade laths", 15, 0, 32),
  shade: scalar("Lath fill fraction", 0.56, 0.12, 0.94),
  screen: count("Rear screen uprights", 0, 0, 19),
  lower: metres("Screen bottom clearance", 0.36, 0.15, 0.95),
  supports: stock("Post material", "timber", "metal"),
  roofing: stock("Roof material", "timber", "metal", "trim"),
  trimEnds: toggle("Decorative end shoes"),
  timber,
  ...surface,
};
/** Open trellis; no floor, bench, glazing, shelter walls or scene placement. */
class PergolaBuilder {
  readonly controls = controls;
  /** @param f - Independent structure. @param p - Intervals, offsets and stock. */
  compose(f: Fixture, p: Spec<typeof controls>) {
    const x = p.span / 2,
      z = p.depth / 2,
      h = p.height,
      t = p.post,
      y = h + p.beam,
      end = x + p.eaves,
      extent = z + p.eaves;
    for (const side of [-1, 1]) {
      const a = x * side;
      for (let j = 0; j <= p.bays; j++) {
        const b = -z + (p.depth * j) / p.bays,
          id = "pier" + String(side) + "." + String(j);
        f.foot(id, [a, 0, b]);
        f.bar(
          id + ".post",
          "post",
          p.supports,
          [a, 0, b],
          [a, h, b],
          p.turned ? t / 2 : [t / 2, t / 2],
        );
        f.box(id + ".socket", "footing", "metal", [a, t * 0.65, b], [t * 1.22, t * 1.3, t * 1.22]);
        f.box(id + ".collar", "collar", "trim", [a, t * 1.26, b], [1.29 * t, 0.16 * t, 1.29 * t], {
          last: 1,
        });
        f.box(
          id + ".capital",
          "cap",
          p.supports,
          [a, h - 0.45 * t, b],
          [1.38 * t, 0.9 * t, 1.38 * t],
        );
        if (p.brace > 0) {
          // A transverse tie exists at every post, not just at sampling
          // stations chosen for the decorative shade grid.
          const length = Math.min(0.37 * h, x * p.brace);
          f.bar(
            id + ".knee",
            "brace",
            p.supports,
            [a, h - length, b],
            [a - side * length, h, b],
            [0.28 * t, 0.27 * t],
          );
        }
        if (side === 1)
          f.box(
            id + ".tie",
            "beam",
            p.supports,
            [0, h - 0.27 * t, b],
            [p.span, 0.54 * t, 0.75 * t],
          );
      }
      f.box(
        "roof.beam." + String(side),
        "beam",
        p.supports,
        [a, h + 0.5 * p.beam, 0],
        [t * 1.11, p.beam, 2 * extent],
      );
    }
    // Two straight slopes form a ridge. Their elevation is also sampled by
    // every longitudinal lath: changing crown height cannot leave floating slats.
    const crown = (a: number) => y + p.arch * (1 - Math.abs(a) / end);
    const pitch = (2 * extent) / (p.rafters - 1),
      width = Math.min(0.64 * t, 0.6 * pitch),
      rise = p.beam * 0.35;
    const skinHeight = rise * Math.hypot(1, p.arch / end);
    // A sloped rafter rests at the *outboard eave*, not automatically at
    // the nearer post. Add a shoulder under each wing at the actual bearing;
    // a constant arch-independent pad would float or cut through the roof.
    const bearing = crown(x) - y;
    if (p.arch) {
      // Square-cut ends on two opposite slopes leave a V notch at the ridge.
      // The purlin bridges it and bears the central lath even on a steep pitch.
      f.box(
        "roof.ridge",
        "beam",
        p.roofing,
        [0, crown(0) + skinHeight, 0],
        [2 * rise, 2 * skinHeight, 2 * extent],
      );
    }
    for (let j = 0; j < p.rafters; j++) {
      const b = -extent + j * pitch,
        id = "rafter" + String(j);
      const at = (a: number): V => [a, crown(a) + skinHeight, b];
      for (const side of [-1, 1]) {
        if (bearing > 0) {
          f.box(
            id + ".bearing." + String(side),
            "support",
            p.supports,
            [x * side, y + bearing / 2, b],
            [0.72 * t, bearing, width],
          );
        }
        f.bar(id + ".wing." + String(side), "rafter", p.roofing, at(side * end), at(0), [
          rise,
          width / 2,
        ]);
        if (p.trimEnds)
          f.bar(
            id + ".shoe." + String(side),
            "cap",
            "trim",
            at(side * end),
            at(side * (end - 0.12)),
            [1.08 * rise, 0.54 * width],
            { last: 1 },
          );
      }
    }
    for (let j = 0; j < p.laths; j++) {
      const pitch = (2 * end) / p.laths,
        a = -end + (j + 0.5) * pitch;
      f.box(
        "shade.lath." + String(j),
        "lath",
        p.roofing,
        [a, crown(a) + 2 * skinHeight + 0.017, 0],
        [p.shade * pitch, 0.034, 2 * extent],
      );
    }
    if (p.screen) {
      const top = 0.74 * h;
      for (const [i, yy] of [p.lower, top].entries())
        f.box("rear.sill." + String(i), "sill", p.supports, [0, yy, -z], [p.span, 0.062, 0.066]);
      for (let j = 0; j < p.screen; j++) {
        const a = -x + (p.span * (j + 1)) / (p.screen + 1);
        f.box(
          "rear.lath." + String(j),
          "lath",
          p.roofing,
          [a, (top + p.lower) / 2, -z],
          [0.055, top - p.lower, 0.045],
        );
      }
    }
    f.datum("ridge", [0, crown(0) + 2 * skinHeight, 0]);
  }
}
export default register(new PergolaBuilder(), {
  id: "pergola",
  name: "Open pergola",
  category: "Civic landmarks",
  kg: 570,
  sheet: new URL("./examples.jpg", import.meta.url).href,
  description:
    "An open post-and-beam trellis with a variable ridge, two independent directional grids and optional rear lattice.",
  examples: [
    ["Garden oak", "Twin bays and open lathing.", {}],
    [
      "Portico",
      "Wide arches and a rear screen.",
      {
        bays: 1,
        depth: 2.6,
        span: 5.1,
        turned: true,
        screen: 15,
        arch: 0.89,
        post: 0.21,
        rafters: 7,
        laths: 20,
        shade: 0.84,
        timber: 0xd8bc93,
      },
    ],
    [
      "Sun blades",
      "Long steel colonnade with an open sky.",
      {
        supports: "metal",
        roofing: "trim",
        depth: 7.3,
        bays: 3,
        arch: 0,
        brace: 0,
        laths: 0,
        rafters: 22,
        trim: 0xe5e1ca,
        metal: 0x223e54,
      },
    ],
    [
      "Weathered arbor",
      "Shallow sparse trellis over a narrow span.",
      {
        span: 2,
        depth: 4.2,
        height: 2.1,
        bays: 3,
        rafters: 6,
        laths: 5,
        trimEnds: false,
        wear: 0.91,
        timber: 0x716554,
      },
    ],
  ],
});
