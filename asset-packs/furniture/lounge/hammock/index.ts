import { FurnitureBuilder, register } from "../../catalog/provider";
import {
  studio,
  dial,
  count,
  textile,
  hardware,
  ash,
  oak,
  walnut,
  type Inputs,
  type V,
} from "../../catalog/stock";
import { type Workshop, row, side, sides } from "../../catalog/workshop";

/** Centimetre-stepped body envelope, independent finish channels and joinery ratios. */
const controls = {
  ...studio([2.84, 1.19, 0.93]),
  ...textile,
  ...hardware,
  sag: dial("Sling sag / height", 0.34, 0.15, 0.51),
  reach: dial("Sling fraction of span", 0.68, 0.48, 0.81),
  stripes: count("Woven stripes", 7, 3, 10),
  stations: count("Longitudinal divisions", 11, 6, 14),
  cords: count("Fan cords per end", 6, 3, 10),
  lift: dial("Suspension / height", 0.86, 0.8, 0.95),
  gauge: dial("Stand width / height", 0.062, 0.04, 0.085, 0.001),
};
/** An arched textile sling hangs between spreading bars and braided fan lines on a low timber stand. */
export class HammockBuilder extends FurnitureBuilder<typeof controls> {
  /** @param b - Material-blind workshop in right-handed metres. @param p - Checked physical controls. */
  override compose(b: Workshop, p: Inputs<typeof controls>) {
    const { width: w, height: h, depth: d } = p;
    const t = h * p.gauge,
      x = (w * p.reach) / 2,
      y = h * p.lift,
      span = d * 0.83,
      thread = span / p.stripes;
    b.board("keel.main", "wood", [0, t * 1.5, 0], [w * 0.68, t * 1.14, t * 1.22]);
    // Spin the entire suspended cradle around the true line through its
    // two hooks. Preserving cord endpoints matters more than rotating
    // independent strips about their centroids. Limit the lowest edge's
    // drop to the clearance over the stand even on a wide, sagging sling.
    const clearance = y - h * p.sag - 2.28 * t;
    const half = Math.min(0.37, Math.asin(Math.max(0, Math.min(1, clearance / (span * 0.58)))));
    b.moving(
      {
        id: "sway",
        path: ["sling"],
        label: "Sling sway",
        initial: 0.5,
        durationTicks: 74,
        endpointLabels: ["Left", "Right"],
        motion: { kind: "hinge", pivot: [0, h, 0], axis: [1, 0, 0], radians: 2 * half },
        fixed: sides.flatMap((s) => ["foot.", "strut.", "hook."].map((prefix) => prefix + side(s))),
      },
      () => {
        for (const s of sides) {
          const id = side(s),
            end: V = [s * w * 0.49, h, 0];
          b.board("foot." + id, "inset", [s * w * 0.31, t / 2, 0], [t * 1.33, t, d]);
          b.foot(id, [s * w * 0.31, 0, 0]);
          b.rail("strut." + id, "wood", [s * w * 0.31, t * 1.5, 0], end, t * 1.19, t);
          b.rod(
            "spreader." + id,
            "inset",
            [s * x, y, -span * 0.56],
            [s * x, y, span * 0.56],
            t * 0.28,
          );
          row(p.cords, span / 2, (z, i) => {
            b.rod("cord." + id + "." + String(i), "trim", [s * x, y, z], end, t * 0.08);
          });
          b.rod(
            "hook." + id,
            "metal",
            [s * w * 0.49, h, -t * 0.73],
            [s * w * 0.49, h, t * 0.73],
            t * 0.29,
          );
        }
        // Piecewise parabolic warp: all strips share the same knot sequence so
        // changing sag does not open a longitudinal seam between neighbouring colours.
        const warp = (k: number, z: number): V => {
          const u = (2 * k) / p.stations - 1;
          return [x * u, y - h * p.sag * (1 - u * u), z];
        };
        row(p.stripes, (span - thread) / 2, (z, i) => {
          for (let j = 0; j < p.stations; j++)
            b.rail(
              "weave." + String(i) + "." + String(j),
              i % 2 ? "fabric" : "trim",
              warp(j, z),
              warp(j + 1, z),
              t * 0.15,
              thread * 1.004,
              2,
              true,
            );
        });
      },
    );
    b.mount("sling", [0, y - h * p.sag, 0]);
  }
}
/** Demonstrations are ordinary editable controls. No recipe reads a title. */
export default register(new HammockBuilder(controls), {
  id: "hammock",
  name: "Indoor hammock stand",
  category: "Lounge",
  description:
    "An arched textile sling hangs between spreading bars and braided fan lines on a low timber stand.",
  galleryMotion: true,
  mass: 24,
  examples: [
    [
      "Sunroom",
      "Seven textile strips over a low oak stand.",
      { ...oak, fabric: 0x446b73, trim: 0xd3b77a },
    ],
    [
      "Canvas",
      "Short high-tension sling on a pale frame.",
      { ...ash, fabric: 0xe7d8bc, trim: 0x8a725f, sag: 0.19, stripes: 4, cords: 8, reach: 0.61 },
    ],
    [
      "Bohemian",
      "Deep suspended bed, high-contrast weave.",
      {
        ...walnut,
        fabric: 0xa84434,
        trim: 0xe2ba75,
        sag: 0.46,
        lift: 0.92,
        stripes: 9,
        stations: 14,
      },
    ],
  ],
});
