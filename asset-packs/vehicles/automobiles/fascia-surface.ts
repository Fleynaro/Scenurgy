import type { Car, Paint, Pen, V } from "./mesh";

/** A chart maps a drawing to a curved end cap. X, Y are fractions. Relief is in
 * millimetres, always measured outward along Z. A single conversion at the shell
 * boundary lets a 4 mm bright edge remain the same thickness on a tall truck.
 * The positive viewing direction is carried through nested patches explicitly. */
export interface Panel {
  /** Unit reference direction for winding even on mirrored panels. */
  readonly normal: V;
  /** @param x - Across the drawing. @param y - Up the drawing.
   * @param mm - Outward relief. @returns A point in car space, in metres. */
  readonly at: (x: number, y: number, mm: number) => V;
}

/** @param car - Resolved body. @param end - Front +1, rear −1.
 * @param side - Mirror one drawing about the centreline.
 * @returns Full end chart, with X signed in half-widths and Y from sill to crown. */
export function endPanel(car: Car, end: number, side = 1): Panel {
  return { normal: [0, 0, end], at: (x, y, mm) => car.d.end(end, side * x, y, mm / 1000) };
}

/** @param base - Parent panel. @param l - Left edge. @param r - Right edge.
 * @param b - Lower edge. @param t - Upper edge.
 * @returns A patch with its own unit-square coordinates. The rectangular crop
 * happens in the drawing, before the end surface bends it around the corners. */
export function crop(base: Panel, l: number, r: number, b: number, t: number): Panel {
  return { normal: base.normal, at: (x, y, h) => base.at(l + x * (r - l), b + y * (t - b), h) };
}

/** @param base - Rectangular support. @param edges - Lower/upper limits as
 * fractions at each equally spaced X station, or left/right limits along Y
 * for a transverse drawing. @param transverse - Select the latter convention.
 * @returns Unit-square patch between two polylines. Positive distance between
 * each pair makes interpolation monotone across the section even on a steep
 * lamp wedge. Map engraving, bezels and emitters through this same function. */
export function contour(
  base: Panel,
  edges: readonly (readonly [number, number])[],
  transverse = false,
): Panel {
  return {
    normal: base.normal,
    at: (x, y, h) => {
      const f = (transverse ? y : x) * (edges.length - 1);
      const i = Math.min(edges.length - 2, Math.floor(f));
      const a = edges[i],
        b = edges[i + 1];
      if (!a || !b) throw new RangeError("Invalid fascia profile");
      const lo = a[0] + (b[0] - a[0]) * (f - i),
        hi = a[1] + (b[1] - a[1]) * (f - i);
      return transverse ? base.at(lo + x * (hi - lo), y, h) : base.at(x, lo + y * (hi - lo), h);
    },
  };
}

/** @param m - Selected part. @param p - Unit patch. @param paint - Surface finish.
 * @param mm - Relief above the shell. @param nx - Across subdivisions.
 * @param ny - Vertical subdivisions. Subdivide long spans to bound the chord
 * error (proportional to span squared) where the end cap rolls away. */
export function fill(m: Pen, p: Panel, paint: Paint, mm: number, nx = 1, ny = 1): void {
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < ny; j++) {
      const l = i / nx,
        r = (i + 1) / nx,
        b = j / ny,
        t = (j + 1) / ny;
      m.face(paint, p.normal, p.at(l, b, mm), p.at(r, b, mm), p.at(r, t, mm), p.at(l, t, mm));
    }
}

/** @param m - Selected part. @param p - Outer contour. @param paint - Rim finish.
 * @param z0 - Relief on the outer edge. @param z1 - Relief at the return.
 * @param x - Fraction inset at each side. @param y - Inset above and below.
 * @param nx - Samples along the width. @param ny - Samples along the height.
 * @returns The inner chart, suitable as the start of the next chamfer.
 * Equal perimeter parameters keep all four mitres closed when z1 recedes. */
export function bevel(
  m: Pen,
  p: Panel,
  paint: Paint,
  z0: number,
  z1: number,
  x: number,
  y: number,
  nx: number,
  ny: number,
): Panel {
  const inner = crop(p, x, 1 - x, y, 1 - y);
  for (const side of [0, 1]) {
    for (let i = 0; i < nx; i++) {
      const l = i / nx,
        r = (i + 1) / nx;
      m.face(
        paint,
        p.normal,
        p.at(l, side, z0),
        p.at(r, side, z0),
        inner.at(r, side, z1),
        inner.at(l, side, z1),
      );
    }
    for (let i = 0; i < ny; i++) {
      const b = i / ny,
        t = (i + 1) / ny;
      m.face(
        paint,
        p.normal,
        p.at(side, b, z0),
        p.at(side, t, z0),
        inner.at(side, t, z1),
        inner.at(side, b, z1),
      );
    }
  }
  return inner;
}

/** @param p - End drawing. @param x - Centre in half-widths. @param y - Height.
 * @param rx - Largest admissible horizontal radius. @param ry - Vertical limit.
 * @returns Local unit square containing a circular feature. Fit a physical
 * radius to the tighter span, using projected X and Y rather than arc length.
 * This avoids squash when switching from a low bonnet to a tall truck. */
export function socket(p: Panel, x: number, y: number, rx: number, ry: number): Panel {
  const width = Math.abs(p.at(x + rx, y, 0)[0] - p.at(x - rx, y, 0)[0]);
  const height = p.at(x, y + ry, 0)[1] - p.at(x, y - ry, 0)[1];
  const diameter = Math.min(width, height);
  const dx = (rx * diameter) / width,
    dy = (ry * diameter) / height;
  return crop(p, x - dx, x + dx, y - dy, y + dy);
}

/** Each radial station ends one material band at radius/outer radius and relief in mm. */
type Band = readonly [finish: Paint, radius: number, mm: number];

/** @param m - Selected part. @param p - Bounding square of the optic or pipe.
 * @param n - Number of angular sectors. @param start - Outer relief in mm.
 * @param bands - Ordered rim, barrel, reflector or lens stations. Radius zero
 * closes with a fan, avoiding zero-area quads at the shared centre. */
export function rings(m: Pen, p: Panel, n: number, start: number, bands: readonly Band[]): void {
  for (let i = 0; i < n; i++) {
    // Unit diameter is one. Wrap the sector count so the seam closes exactly.
    const angle = (2 * Math.PI * i) / n,
      next = (2 * Math.PI * ((i + 1) % n)) / n;
    const point = (a: number, r: number, z: number) =>
      p.at(0.5 + 0.5 * r * Math.cos(a), 0.5 + 0.5 * r * Math.sin(a), z);
    let r = 1,
      z = start;
    for (const [paint, q, h] of bands) {
      m.face(
        paint,
        p.normal,
        point(angle, r, z),
        point(next, r, z),
        point(next, q, h),
        q ? point(angle, q, h) : undefined,
      );
      r = q;
      z = h;
    }
  }
}
