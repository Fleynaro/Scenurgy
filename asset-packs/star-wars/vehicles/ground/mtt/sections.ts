import type { Vec3 } from "@scenurgy/contracts";
import type { Paint } from "../../../shared/deck-vehicle/identity";
import { curve, tau, type Skin, type Frame, shift } from "../../../shared/deck-vehicle/skin";
import type { MttControls } from "./parameters";
export type Kit = Skin<MttControls>;
/** Longitudinal station: Z, half width, bottom Y, top Y and optional
 * centre X in the model's metre drawing. The nominal outline is stretched
 * about the axis only when the finished occurrence is packed. */
export type Rib = readonly [z: number, w: number, base: number, top: number, x?: number];
/** @param m - Current writer. @param ribs - Ordered, nonempty sections.
 * @param coat - Colour for each interval (all cover IDs are set by caller).
 * @param e - Superellipse exponent; low values produce folded sheet edges.
 * @param n - Angular resolution divisible by four for stable contact extrema. */
export function casing(
  m: Kit,
  ribs: readonly Rib[],
  coat: Paint | ((j: number) => Paint),
  e = 0.35,
  n = m.sides,
) {
  const h = m.p.standHeight;
  const at = ([z, w, a, b, x = 0]: Rib, t: number): Vec3 => [
    x + w * curve(Math.cos(t), e),
    h + (a + b) / 2 + (b - a) * 0.5 * curve(Math.sin(t), e),
    z,
  ];
  for (let i = 0; i < ribs.length; i++) {
    const q = ribs[i],
      p = ribs[i - 1];
    if (!q) throw Error("Missing transport section");
    const paint = typeof coat === "function" ? coat(i) : coat;
    if (i === 0 || i === ribs.length - 1) {
      const c: Vec3 = [q[4] ?? 0, h + (q[2] + q[3]) / 2, q[0]];
      for (let k = 0; k < n; k++)
        m.face(
          paint,
          [0, 0, i === 0 ? -1 : 1],
          c,
          at(q, (tau * k) / n),
          at(q, (tau * (k + 1)) / n),
        );
    }
    if (!p) continue;
    for (let j = 0; j < n; j++) {
      const a = (tau * j) / n,
        b = (tau * (j + 1)) / n,
        t = (a + b) / 2;
      m.face(paint, [Math.cos(t), Math.sin(t), 0], at(p, a), at(p, b), at(q, b), at(q, a));
    }
  }
}
/** @param frame - Surface footing. @param w - Visible width.
 * @param h - Visible height. @param d - Outermost depth.
 * Inset panels reuse their paint roles across repeated occurrences. */
export function panel(m: Kit, frame: Frame, w: number, h: number, d: number, tone: Paint) {
  m.patch("inset", frame, w, h, d - 0.016);
  m.patch(tone, frame, w * 0.943, h * 0.941, d);
  if (m.lod === 0) m.patch("strut", shift(frame, 0, -h * 0.429), w * 0.819, h * 0.027, d + 0.007);
}
