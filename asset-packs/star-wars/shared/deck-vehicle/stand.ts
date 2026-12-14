import type { Stock } from "./controls";
import type { Skin } from "./skin";

/** @param m - Current unscaled surface writer. @param id - Named support region.
 * @param x - Stance across the deck. @param z - Stance along the vehicle.
 * @param w - Reference foot width. @param d - Reference length.
 * @param toe - Nominal flush foot height, also the extension into the
 * adjacent hull. At zero added height the vehicle rests on plated pads.
 * They are static, load-unrated supports, not an animated mechanism. */
export function stand<P extends Stock>(
  m: Skin<P>,
  id: string,
  x: number,
  z: number,
  w: number,
  d: number,
  toe: number,
) {
  const { padWidth, padLength, standHeight: h } = m.p;
  const a = w * padWidth,
    b = d * padLength;
  m.partId(id, "landing");
  m.box([x, toe / 2, z], [a, toe, b], "joint", true);
  if (h > 0) {
    m.partId(id + ".post", "carrier");
    m.box([x, toe + h * 0.5, z], [a * 0.56, h, b * 0.57], "strut", true);
    if (h > 0.23) {
      m.partId(id + ".cap", "collar");
      m.box([x, toe + h * 0.95, z], [a * 0.78, 0.1 * h, b * 0.75], "trim");
      if (m.lod < 2) m.box([x, toe + h * 0.094, z], [a * 0.7, 0.15 * h, b * 0.77], "gloss");
    }
  }
}
