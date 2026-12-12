import type { Paint, Pen, V } from "../mesh";
import { detail, move } from "./profile";

/** @param m - Current draw. @param paint - Sheet or lens material.
 * @param at - Centre in asset coordinates. @param size - Full extents in metres.
 * @param axis - Extrusion direction, 0 for side, 1 for top and 2 for front.
 * @param round - Corner radius as a fraction of the smaller half-extent.
 * @returns Nothing. Stamp a rounded profile, with a second, smaller loop
 * at each end for a highlight bevel. The last level keeps an octagon.
 * Suitable for moulded pads, lenses and shields whose silhouettes read
 * poorly as boxes. Even at full rounding, a short flat remains between arcs
 * so adjacent sectors never share a zero-length edge. */
export function press(m: Pen, paint: Paint, at: V, size: V, axis: 0 | 1 | 2, round = 0.34): void {
  const u = axis === 0 ? 2 : 0,
    v = axis === 1 ? 2 : 1;
  const w = size[u] / 2,
    h = size[v] / 2,
    d = size[axis] / 2;
  const r = Math.min(w, h) * Math.min(0.97, round),
    edge = Math.min(d * 0.43, r * 0.55);
  const bevel = m.level === 0,
    n = detail(m, 4, 2, 1),
    count = (n + 1) * 4;
  /** @param i - Index on the rounded perimeter.
   * @param z - Extrusion coordinate. @param cut - Radial trim.
   * @returns Profile vertex plus side normal. The centre of each arc stays
   * fixed between stations, so straight portions keep their full width. */
  function sample(i: number, z: number, cut: number) {
    const quadrant = Math.floor(i / (n + 1)) % 4;
    const angle = ((quadrant + (i % (n + 1)) / n) * Math.PI) / 2;
    const a = Math.cos(angle),
      b = Math.sin(angle);
    const x = (quadrant === 0 || quadrant === 3 ? 1 : -1) * (w - r) + (r - cut) * a;
    const y = (quadrant < 2 ? 1 : -1) * (h - r) + (r - cut) * b;
    const p = axis === 0 ? move(at, z, y, x) : axis === 1 ? move(at, x, z, y) : move(at, x, y, z);
    const normal: V = axis === 0 ? [0, b, a] : axis === 1 ? [a, 0, b] : [a, b, 0];
    return { p, normal };
  }
  for (let i = 0; i < count; i++) {
    const extent = bevel ? d - edge : d;
    const a = sample(i, -extent, 0),
      b = sample(i + 1, -extent, 0),
      c = sample(i + 1, extent, 0),
      f = sample(i, extent, 0);
    m.face(paint, a.normal, a.p, b.p, c.p, f.p, (p) =>
      p === a.p || p === f.p ? a.normal : b.normal,
    );
    for (const sign of [-1, 1]) {
      const out: V = axis === 0 ? [sign, 0, 0] : axis === 1 ? [0, sign, 0] : [0, 0, sign];
      const centre = move(at, out[0] * d, out[1] * d, out[2] * d);
      const j = sample(i, d * sign, bevel ? edge : 0),
        k = sample(i + 1, d * sign, bevel ? edge : 0);
      if (bevel) m.face(paint, out, j.p, k.p, sign < 0 ? b.p : c.p, sign < 0 ? a.p : f.p);
      m.face(paint, out, centre, j.p, k.p);
    }
  }
}
