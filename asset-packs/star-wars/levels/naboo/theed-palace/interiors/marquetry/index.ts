import type { Finish } from "../identity";
import { tau, type PalaceKit } from "../kit/stock";
import type { Vec3 } from "@scenurgy/contracts";

/** A directed ray through nested boundaries. Adjacent bands share their
 * exact coordinates. No transparent decalling or epsilon-height floors:
 * even a far camera sees exactly one marble face at the foot plane. */
type Ray = (a: number) => Vec3;
function band(
  k: PalaceKit,
  id: string,
  coat: Finish,
  a: number,
  b: number,
  inner: Ray | null,
  outer: Ray,
) {
  if (!inner) k.face(id, "medallion", coat, [0, 0, 0], outer(b), outer(a));
  else k.face(id, "inlay", coat, inner(a), inner(b), outer(b), outer(a));
}
/** A diamond is a unit L1 ball and a square a unit L-infinity ball.
 * Using the same normalised angular cells for both turns an arbitrary
 * rectangular floor tile into cut, non-overlapping strips. */
function tile(k: PalaceKit, id: string, x: number, z: number, w: number, h: number) {
  const c = k.c,
    n = c.diamonds ? (k.lod === 2 ? 8 : 16) : 8;
  const ray =
    (size: number, kind: "diamond" | "round" | "square"): Ray =>
    (a) => {
      const u = Math.cos(a),
        v = Math.sin(a);
      const radius =
        size /
        (kind === "round"
          ? 1
          : kind === "diamond"
            ? Math.abs(u) + Math.abs(v)
            : Math.max(Math.abs(u), Math.abs(v)));
      return [x + w * u * radius, 0, z + h * v * radius];
    };
  const inner = ray(0.966, "square"),
    outer = ray(1, "square"),
    panel = ray(0.88, "square"),
    centre = ray(0.114, "round");
  const diamonds = Array.from({ length: c.diamonds }, (_, i) =>
    ray(0.855 * (1 - (0.64 * i) / c.diamonds), "diamond"),
  );
  for (let i = 0; i < n; i++) {
    const a = (tau * i) / n,
      b = (tau * (i + 1)) / n;
    band(k, id + ".joint", c.diamonds ? "dark" : "tile", a, b, inner, outer);
    if (!diamonds.length) {
      k.face(id + ".slab", "tile", "base", [x, 0, z], inner(b), inner(a));
      continue;
    }
    band(k, id + ".border", "edge", a, b, panel, inner);
    let previous = panel;
    for (const [j, edge] of diamonds.entries()) {
      band(
        k,
        id + ".band." + String(j),
        j === 0 ? "tile" : j % 2 ? "edge" : "base",
        a,
        b,
        edge,
        previous,
      );
      previous = edge;
    }
    band(k, id + ".eye", "edge", a, b, centre, previous);
    k.face(id + ".coin", "medallion", "tile", [x, 0, z], centre(b), centre(a));
  }
}
/** The four corner bearings are inserted in the outer frame only. The
 * medallion retains an exact regular cadence regardless of room aspect. */
function rosette(k: PalaceKit, X: number, Z: number) {
  const c = k.c,
    n = c.sectors,
    r = Math.min(X, Z) * c.medallion;
  const circle =
    (radius: number): Ray =>
    (a) => [radius * Math.cos(a), 0, radius * Math.sin(a)];
  const box: Ray = (a) => {
    const u = Math.cos(a),
      v = Math.sin(a),
      m = 1 / Math.max(Math.abs(u) / X, Math.abs(v) / Z);
    return [u * m, 0, v * m];
  };
  const q = Math.atan2(Z, X),
    corners = [q, Math.PI - q, Math.PI + q, tau - q],
    partitions = [0, 0.045, 0.955, 1];
  const w = (0.8 * r) / c.rings;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < 3; j++) {
      const a = (tau * (i + (partitions[j] ?? 0))) / n,
        b = (tau * (i + (partitions[j + 1] ?? 1))) / n;
      const id = "rose." + String(i);
      band(k, "rose.coin", "gold", a, b, null, circle(0.08 * r));
      band(k, "rose.eye", "dark", a, b, circle(0.08 * r), circle(0.135 * r));
      band(k, "rose.beading", "edge", a, b, circle(0.135 * r), circle(0.17 * r));
      for (let m = 0; m < c.rings; m++) {
        const low = 0.17 * r + w * m;
        band(
          k,
          id + ".stone." + String(m),
          j === 1 ? (m % 2 ? "base" : "tile") : "edge",
          a,
          b,
          circle(low),
          circle(low + 0.875 * w),
        );
        band(k, "rose.grout." + String(m), "edge", a, b, circle(low + 0.875 * w), circle(low + w));
      }
      band(k, "rose.contour", "dark", a, b, circle(0.97 * r), circle(r));
      // Interpolate outer corners against this segment's chord, not back
      // onto a circular arc, to avoid a floating sliver at the seam.
      const A = circle(r)(a),
        B = circle(r)(b);
      const chord: Ray = (t) => [
        A[0] + ((B[0] - A[0]) * (t - a)) / (b - a),
        0,
        A[2] + ((B[2] - A[2]) * (t - a)) / (b - a),
      ];
      let from = a;
      for (const to of [...corners.filter((t) => t > a + 1e-5 && t < b - 1e-5), b]) {
        band(k, "rose.ground", "base", from, to, chord, box);
        from = to;
      }
    }
  }
}
/** Flat inlay and logical contacts refer to the same y=0 plane. No hidden
 * collider behind a glass wall or second floor inside the stairwell. */
export function appendPalacePavement(k: PalaceKit) {
  const c = k.c,
    X = c.width / 2,
    Z = c.depth / 2;
  k.part("floor", "floor", [0, 0, 0]);
  k.support("floor", [0, 0, -Z + 0.72], 6000);
  const corners: Vec3[] = [
    [-X, 0, -Z],
    [-X, 0, Z],
    [X, 0, Z],
    [X, 0, -Z],
  ];
  const [a, b, d, e] = corners as [Vec3, Vec3, Vec3, Vec3];
  k.contacts.push(...a, ...b, ...d, ...a, ...d, ...e);
  const down = (p: Vec3): Vec3 => [p[0], -0.32, p[2]];
  k.face("floor", "floor", "field", down(a), down(e), down(d), down(b), true);
  for (const [i, v] of corners.entries()) {
    const u = corners[(i + 1) % 4] ?? a;
    k.face("floor", "floor", "field", u, v, down(v), down(u), true);
  }
  if (c.rings) rosette(k, X, Z);
  else {
    const across = c.tileCount,
      count = Math.max(2, Math.round((c.depth * across) / c.width)),
      dx = c.width / across,
      dz = c.depth / count;
    for (let i = 0; i < across; i++)
      for (let j = 0; j < count; j++) {
        tile(
          k,
          "pavement." + String(i) + "." + String(j),
          -X + dx * (i + 0.5),
          -Z + dz * (j + 0.5),
          dx / 2,
          dz / 2,
        );
      }
  }
  // These datums are on the underside of the actual feet. The props builder
  // owns the visible objects, exact foot geometry and stock-specific weights.
  if (c.throne) {
    k.seat("throne", "seat.royal", "floor", [0, 0, Z - 2.15], Math.PI, true);
    k.seat("council-desk", "seat.table", "floor", [0, 0, Z - 4.15], Math.PI, true);
  }
  for (let i = 0; i < c.chairs; i++) {
    const a = (tau * (i + 1)) / (c.chairs + 1),
      r = Math.min(X, Z) * 0.435;
    k.seat(
      "high-back-chair",
      "seat.council." + String(i),
      "floor",
      [Math.sin(a) * r, 0, Math.cos(a) * r],
      a + Math.PI,
      true,
    );
  }
  for (let i = 0; i < c.statues; i++) {
    const s = i ? 1 : -1,
      x = s * (X - 1.87),
      z = Z - 1.92;
    k.seat("statue", "seat.effigy." + String(i), "floor", [x, 0, z], Math.PI + s * 0.32, true);
  }
}
