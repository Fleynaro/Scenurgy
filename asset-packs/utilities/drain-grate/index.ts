import type { AssetConstruction } from "@scenurgy/asset-sdk";
import { pivots, unseat } from "../construction/motion";
import { count, dial, finishes, metres, option, type Inputs } from "../construction/controls";
import { across, type Fixture, up } from "../construction/fixture";
import { register } from "../construction/provider";

const fields = {
  width: metres("Outside width", 0.88, 0.32, 2.8),
  depth: metres("Outside depth", 0.52, 0.28, 1.7),
  height: metres("Casting depth", 0.075, 0.035, 0.16, 0.005),
  opening: dial("Inner / outer span", 0.86, 0.68, 0.94),
  bars: count("Longitudinal bars", 10, 2, 26),
  cross: count("Underslung ties", 2, 0, 9),
  transverse: option("Swap slat direction", false),
  fill: dial("Bar / cell width", 0.47, 0.14, 0.84),
  tieFill: dial("Tie / cell width", 0.19, 0.08, 0.49),
  recess: dial("Bar drop / frame depth", 0.08, 0, 0.22),
  crown: dial("Top / base bar width", 0.82, 0.6, 1),
  missing: count("First broken slat (0 = intact)", 0, 0, 26),
  lugs: option("Edge hinge ears"),
  studs: count("Studs per long edge", 4, 0, 12),
  ...finishes(0x555f63, 0x967956),
};
/** Perforated casting with real negative space. Neither a road cut nor a drain network. */
class DrainGrateBuilder {
  readonly fields = fields;
  /** @param p - Admitted rack. @param stock - Measured lug positions.
   * With ears the outer casting, its bars and both stud banks turn on the
   * surveyed pin. Without ears only the rack lifts out of the fixed frame. */
  preview(p: Inputs<typeof fields>, stock: AssetConstruction) {
    const removable = ["group.rack", "group.ties"];
    if (!p.lugs) {
      // The contact switches from ties to slats if the user removes the ties.
      // Lower that exact underside to grade, not the old suspended centre.
      const bed = p.height * ((p.cross ? 0.26 : 0.5) - p.recess);
      return {
        joints: [unseat(removable, p.height * 1.2 + 0.012, p.width * 1.02, "Lift grate", bed)],
      };
    }
    const pivot = pivots(stock)("lugs.pin.1");
    return {
      joints: [
        {
          id: "access",
          label: "Grating",
          initial: 0,
          durationTicks: 87,
          motions: [...removable, "group.casting", "group.edge.-1", "group.edge.1"].map((root) => ({
            root,
            kind: "hinge" as const,
            axis: [1, 0, 0] as const,
            pivot,
            radians: -Math.PI * 0.47,
          })),
        },
      ],
    };
  }

  /** @param f - Analytic plan. @param p - Independent slat and casting controls. */
  compose(f: Fixture, p: Inputs<typeof fields>) {
    const { width: w, depth: d, height: h, opening: o } = p;
    if (p.missing > p.bars) throw RangeError("Broken slat is outside the selected bar count");
    const rim = (1 - o) / 2;
    // The open frame deliberately has a conservative contact proxy: shoes
    // should not fall between the slats. Optical tests still see through it.
    f.piece("casting", "frame", "outer", "body", up(h / 2), [w, h, d], { bore: o });
    f.datum("top", up(h));
    for (const sign of [-1, 1]) {
      const z = (sign * d * (1 - rim)) / 2;
      f.foot(sign < 0 ? "rear" : "front", [0, 0, z]);
      for (let i = 0; i < p.studs; i++) {
        const radius = Math.min(d * rim * 0.28, (w * 0.19) / p.studs, h * 0.23);
        f.turned(
          "edge." + String(sign),
          "bolt",
          i,
          "trim",
          [w * 0.83 * across(i, p.studs), h + 0.15 * radius, z],
          radius,
          0.3 * radius,
          { shape: "hex", through: 0 },
        );
      }
    }
    // Slats sit above the perpendicular ties. Placing the ends just inside
    // the casting removes bevel pinholes without touching the outer silhouette.
    const lateral = p.transverse ? d : w,
      longitudinal = p.transverse ? w : d;
    const pitch = (lateral * o) / p.bars;
    for (let i = 0; i < p.bars; i++) {
      if (p.missing === i + 1) continue;
      const x = across(i, p.bars) * lateral * o,
        y = h * (0.72 - p.recess);
      const width = pitch * p.fill,
        reach = longitudinal * (o + rim * 0.5);
      // Taper changes both dimensions of a sweep. To taper only the width
      // without disconnecting narrow slats, use a narrower unbroken
      // wearing strip seated on top of a full-span bearing bar.
      f.piece(
        "rack",
        "bar",
        i,
        "body",
        p.transverse ? [0, y, x] : [x, y, 0],
        p.transverse ? [reach, h * 0.44, width] : [width, h * 0.44, reach],
      );
      f.piece(
        "rack",
        "rib",
        i,
        "trim",
        p.transverse ? [0, y + 0.25 * h, x] : [x, y + 0.25 * h, 0],
        p.transverse ? [reach, h * 0.06, width * p.crown] : [width * p.crown, h * 0.06, reach],
        { through: 1 },
      );
    }
    for (let i = 0; i < p.cross; i++) {
      const z = across(i, p.cross) * longitudinal * o,
        y = h * (0.38 - p.recess);
      const width = (p.tieFill * longitudinal * o) / p.cross,
        span = lateral * (o + rim * 0.5);
      f.piece(
        "ties",
        "bar",
        i,
        "inset",
        p.transverse ? [z, y, 0] : [0, y, z],
        p.transverse ? [width, h * 0.24, span] : [span, h * 0.24, width],
        { solid: false },
      );
    }
    if (p.lugs)
      for (const sign of [-1, 1]) {
        const x = sign * w * 0.31,
          r = Math.min(h * 0.32, d * rim * 0.76);
        f.piece(
          "lugs",
          "lug",
          String(sign),
          "trim",
          [x, h * 0.56, -d * 0.5],
          [w * 0.12, h * 0.7, r * 1.8],
          { through: 1 },
        );
        f.turned(
          "lugs",
          "pin",
          String(sign),
          "inset",
          [x, h * 0.66, -d * 0.5 - 0.63 * r],
          r,
          w * 0.17,
          { turn: [0, 0, Math.SQRT1_2, Math.SQRT1_2], shape: "fine", through: 1 },
        );
      }
  }
}
export default register(new DrainGrateBuilder(), {
  id: "drain-grate",
  name: "Storm drain grate",
  category: "Street castings",
  kg: 34,
  description: "Open slats and cross-ties, recessed wear strips and hinge ears.",
  sheet: new URL("./examples.jpg", import.meta.url).href,
  examples: [
    ["Quayside", "Long slats with two transverse ties.", {}],
    [
      "Broken iron",
      "A single missing crossbar and heavy oxidation.",
      {
        width: 0.7,
        depth: 0.64,
        bars: 7,
        transverse: true,
        missing: 3,
        wear: 0.98,
        trim: 0x7a5843,
        body: 0x59463c,
      },
    ],
    [
      "Promenade",
      "Narrow stainless trench cover with warm brass edges.",
      {
        width: 1.65,
        depth: 0.36,
        bars: 24,
        cross: 1,
        studs: 9,
        lugs: false,
        trim: 0xe2c180,
        body: 0xb5bcc1,
        gloss: 0.83,
      },
    ],
    [
      "Intake grid",
      "Open lattice in a deep perimeter.",
      {
        width: 0.81,
        depth: 0.81,
        height: 0.11,
        bars: 8,
        cross: 8,
        fill: 0.25,
        tieFill: 0.25,
        opening: 0.76,
        crown: 0.76,
        inset: 0x73a5bc,
        body: 0x334358,
        trim: 0x9ec1d9,
        lugs: false,
      },
    ],
  ],
});
