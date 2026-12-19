import type { FractureHit, GalleryDamageSession } from "@scenurgy/asset-runtime";

type Point = FractureHit["point"];
type Mouth = Pick<FractureHit, "point" | "normal">;

/** Aperture in the mounted hull's immutable authoring frame. Depth and width
 * describe only free space in the displayed surface, not body geometry. */
export interface Aperture extends Mouth {
  /** Measured presentation width within the original local plating. */
  readonly radius: number;
  /** Nominal brush scale used to recheck this cosmetic anchor. */
  readonly brush: number;
  /** Free space for a depth-tested glow on the local tangent plane. */
  readonly hearth?: { readonly inset: number; readonly halfWidth: number };
}

const offset = (p: Point, n: Point, d: number): Point => [
  p[0] + n[0] * d,
  p[1] + n[1] * d,
  p[2] + n[2] * d,
];
const cross = (a: Point, b: Point): Point => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

/** @param n - Unit normal. @returns Stable tangent-plane axes even at the poles. */
export function apertureBasis(n: Point) {
  const v = cross(n, Math.abs(n[1]) < 0.84 ? [0, 1, 0] : [0, 0, 1]);
  const length = Math.hypot(...v);
  const side: Point = [v[0] / length, v[1] / length, v[2] / length];
  return { side, rise: cross(n, side) };
}

/** @param stock - The changed, not pristine geometry. @param mouth - Actual
 * pre-edit point and its outward unit normal. @param brush - Nominal edit
 * scale used only to bound a handful of short visual probes.
 * @returns Undefined if the edit did not open space at the original skin.
 * An actual opening may be through-cut, shallow or on a seam. Require
 * nearby rim skin, not an intact ring or a sealed back. This read-only
 * test runs AFTER the same fracture commit as for all other vessels. */
export function witnessAperture(
  stock: Pick<GalleryDamageSession, "pick">,
  mouth: Mouth,
  brush: number,
): Aperture | undefined {
  const { point, normal } = mouth;
  if (!Number.isFinite(brush) || brush <= 0) return;
  const pad = 0.38 * brush;
  const maxDepth = 1.12 * brush;
  const minOpen = 0.015 * brush;
  const inside: Point = [-normal[0], -normal[1], -normal[2]];
  const depth = (p: Point) => {
    const sample = stock.pick(offset(p, normal, pad), inside, pad + maxDepth);
    return sample ? sample.distance - pad : Infinity;
  };
  const center = depth(point);
  if (center < minOpen) return;
  const { side, rise } = apertureBasis(normal);
  const rim = 1.24 * brush;
  let support = 0;
  for (let i = 0; i < 8 && support < 2; i++) {
    const angle = i * Math.PI / 4;
    const q = offset(offset(point, side, rim * Math.cos(angle)), rise, rim * Math.sin(angle));
    if (Math.abs(depth(q)) <= 0.4 * brush) support++;
  }
  if (support < 2) return;
  const radius = brush * 0.34;
  const inset = Math.min(center * 0.40, 0.14 * brush);
  // Try a wide glow on broad plating and a smaller one near a seam.
  // Never push the hot part above the actual lip. The scene depth buffer
  // clips the remaining silhouette at oblique camera angles.
  for (const halfWidth of [brush * 0.34, brush * 0.18]) {
    const clear = [-halfWidth, halfWidth].every((x) =>
      [-halfWidth, halfWidth].every((y) =>
        depth(offset(offset(point, side, x), rise, y)) > inset + 0.004 * brush));
    if (clear) return { point, normal, radius, brush, hearth: { inset, halfWidth } };
  }
  return { point, normal, radius, brush };
}
