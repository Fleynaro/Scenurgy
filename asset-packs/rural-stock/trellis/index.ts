import type { Yard } from "../workshop/assembly";
import { choice, count, dial, flag, joinery, m, type Settings } from "../workshop/settings";
import { sides, type V } from "../workshop/stock";
import { register } from "../workshop/provider";

const controls = {
  height: m("Centre height", 2.15, 0.85, 3.6),
  width: m("Crown span", 1.72, 0.6, 3.4),
  shoulder: dial("Shoulder / centre", 0.83, 0.53, 1),
  base: dial("Foot / crown span", 0.52, 0.28, 1),
  bars: count("Fan ribs", 9, 3, 15),
  rows: count("Climbing tiers", 6, 1, 11),
  crossed: flag("Diagonal lacing", true),
  foot: m("Bearing clearance", 0.15, 0.07, 0.25),
  gauge: m("Maximum rib gauge", 0.035, 0.02, 0.06, 0.005),
  round: flag("Round rods", false),
  depth: m("Ground spread", 0.56, 0.32, 1.18),
  twin: flag("Two sloping faces", false),
  finials: flag("End ornaments", true),
  frame: choice("Rib stock", "wood", "metal"),
  lattice: choice("Tier stock", "wood", "metal", "trim"),
  ...joinery,
};
type Params = Settings<typeof controls>;
/** A support for climbing plants, supplied empty. Each station belongs to
 * a ruled fan between a narrow foot and a parabolic crown. */
class TrellisBuilder {
  readonly controls = controls;
  /** @param w - One structure. @param p - Checked fan controls. */
  compose(w: Yard, p: Params) {
    const n = p.bars - 1,
      a = p.width / 2,
      t = Math.min(p.gauge, ((p.width * p.base) / n) * 0.7),
      h = p.height;
    // Reserve room for the bearing rail and the rib tips even at a short,
    // steeply arched extreme. Express bar roots in the same normalized span.
    const z = p.twin ? p.depth / 2 : 0;
    const faces = p.twin ? sides : [1];
    for (const s of faces) {
      const group = s > 0 ? "front" : "back";
      const point = (i: number, k: number): V => {
        const u = (2 * i) / n - 1;
        return [
          a * u * (p.base + k * (1 - p.base)),
          p.foot + (h * (1 - (1 - p.shoulder) * u * u) - p.foot) * k,
          s * (z * (1 - k) + (p.twin ? t / 2 : 0)),
        ];
      };
      w.box(
        [group, "base", 0],
        p.frame,
        [0, p.foot, s * (z + (p.twin ? t / 2 : 0))],
        [2 * a * p.base + 2 * t, t * 1.35, t * 1.3],
      );
      for (let i = 0; i <= n; i++) {
        const end = point(i, 1);
        w.beam([group, "slat", i], p.frame, point(i, 0), end, t, t, { round: p.round });
        if (p.finials && (i === 0 || i === n || 2 * i === n)) {
          w.rod([group, "finial", i], "trim", end, [end[0], end[1] + 2.9 * t, end[2]], t * 1.8, {
            end: [0.33 * t, 0.33 * t],
            last: 1,
          });
        }
        if (s === 1) w.datum("tip." + String(i), end);
      }
      for (let j = 1; j <= p.rows; j++) {
        const k = j / p.rows;
        for (let i = 0; i < n; i++) {
          // Individual chords follow a non-flat crown. The end of each bar is
          // also the start of its neighbour; there is no scene-wide grid.
          w.beam(
            [group, "batten", String(j) + "." + String(i)],
            p.lattice,
            point(i, k),
            point(i + 1, k),
            t * 0.74,
            t * 0.84,
            { across: [0, 0, 1], round: p.round },
          );
          if (p.crossed) {
            const i0 = i + ((i + j) % 2),
              i1 = i + 1 - ((i + j) % 2);
            w.rod(
              [group, "wire", String(j) + "." + String(i)],
              "trim",
              point(i0, (j - 1) / p.rows),
              point(i1, k),
              t * 0.27,
              { last: 1 },
            );
          }
        }
      }
    }
    for (const s of sides) {
      const x = a * p.base * s,
        group = s < 0 ? "west" : "east",
        r = t * 2;
      w.box([group, "skid", 0], p.frame, [x, r / 2, 0], [1.4 * r, r, p.depth + 2 * r]);
      for (const j of faces)
        w.box(
          [group, "post", j],
          p.frame,
          [x, p.foot / 2, j * (z + (p.twin ? t / 2 : 0))],
          [r, p.foot, r],
        );
      for (const j of sides) w.foot(group + "." + String(j), [x, 0, (j * p.depth) / 2]);
    }
  }
}
export default register(new TrellisBuilder(), {
  id: "trellis",
  name: "Fan trellis",
  category: "Horticulture",
  kg: 25,
  description: "Plant support with flaring ribs, bowed rails and optional paired climbing faces.",
  sheet: new URL("./examples.jpg", import.meta.url).href,
  examples: [
    ["Cottage fan", "Timber with diagonal lacing.", {}],
    [
      "Bean frame",
      "Two sloping faces on a broad foot.",
      {
        twin: true,
        depth: 1.04,
        base: 1,
        shoulder: 1,
        width: 2.4,
        height: 1.6,
        crossed: false,
        bars: 6,
        rows: 4,
        lattice: "trim",
        finials: false,
      },
    ],
    [
      "Copper espalier",
      "Slim metal rods and flared shoulders.",
      {
        frame: "metal",
        lattice: "trim",
        metal: 0x314c49,
        trim: 0xbb7f4c,
        base: 0.41,
        round: true,
        bars: 11,
        rows: 8,
        shoulder: 0.66,
        height: 2.65,
      },
    ],
    [
      "Vine ladder",
      "A weathered narrow rack for a single vine.",
      {
        width: 0.73,
        bars: 3,
        rows: 10,
        base: 0.91,
        shoulder: 0.95,
        crossed: false,
        finials: false,
        wear: 0.86,
        wood: 0x856349,
      },
    ],
  ],
});
