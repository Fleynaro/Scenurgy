import type { Vec3 } from "@scenurgy/contracts";
import type { Paint, Skin } from "./skin";

/** Drawing coordinates in a plate plane. A positive lift always points outside,
 * including on the belly and on the walls facing into the gap. */
type Point = (across: number, station: number, lift?: number) => Vec3;

/** The same bevels and return faces fit a sloping deck, a splayed wall or a
 * recessed end plate. Each chart covers one affine run of the hull profile. */
export class Plate {
  /** @param m - Shared assembly writer. @param normal - Exterior hemisphere for faces.
   * @param point - From plate coordinates to the positive half drawing, in hull units. */
  constructor(
    readonly m: Skin,
    readonly normal: Vec3,
    readonly point: Point,
  ) {}

  /** @param paint - Surface finish. @param l - First transverse limit.
   * @param r - Last transverse limit. @param z - First station. @param f - Last station.
   * @param h - Height from the supporting plane. @param sweep - Lateral shift at the last station. */
  patch(paint: Paint, l: number, r: number, z: number, f: number, h = 0, sweep = 0): void {
    const p = this.point;
    this.m.face(paint, this.normal, p(l, z, h), p(r, z, h), p(r + sweep, f, h), p(l + sweep, f, h));
  }

  /** @param paint - Raised cap finish. @param l - First transverse limit.
   * @param r - Last transverse limit. @param z - First station. @param f - Last station.
   * @param rise - Extrusion above the seat. @param base - Seat height, negative for a recess.
   * @param edge - Return finish. Bevels reveal the stock even on an unshadowed model. */
  pad(
    paint: Paint,
    l: number,
    r: number,
    z: number,
    f: number,
    rise: number,
    base = 0,
    edge: Paint = "steel",
  ): void {
    const p = this.point,
      h = base + rise,
      d = Math.min((r - l) * 0.19, (f - z) * 0.19, rise * 0.4);
    const a = p(l, z, base),
      b = p(r, z, base),
      c = p(r, f, base),
      e = p(l, f, base);
    const i = p(l + d, z + d, h),
      j = p(r - d, z + d, h),
      k = p(r - d, f - d, h),
      n = p(l + d, f - d, h);
    const u: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
      v: Vec3 = [e[0] - a[0], e[1] - a[1], e[2] - a[2]];
    this.m.face(paint, this.normal, i, j, k, n);
    this.m.face(edge, [-v[0], -v[1], -v[2]], a, b, j, i);
    this.m.face(edge, u, b, c, k, j);
    this.m.face(edge, v, c, e, n, k);
    this.m.face(edge, [-u[0], -u[1], -u[2]], e, a, i, n);
  }
}

/** The well occupies a 58-unit square removed from the plate. Project each
 * radius to its bounding square. Multiples of eight sides hit all four
 * corners exactly, so reducing the ring never opens a crack to space.
 * @param s - Deck chart. @param x - Centre across the fork. @param z - Centre along it.
 * @param hood - Which inspection cover projects over part of the machinery. */
export function well(s: Plate, x: number, z: number, hood: "open" | "across" | "along"): void {
  const { m, point: p, normal } = s;
  const count = m.level === 0 ? 24 : m.level === 1 ? 16 : 8;
  const centre = p(x, z, -10);
  for (let i = 0; i < count; i++) {
    const ring = (j: number, r: number, h: number): Vec3 => {
      const angle = (2 * Math.PI * j) / count,
        u = Math.cos(angle),
        v = Math.sin(angle);
      const radius = r || 29 / Math.max(Math.abs(u), Math.abs(v));
      return p(x + radius * u, z + radius * v, h);
    };
    const a = ring(i, 24, 0),
      b = ring(i + 1, 24, 0),
      c = ring(i + 1, 23, -10),
      d = ring(i, 23, -10);
    const inner: Vec3 = [x - a[0], 0, z - a[2]];
    m.face("dusk", normal, ring(i, 0, 0), ring(i + 1, 0, 0), b, a);
    if (m.level === 0) {
      const e = ring(i, 23, -1.2),
        f = ring(i + 1, 23, -1.2);
      m.face("steel", normal, a, b, f, e);
      m.face(i % 5 === 1 ? "steel" : "carbon", inner, e, f, c, d);
    } else m.face("carbon", inner, a, b, c, d);
    m.face("carbon", normal, c, d, centre);
  }
  if (m.level === 2) return;
  // Independent lengths break up the grating. Allow a little overlap at junctions
  // while keeping every floor fitting inside the polygon at both resolutions.
  s.pad("steel", x - 12, x - 2, z - 15, z + 12, 4, -10, "trench");
  s.pad("slate", x + 2, x + 16, z - 10, z + 6, 3, -10, "trench");
  s.patch("ash", x - 17, x + 17, z + 10, z + 12, -4.8);
  if (m.level === 0) {
    s.pad("ash", x - 13, x - 10, z - 18, z + 14, 2, -6);
    s.pad("slate", x + 9, x + 12, z - 19, z + 11, 3, -7);
    s.pad("steel", x - 5, x + 15, z + 9, z + 12, 2, -6);
    s.pad("trench", x - 6, x + 4, z - 5, z + 9, 2, -6);
    s.pad("slate", x - 6, x + 13, z - 5, z - 2, 2, -4);
    for (let i = 0; i < 4; i++) {
      const u = x - 8 + i * 3;
      s.patch("steel", u, u + 1.5, z + 13, z + 20, -9);
      s.patch("trench", x + 4, x + 8, z - 9 + i * 3, z - 7.5 + i * 3, -6.5);
    }
    s.patch("carbon", x - 9, x - 5, z - 10, z - 3, -5.5);
  }
  if (hood === "across") s.pad("ash", x - 21, x + 21, z - 13, z + 3, 2, -3, "slate");
  if (hood === "along") s.pad("slate", x - 6, x + 5, z - 23, z + 23, 2, -3);
}
