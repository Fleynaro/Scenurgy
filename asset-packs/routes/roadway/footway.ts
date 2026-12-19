import { shift, sub, type Point } from "../core/index";
import type { RouteSkin } from "../core/skin";

/** An optional pair of flush prefabricated stones. Widths are nominal
 * metres on a two-metre walk. The street solver is still the sole owner
 * of the total footway, lane width, shoulder, grade, rise and sockets. */
export interface Footway {
  /** Pavement-side stone, metres. */ readonly road: number;
  /** Narrow edging beside the planted bank, metres. */ readonly garden: number;
  /** Retain every survey station for a subsequent non-planar terrain fit. */
  readonly postfit?: true;
}

/** @param skin - Indexed projection receiving the three wearing courses.
 * @param name - Unchanged occurrence name for the asphalt.
 * @param stock - Physical sizes, never a regional switch.
 * @param a - First vertical road-face crest.
 * @param b - Same cross-section at the back of the walk.
 * @param c - Back of the next cross-section.
 * @param d - Corresponding road-face crest. A → B → C → D faces up.
 *
 * Replace the optical top rather than draw two floating stripes over it.
 * The owner separately submits its original full-width contact quad. A
 * narrow lane scales the stone by its actual width, so the two rims can
 * never consume the entire walk. Interpolate along the real cut, not a
 * radial or horizontal approximation; two different mouths share a seam
 * even on an oblique corner or at a rising bridge approach. */
export function pavedTop(
  skin: RouteSkin, name: string, stock: Footway, a: Point, b: Point, c: Point, d: Point,
) {
  /** @param edge - Roadward crest. @param back - Garden boundary.
   * @returns Ends of the clear asphalt run between two flush stones.
   * On a full section the kerb can take the wider heavy-road stone;
   * on a 0.8 m alley the same units scale down rather than overlap. */
  const cut = (edge: Point, back: Point) => {
    const v = sub(back, edge);
    const width = Math.hypot(...v);
    const scale = Math.min(1, 0.72 + width * 0.14, width / 0.92) / width;
    return [shift(edge, v, stock.road * scale), shift(back, v, -stock.garden * scale)] as const;
  };
  const [u, v] = cut(a, b), [s, t] = cut(d, c);
  skin.quad(name, "walk", u, v, t, s);
  skin.quad(name + ".street-lip", "kerb", a, u, s, d);
  skin.quad(name + ".garden-lip", "kerb", v, b, c, t);
}
