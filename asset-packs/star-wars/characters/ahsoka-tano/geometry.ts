import type { GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import type { Draft, Mesh, Level, Skin, V } from "@scenurgy/asset-sdk/skinned-mesh";
import type { Settings } from "./gallery";
import type { Finish } from "./materials";

/** All local charts use nominal millimetres. Convert positions once when
 * transferring the draft. Width and depth are radii, never diameters. */
export type Ring = readonly [height: number, x: number, z: number, width: number, depth: number];
export type Chart = {
  readonly d: Draft;
  readonly p: Settings;
  readonly level: Level;
  readonly quality: GalleryGeometryQuality;
};
export const tau = 2 * Math.PI;
/** @param a - Lower endpoint. @param b - Upper endpoint. @param t - Fraction.
 * @returns Scalar on the connecting segment, allowing short extrapolations. */
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** @param c - Selected representation. @param n - Standard near divisions.
 * @param floor - Minimum needed for a closed profile or marking.
 * @returns Even, symmetric sample count. Far remains capped at every tier. */
export function count(c: Chart, n: number, floor = 6) {
  const factor =
    c.level === 2
      ? 0.32
      : c.level === 1
        ? 0.59
        : { eco: 0.72, standard: 1, high: 1.25, ultra: 1.55 }[c.quality];
  return Math.max(floor, 2 * Math.round((n * factor) / 2));
}

/** @param list - Nonempty table. @param i - Possibly out-of-bounds station.
 * @returns Clamped endpoint for a one-sided tangent. */
export function row<T>(list: readonly T[], i: number): T {
  const item = list[Math.min(list.length - 1, Math.max(0, i))];
  if (item === undefined) throw Error("Empty section profile");
  return item;
}

/** @param rings - Cross-sections in bottom-to-top order. @param t - Fraction
 * of the station sequence. @returns Smooth profile, with shape-preserving
 * Hermite interpolation to avoid overshooting narrow creases or pointed tips. */
export function section(rings: readonly Ring[], t: number): Ring {
  const h = t * (rings.length - 1),
    i = Math.floor(h),
    v = h - i;
  const a = row(rings, i - 1),
    b = row(rings, i),
    c = row(rings, i + 1),
    d = row(rings, i + 2);
  const slope = (l: number, r: number) => (l * r > 0 ? (2 * l * r) / (l + r) : 0);
  const at = (k: 0 | 1 | 2 | 3 | 4) => {
    const delta = c[k] - b[k];
    return (
      mix(b[k], c[k], v * v * (3 - 2 * v)) +
      v * (1 - v) * ((1 - v) * slope(b[k] - a[k], delta) - v * slope(delta, d[k] - c[k]))
    );
  };
  return [at(0), at(1), at(2), at(3), at(4)];
}

/** @param ring - Body cross-section. @param a - Radians from +Z towards +X.
 * @returns Position on a horizontal ellipse, increasing angle crossed
 * with increasing elevation gives the exterior normal. */
export const point = ([y, x, z, w, d]: Ring, a: number): V => [
  x + w * Math.sin(a),
  y,
  z + d * Math.cos(a),
];

type Weight = Skin | ((v: V) => Skin);
type Shape = (v: V, a: number, t: number) => V;
/** @param m - Shared appearance writer. @param c - LOD context.
 * @param rings - Bottom-to-top elliptical sections. Zero-radius ends are
 * single poles to keep normals continuous. @param weight - Skin field.
 * @param n - Standard azimuth sample count. @param shape - Optional local
 * deformation. @param steps - Subdivisions per station interval. */
export function loft(
  m: Mesh,
  c: Chart,
  rings: readonly Ring[],
  weight: Weight,
  n = 22,
  shape?: Shape,
  steps = 2,
) {
  const rows = (rings.length - 1) * (c.level === 0 && c.quality !== "eco" ? steps : 1);
  let prev = -1,
    r: Ring = row(rings, 0),
    pole: number | undefined;
  m.grid(
    count(c, n),
    rows,
    (u, t) => {
      if (t !== prev) {
        r = section(rings, t);
        prev = t;
        pole = undefined;
      }
      if (pole !== undefined) return pole;
      const a = u * tau,
        p = point(r, a),
        q = shape?.(p, a, t) ?? p;
      const id = m.vertex(q, typeof weight === "function" ? weight(q) : weight);
      if (!r[3] && !r[4]) pole = id;
      return id;
    },
    true,
  );
}

/** @param c - Declaration context. @param id - Stable occurrence.
 * @param type - Character vocabulary. @param owner - Semantic parent.
 * @param at - Absolute local datum. @param paint - Batched finish.
 * @param emit - Lazy grid writer. @param last - Last distance retaining it. */
export function part(
  c: Chart,
  id: string,
  type: string,
  owner: string,
  at: V,
  paint: Finish,
  emit: (m: Mesh) => void,
  last: Level = 2,
) {
  c.d.part(id, type, owner, at, paint, last, emit);
}

/** @param m - Appearance stream. @param c - Selected quality.
 * @param centre - Parametric line. @param r - Radius in millimetres.
 * @param weight - Joint field shared at all points of a section.
 * @param divisions - Length samples. @param loop - Close a circular piping seam.
 * Generate perpendicular cross-sections, avoiding an unstable fixed up
 * vector where a trim turns through the vertical. */
export function cord(
  m: Mesh,
  c: Chart,
  centre: (t: number) => V,
  r: number,
  weight: Weight,
  divisions = 18,
  loop = false,
) {
  const sides = count(c, 6, 4),
    steps = count(c, divisions, 4);
  let last: V | undefined,
    origin: V = [0, 0, 0],
    x: V = origin,
    z: V = origin;
  const cross = (a: V, b: V): V => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
  const unit = ([a, b, d]: V): V => {
    const s = Math.hypot(a, b, d);
    return [a / s, b / s, d / s];
  };
  m.grid(
    sides,
    steps,
    (u, t) => {
      if (u === 0) {
        origin = centre(t);
        const p = centre(loop ? t - 0.001 : Math.max(0, t - 0.001)),
          q = centre(loop ? t + 0.001 : Math.min(1, t + 0.001));
        const dir = unit([q[0] - p[0], q[1] - p[1], q[2] - p[2]]);
        const ref = last ?? (Math.abs(dir[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]);
        x = unit(cross(dir, ref));
        z = unit(cross(x, dir));
        last = z;
      }
      const a = Math.sin(tau * u) * r,
        b = Math.cos(tau * u) * r;
      const p: V = [
        origin[0] + x[0] * a + z[0] * b,
        origin[1] + x[1] * a + z[1] * b,
        origin[2] + x[2] * a + z[2] * b,
      ];
      return m.vertex(p, typeof weight === "function" ? weight(p) : weight);
    },
    true,
  );
}
