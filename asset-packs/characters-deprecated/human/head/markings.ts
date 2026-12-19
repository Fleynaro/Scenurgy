import type { Traits } from "../../species/traits";
import type { Draft, Level } from "../mesh";
import { type Face, type Side, mix } from "./frame";
import { project } from "./paint";
import { cheekFur, plates, whiskers } from "./coat";

/** Signed 70 mm half-face abscissa and height above the chin. */
type UV = readonly [u: number, y: number];
/** Directions from the fine tip of a band to its wider end, then half
 * width in chart millimetres and last visible LOD. Rows run from the
 * forehead to the cheek and jaw. Stay off the mobile polar patches
 * (mouth |u| < 32, y = 24..60 and eyes |u| = 12..52, y = 90..130). */
const bands = [
  [5, 133, 10, 193, 5.8, 2],
  [16, 141, 38, 181, 6.2, 2],
  [32, 139, 58, 163, 5.3, 1],
  [54, 95, 66, 118, 3.3, 1],
  [27, 78, 65, 86, 3.8, 2],
  [32, 64, 64, 74, 3.6, 2],
  [36, 51, 61, 62, 3.3, 1],
] as const;

/** Stagger the pale flecks against larger dark rosettes. The irregular
 * arc turns around the cheekbone, then reappears on the frontal dome.
 * Each row is |u|, y, nominal radius in mm and last visible LOD. */
const flecks = [
  [31, 86, 2.9, 1],
  [38, 75, 2.6, 1],
  [45, 84, 4, 2],
  [52, 77, 2.3, 0],
  [58, 89, 3.9, 2],
  [61, 70, 3.5, 1],
  [60, 104, 2.6, 1],
  [48, 61, 3, 0],
  [10, 149, 4, 2],
  [20, 158, 3.4, 1],
  [29, 154, 2.3, 0],
  [37, 164, 4.7, 2],
  [49, 149, 4, 1],
  [56, 136, 2.9, 0],
] as const;

/**
 * @param d - Common inventory.
 * @param f - Shared landmark and expression frame.
 * @param t - Admitted proportions. The half-tick cutoff excludes residual
 * arithmetic noise and subpixel dots that would collapse in Float32.
 * Pigmentation and growth are separate from the user's cosmetic stencil.
 */
export function markings(d: Draft, f: Face, t: Traits): void {
  /** @param name - Local name independent of draw order.
   * @param centre - Chart location of the semantic pose.
   * @param last - Coarsest representation still drawing this feature.
   * @param light - Use the paler natural pigment.
   * @param depth - Offset in mm above skin, below cosmetics.
   * Keep consecutive layers separated for the perspective depth buffer.
   * @param contour - Convex CCW contour before anatomical reflection.
   * @param side - Reflect the entire chart, reversing winding as well.
   * @param parent - Anatomical support of the pigment.
   */
  function mark(
    name: string,
    centre: UV,
    last: Level,
    light: boolean,
    depth: number,
    contour: UV[],
    side: Side,
    parent: "nose" | "head" = "head",
  ) {
    const path = side > 0 ? contour : contour.map(([u, y]): UV => [-u, y]).reverse();
    const at = f.pos(f.skin(side * centre[0], centre[1]));
    d.part(name, "marking", parent, at, light ? "secondary" : "marking", last, (m, lod) => {
      project(m, f, lod, path, depth / 1000);
    });
  }
  if (t.feline >= 0.005) {
    // Rounded triangular rhinarium just above the whisker pads. The
    // lower tip stays above y=60, even at the longest nose setting.
    const r = Math.sqrt(t.feline);
    const pad: UV[] = [
      [0, -9],
      [12, -2],
      [15, 4],
      [11, 6],
      [-11, 6],
      [-15, 4],
      [-12, -2],
    ];
    const mid = f.p.asymmetry;
    mark(
      "nose.pad",
      [mid, f.tip],
      2,
      false,
      0.4,
      pad.map(([u, y]) => [mid + u * r * f.nose, f.tip + y * r]),
      1,
      "nose",
    );
  }
  for (const side of [-1, 1] as const) {
    const id = side > 0 ? "left" : "right";
    if (t.stripes >= 0.005) {
      const amount = Math.sqrt(t.stripes);
      for (const [i, [a, b, x, y, w, last]] of bands.entries()) {
        // A convex leaf aligned with the band. The transverse normal
        // (-dy,dx) is perpendicular to the axis. Peak width falls near
        // the broad outer end. Scale both axes about their midpoint so
        // area grows in direct proportion to the stripe channel.
        const length = Math.hypot(x - a, y - b),
          centre: UV = [(x + a) / 2, (y + b) / 2];
        const leaf: UV[] = [
          [0, 0],
          [0.36, -0.59],
          [0.73, -1],
          [0.95, -0.66],
          [1, 0.08],
          [0.76, 0.87],
          [0.33, 0.6],
        ];
        const path = leaf.map(
          ([s, v]): UV => [
            mix(centre[0], mix(a, x, s) - ((y - b) * w * v) / length, amount),
            mix(centre[1], mix(b, y, s) + ((x - a) * w * v) / length, amount),
          ],
        );
        mark("stripe." + id + "." + String(i), centre, last, i === 1 || i === 5, 0.36, path, side);
      }
    }
    if (t.spots >= 0.005) {
      for (const [i, [u, y, r, last]] of flecks.entries()) {
        const radius = r * Math.sqrt(t.spots);
        // Eight sides resolve the largest 9.4 mm patch. Compress along
        // X near the temples to offset the wrapping of the skin chart.
        const path = Array.from({ length: 8 }, (_, j): UV => {
          const a = (j * Math.PI) / 4;
          return [u + radius * Math.cos(a) * (1 - u / 180), y + radius * Math.sin(a)];
        });
        mark("spot." + id + "." + String(i), [u, y], last, i % 3 === 1, 0.62, path, side);
      }
    }
    if (t.fur >= 0.005) cheekFur(d, f, side, t.fur);
    if (t.scales >= 0.005) plates(d, f, side, t.scales);
    if (t.feline >= 0.005) whiskers(d, f, side, t.feline);
  }
}
