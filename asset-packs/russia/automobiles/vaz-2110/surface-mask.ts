import type { V, Paint, Pen } from "@scenurgy/vehicles-pack/automobiles/coachbuilder";
import type { TenParameters } from "./parameters";

type Corner = { point: V; normal: V };
type Band = readonly [number, number, number, number];

/** @param poly - Convex panel patch. @param axis - Blade normal.
 * @param edge - Signed seam datum. @param sign - Inside half-space.
 * @returns The half to retain and the offcut. An identical interpolated
 * vertex on both halves keeps the colour seam closed even at low LOD. */
function bisect(poly: Corner[], axis: 0 | 2 | ((v: V) => number), edge: number, sign: number) {
  const kept: Corner[] = [],
    rest: Corner[] = [];
  const field = typeof axis === "number" ? (v: V) => v[axis] : axis;
  let a = poly.at(-1);
  if (a)
    for (const b of poly) {
      const f = (field(a.point) - edge) * sign,
        g = (field(b.point) - edge) * sign;
      if (f * g < 0) {
        const t = f / (f - g);
        const lerp = (v: V, w: V): V => [
          v[0] + (w[0] - v[0]) * t,
          v[1] + (w[1] - v[1]) * t,
          v[2] + (w[2] - v[2]) * t,
        ];
        const shared = { point: lerp(a.point, b.point), normal: lerp(a.normal, b.normal) };
        kept.push(shared);
        rest.push(shared);
      }
      if (g >= 0) kept.push(b);
      if (g <= 0) rest.push(b);
      a = b;
    }
  return { kept, rest };
}

/** @param poly - Convex workpiece. @param band - Horizontal bounds.
 * @param offcut - Receiver for the portion outside the aperture.
 * @returns The patch within the rectangle. */
function within(poly: Corner[], band: Band, offcut: (rest: Corner[]) => void) {
  for (const i of [0, 1, 2, 3] as const) {
    const { kept, rest } = bisect(poly, i < 2 ? 0 : 2, band[i], i % 2 ? -1 : 1);
    if (rest.length >= 3) offcut(rest);
    poly = kept;
    if (poly.length < 3) break;
  }
  return poly;
}

/** @param m - Native pen. @param coat - Base colour.
 * @param part - Individual body / window owner. @param p - User options.
 * @returns A paint-mask and aperture cutter, or no work for plain stock. */
export function mask(m: Pen, coat: Paint, part: string, p: TenParameters) {
  const onRoof = part === "cabin" || part.startsWith("cabin.sunroof");
  const side = part.endsWith("Door");
  const useGlass = onRoof && p.roof !== "solid";
  const start = p.livery === "track" ? 0.06 : p.livery === "stripes" ? 0.026 : 0;
  const width = 0.07 + 0.0023 * p.stripeWidth;
  const stripes = ["stripes", "track", "centre"].includes(p.livery);
  if (!useGlass && !stripes && !side) return;
  return (normal: V, tri: Corner[]) => {
    const draw = (paint: Paint, poly: Corner[]) => {
      const a = poly[0];
      if (!a) return;
      for (let j = 1; j + 1 < poly.length; j++) {
        const b = poly[j],
          c = poly[j + 1];
        if (!b || !c) continue;
        const p = a.point,
          q = b.point,
          r = c.point;
        const x = q[0] - p[0],
          y = q[1] - p[1],
          z = q[2] - p[2],
          u = r[0] - p[0],
          v = r[1] - p[1],
          w = r[2] - p[2];
        if ((y * w - z * v) ** 2 + (z * u - x * w) ** 2 + (x * v - y * u) ** 2 < 1e-15) continue;
        m.face(paint, normal, p, q, r, undefined, (point) =>
          point === p ? a.normal : point === q ? b.normal : c.normal,
        );
      }
    };
    if (side) {
      // Slice the actual folded metal. A painted sketch on the previous
      // loft either hovered over the door or disappeared inside its skin.
      const spear = p.livery === "spear";
      const t = (v: V) => (v[2] + 1.12) / 2.01;
      const low = (v: V) =>
        v[1] -
        p.ride / 1000 -
        (spear ? 0.715 - 0.284 * t(v) : p.livery === "rally" ? 0.562 - 0.203 * t(v) : 0.35);
      const high = (v: V) =>
        low(v) - (0.033 + 0.00098 * p.stripeWidth) * (spear ? 1 - 0.922 * t(v) : 1);
      const bottom = bisect(tri, low, 0, 1);
      const top = bisect(bottom.kept, high, 0, -1);
      draw(coat, bottom.rest);
      draw(coat, top.rest);
      draw("accent", top.kept);
      return;
    }
    const stripe = (poly: Corner[]) => {
      if (!stripes) {
        draw(coat, poly);
        return;
      }
      const a = start * 0.79,
        b = (width + start) * 0.79;
      const middle = within(poly, [-b, b, -3, 3], (x) => draw(coat, x));
      if (!a) draw("accent", middle);
      else
        draw(
          coat,
          within(middle, [-a, a, -3, 3], (x) => draw("accent", x)),
        );
    };
    if (!useGlass) {
      stripe(tri);
      return;
    }
    const rear = p.roof === "panorama" ? -0.782 : -0.393;
    const cut = within(tri, [-0.407, 0.407, rear, 0.094], (x) => {
      if (part === "cabin") stripe(x);
    });
    if (part === "cabin") return;
    const pane = within(cut, [-0.392, 0.392, rear + 0.015, 0.079], (x) => {
      if (part.endsWith(".seal")) draw("rubber", x);
    });
    if (part === "cabin.sunroof") draw("glass", pane);
  };
}
