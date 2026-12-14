import type { Car, Paint, Pen, V } from "../mesh";
import { detail, mix } from "./layout";

/** Axis-aligned drawing coordinates. The first component traverses the
 * opening along the train or across the end, the second is world height.
 * Offset is always positive towards the outside of the car. */
export type Sheet = (u: number, y: number, offset?: number) => V;

/** @param m - Active writer. @param paint - PBR role. @param pt - Panel frame.
 * @param n - Outward direction. @param l - Left coordinate. @param r - Right.
 * @param b - Bottom height. @param h - Top height. @param offset - Outset.
 * A zero-width remainder at the end of a run has no visible surface. */
export function rect(
  m: Pen,
  paint: Paint,
  pt: Sheet,
  n: V,
  l: number,
  r: number,
  b: number,
  h: number,
  offset = 0,
) {
  if (r - l < 1e-5 || h - b < 1e-5) return;
  m.face(paint, n, pt(l, b, offset), pt(r, b, offset), pt(r, h, offset), pt(l, h, offset));
}

/** @param t - Vehicle inventory. @param id - Pane parented by wall or leaf.
 * @param type - Optical identity. @param pt - Wall coordinates in metres.
 * @param n - Outward normal. @param l - Left extent. @param r - Right extent.
 * @param b - Bottom height. @param h - Top height. @param trim - Gasket paint.
 * Clip a rounded rectangle out of a square-cornered frame. Each interval
 * joins the same two samples in the seal and pane, eliminating opaque
 * backing and avoiding hidden overlap even on the smallest door window. */
export function glass(
  t: Car,
  id: string,
  type: string,
  pt: Sheet,
  n: V,
  l: number,
  r: number,
  b: number,
  h: number,
  trim: Paint,
) {
  const x = (l + r) / 2,
    y = (b + h) / 2,
    w = (r - l) / 2,
    v = (h - b) / 2;
  const bead = Math.min(0.039, 0.18 * Math.min(w, v)),
    rx = w - bead,
    ry = v - bead;
  const radius = mix(0.055, 0.64, t.p.windowRound / 100) * Math.min(rx, ry);
  // One convex fan per pane. At the far level the four corner arcs
  // collapse to sharp corners. The aperture extent remains unchanged.
  function pane(m: Pen, insert: boolean) {
    const cuts = detail(m, 4, 1, 0);
    if (!cuts && insert) {
      rect(m, "glass", pt, n, x - rx, x + rx, y - ry, y + ry, -0.016);
      return;
    }
    const mid = pt(x, y, -0.016);
    for (let corner = 0; corner < 4; corner++) {
      // Counterclockwise from the rightmost point of the top-right corner.
      // Sharp outside corners are anchors of the fan-shaped metal patches.
      const sx = corner === 0 || corner === 3 ? 1 : -1,
        sy = corner < 2 ? 1 : -1;
      const outside = pt(x + sx * w, y + sy * v),
        next = corner % 2 === 0 ? pt(x - sx * w, y + sy * v) : pt(x + sx * w, y - sy * v);
      const start = (corner * Math.PI) / 2;
      const edge = (a: number) =>
        pt(
          x + sx * (rx - radius) + radius * Math.cos(a),
          y + sy * (ry - radius) + radius * Math.sin(a),
          -0.016,
        );
      let q = cuts ? edge(start) : pt(x + sx * rx, y + sy * ry, -0.016);
      const anchor = insert ? mid : outside;
      for (let j = 1; j <= cuts; j++) {
        const s = edge(start + (j * Math.PI) / (2 * cuts));
        m.face(insert ? "glass" : trim, n, anchor, q, s);
        q = s;
      }
      const other =
        corner % 2 === 0
          ? pt(x - sx * (rx - (cuts ? radius : 0)), y + sy * ry, -0.016)
          : pt(x + sx * rx, y - sy * (ry - (cuts ? radius : 0)), -0.016);
      if (insert) m.face("glass", n, mid, q, other);
      else m.face(trim, n, outside, q, other, next);
    }
  }
  t.add(id, type, pt(x, y, -0.016), ["glass"], (m) => {
    pane(m, true);
  });
  t.add(id + ".bead", "WindowBead", pt(x, b + bead / 2), [trim], (m) => {
    pane(m, false);
  });
}
