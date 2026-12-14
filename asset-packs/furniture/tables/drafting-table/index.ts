import { FurnitureBuilder, register } from "../../catalog/provider";
import { ash, ebony, walnut, type Inputs, type V } from "../../catalog/stock";
import { controls, stops } from "./controls";
import { type Workshop, row, side, sides } from "../../catalog/workshop";

/** A pair of triangular standards, central axle and stay bars carry an inclined drawing board with a tracing lip. */
export class DraftingTableBuilder extends FurnitureBuilder<typeof controls> {
  /** @param b - Material-blind workshop in right-handed metres. @param p - Checked physical controls. */
  override compose(b: Workshop, p: Inputs<typeof controls>) {
    const { width: w, height: h, depth: d } = p;
    const a = (p.tilt * Math.PI) / 180,
      t = h * p.thickness,
      x = w * (0.5 - p.setback),
      z = (d * p.spread) / 2,
      // In a movable board the pivot must be stationary. A fixed two-stock
      // offset leaves a real socket between the deck and both brace peaks.
      drop = b.interactive ? 2 * t : 0,
      pivot = h - drop;
    // A signed surface coordinate yields both a point on the tilted worktop
    // and the corresponding undersurface stay without separate angle constants.
    const Q = (X: number, Z: number, Y: number): V => [
      X,
      pivot + (Y + drop) * Math.cos(a) - Z * Math.sin(a),
      (Y + drop) * Math.sin(a) + Z * Math.cos(a),
    ];
    b.moving(
      {
        id: "tilt",
        path: ["board"],
        label: "Board inclination",
        initial: (p.tilt - stops.min) / (stops.max - stops.min),
        durationTicks: 44,
        motion: {
          kind: "hinge",
          pivot: [0, pivot, 0],
          axis: [1, 0, 0],
          radians: ((stops.max - stops.min) * Math.PI) / 180,
        },
      },
      () => {
        b.board("top.board", "inset", b.interactive ? Q(0, 0, 0) : [0, h, 0], [w, t, d], [a, 0, 0]);
        b.board(
          "lip.stop",
          "wood",
          Q(0, d * 0.46, (t + p.sill * h) / 2),
          [w * 0.98, p.sill * h, t],
          [a, 0, 0],
        );
        row(p.guides, w * 0.41, (X, i) => {
          b.rod(
            "guide." + String(i),
            "metal",
            Q(X, -d * 0.45, 0),
            Q(X, -d * 0.45, t * 0.96),
            t * 0.21,
            1,
            0,
            1,
          );
        });
        // Rotating shoes run from the inboard edge of the fixed axle to the
        // underside. A diagonal stay fixed to the floor could not move rigidly.
        if (b.interactive)
          for (const s of sides) {
            const at = s * (x - 1.8 * t);
            b.rail(
              "stay." + side(s),
              "metal",
              [at, pivot, 0],
              Q(at, -d * 0.34, -t * 0.62),
              t * 0.96,
              t * 0.69,
            );
          }
      },
    );
    for (const s of sides) {
      const id = side(s),
        peak: V = b.interactive ? [s * x, pivot, 0] : Q(s * x, 0, -t);
      b.board("foot." + id, "wood", [s * x, t, 0], [t * 2, 2 * t, 2 * z]);
      b.foot(id, [s * x, 0, 0]);
      for (const r of sides)
        b.rail(
          "brace." + id + "." + side(r),
          "wood",
          // Keep the front brace below the board even at its steepest angle.
          [
            s * x,
            t,
            b.interactive && r > 0 ? Math.min(z * 0.88, (pivot - t) * 0.48) : r * z * 0.88,
          ],
          peak,
          t * 1.46,
          t * 1.53,
        );
      if (!b.interactive)
        b.rod(
          "stay." + id,
          "metal",
          [s * x, t, -z * 0.87],
          Q(s * x, -d * 0.36, -t * 0.43),
          t * 0.48,
        );
    }
    if (b.interactive) b.rod("axle.bar", "metal", [-x - t, pivot, 0], [x + t, pivot, 0], t * 0.79);
    else b.rod("axle.bar", "metal", Q(-x - t, 0, -t), Q(x + t, 0, -t), t * 0.79);
    b.mount("paper", Q(0, 0, t / 2));
  }
}
/** Demonstrations are ordinary editable controls. No recipe reads a title. */
export default register(new DraftingTableBuilder(controls), {
  id: "drafting-table",
  name: "Drafting table",
  category: "Tables",
  description:
    "A pair of triangular standards, central axle and stay bars carry an inclined drawing board with a tracing lip.",
  galleryMotion: true,
  mass: 29,
  examples: [
    ["Architect", "Inclined ash board and dark pivot axle.", { ...ash, metal: 0x494951 }],
    [
      "Atelier",
      "Near-upright drafting board with brass stop pins.",
      { ...walnut, tilt: 48, guides: 7, sill: 0.063 },
    ],
    [
      "Plan table",
      "Broad shallow tilt and low stop.",
      { ...ebony, inset: 0xc4b193, tilt: 8, guides: 0, width: 1.61 },
    ],
  ],
});
