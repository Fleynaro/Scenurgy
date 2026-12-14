import { ferrule } from "../construction/fastener";
import { count, dial, finish, flag, m, markings, type Assignment } from "../construction/controls";
import { across, up, type Survey } from "../construction/survey";
import { fixture } from "../construction/provider";
const schema = {
  length: m("Nominal crossbar length", 0.68, 0.24, 1.7),
  beam: dial("Base width / length", 0.33, 0.24, 0.55),
  depth: dial("Foot thickness / length", 0.051, 0.034, 0.083, 0.001),
  rise: dial("Crossbar level / length", 0.28, 0.21, 0.46),
  gauge: dial("Bar diameter / length", 0.12, 0.08, 0.18),
  spacing: dial("Neck offset / length", 0.164, 0.13, 0.25, 0.001),
  rim: dial("Neck collar / neck diameter", 1.21, 1.05, 1.4),
  angle: dial("Horn lift", 9, 0, 32, 1, "°"),
  caps: flag("Tip caps"),
  warning: flag("Tip markings"),
  bolts: count("Bolt pairs", 3, 2, 5),
  ...finish,
  ...markings,
};
/** Twin-pillar cleat with an actual rope passage between the supports.
 * A datum identifies the opening but does not compute rope forces. */
class MooringCleat {
  /** @param w - One cleat. @param p - Scale and independent proportions. */
  readonly draw = (w: Survey, p: Assignment<typeof schema>) => {
    const L = p.length,
      d = L * p.gauge,
      t = L * p.depth,
      h = p.rise * L,
      x = L * p.spacing,
      b = p.beam * L,
      angle = (p.angle * Math.PI) / 180,
      span = L / 2 - x,
      neck = d * 0.78;
    // The base spans both legs plus a bolt land. Keep all hardware inside
    // the footprint even when a wide-neck, narrow-base overlay is chosen.
    const base = Math.max(0.79 * L, 2 * x + neck * p.rim + 0.11 * L);
    w.piece("base.plate.sole", "steel", [0, t / 2, 0], [base, t, b], { bevel: 0.22 * t });
    w.piece("rail.bar.centre", "alloy", [0, h, 0], [d, d, 2 * x], { rotation: across }, "pin");
    for (const side of [-1, 1]) {
      const group = side === 1 ? "east" : "west";
      w.piece(
        `${group}.neck.pier`,
        "alloy",
        [side * x, (h + t) / 2, 0],
        [neck, neck, h - t],
        { rotation: up },
        "pin",
      );
      w.piece(
        `${group}.collar.base`,
        "alloy",
        [side * x, t + d * 0.083, 0],
        [neck * p.rim, neck * p.rim, d * 0.17],
        { rotation: up },
        "pin",
      );
      if (w.close) {
        // Stepped turned necks stop at the bar; no decorative bridge
        // across the central fairlead or the floor mounting plane.
        w.piece(
          `${group}.collar.neck`,
          "steel",
          [side * x, t + d * 0.204, 0],
          [neck * 1.08, neck * 1.08, d * 0.083],
          { last: 0, rotation: up, bore: 0.915 },
          "sleeve",
        );
      }
      // A 90-degree rotation about Z cross the desired axis sends +Z along
      // (side*cos(a),sin(a),0). Parameterise on length, not projected X,
      // so increasing horn lift shortens the horizontal footprint naturally.
      const dx = side * Math.cos(angle),
        dy = Math.sin(angle),
        rotation = [-dy * Math.SQRT1_2, dx * Math.SQRT1_2, 0, Math.SQRT1_2] as const;
      const at = (distance: number): [number, number, number] => [
        side * x + distance * dx,
        h + distance * dy,
        0,
      ];
      // Seat a short overlapping root to avoid a daylight wedge below
      // the rising bar. The annular paint is outside the same base radius.
      w.piece(
        `${group}.horn.stock`,
        "alloy",
        at((span - d * 0.23) / 2),
        [d, d, span + d * 0.23],
        { rotation },
        "pin",
      );
      if (p.caps)
        w.piece(
          `${group}.cap.end`,
          "steel",
          at(span),
          [1.16 * d, 1.16 * d, d * 0.2],
          { rotation },
          "pin",
        );
      if (w.ultra && p.caps)
        w.piece(
          `${group}.plate.spigot`,
          "alloy",
          at(span + d * 0.099),
          [d * 0.76, d * 0.76, d * 0.045],
          { rotation, last: 0 },
          "pin",
        );
      if (p.warning)
        w.piece(
          `${group}.band.tip`,
          "stripe",
          at(span - d * 0.26),
          [d * 1.045, d * 1.045, 0.21 * d],
          { bore: 1 / 1.045, rotation, last: 1 },
          "sleeve",
        );
      for (let i = 0; i < p.bolts; i++) {
        const bx = base * 0.83 * (i / (p.bolts - 1) - 0.5),
          bz = side * b * 0.392,
          diam = 0.047 * L;
        if (w.close) ferrule(w, group, i, [bx, t + diam * 0.085, bz], diam, diam * 0.315, true);
        w.port(group + "." + String(i), [bx, 0, bz], "bearing");
        w.piece(
          `${group}.washer.${String(i)}`,
          "alloy",
          [bx, t + 0.04 * diam, bz],
          [diam, diam, diam * 0.09],
          { rotation: up, last: 1 },
          "pin",
        );
        w.piece(
          `${group}.bolt.${String(i)}`,
          "steel",
          [bx, t + 0.24 * diam, bz],
          [diam * 0.67, diam * 0.67, diam * 0.32],
          { rotation: up, last: 0 },
          "pin",
        );
      }
    }
    w.port("passage", [0, (t + h - d / 2) / 2, 0], "fairlead");
  };
}
export default fixture({
  id: "mooring-cleat",
  name: "Mooring cleat",
  category: "Harbour",
  description: "Twin necks, lifted horns and separate bolt groups with a real central opening.",
  kg: 18,
  sheet: new URL("./presets.jpg", import.meta.url).href,
  schema,
  draw: new MooringCleat().draw,
  presets: [
    ["Harbour cleat", "Raised horns and wide bolt pattern.", {}],
    [
      "Brass fitting",
      "Slim polished fitting with straight uncapped tips.",
      {
        length: 0.31,
        beam: 0.29,
        gauge: 0.09,
        angle: 0,
        caps: false,
        warning: false,
        bolts: 2,
        steel: 0x835a35,
        alloy: 0xd19b4e,
        polish: 0.89,
      },
    ],
    [
      "Heavy mooring",
      "Broad high-contrast tips and long stud base.",
      {
        length: 1.29,
        gauge: 0.17,
        rise: 0.39,
        angle: 18,
        beam: 0.43,
        spacing: 0.2,
        bolts: 5,
        steel: 0x25353a,
        alloy: 0x687278,
      },
    ],
    [
      "Painted horn",
      "Weathered short cleat with steep upward ends.",
      {
        length: 0.55,
        angle: 27,
        rise: 0.25,
        warning: false,
        steel: 0x594131,
        alloy: 0x986a48,
        wear: 0.68,
        polish: 0.12,
      },
    ],
  ],
});
