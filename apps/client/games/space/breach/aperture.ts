import type { FractureHit, GalleryDamageSession } from "@scenurgy/asset-runtime";

type Point = FractureHit["point"];
type Mouth = Pick<FractureHit, "point" | "normal">;

/** Aperture in the mounted hull's immutable authoring frame. Depth and width
 * describe only free space in the displayed surface, not body geometry. */
export interface Aperture extends Mouth {
  /** Measured presentation width within the original local plating. */
  readonly radius: number;
  /** Nominal bounding sphere used for neighboring-contact exclusion. */
  readonly brush: number;
  /** Optional finite room for the warmer inset patch. */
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
 * A remaining lip or another hull layer can hide the result. A qualified
 * aperture must have finite retained backing and close rim skin in all
 * eight directions, not merely a hole in the candidate or a missing deck.
 * A warm inset additionally has to fit an unobstructed footprint. */
export function witnessAperture(
  stock: Pick<GalleryDamageSession, "pick">,
  mouth: Mouth,
  brush: number,
): Aperture | undefined {
  const { point, normal } = mouth;
  if (!Number.isFinite(brush) || brush <= 0) return;
  const pad = 0.38 * brush;
  const maxDepth = 1.12 * brush;
  const minOpen = 0.06 * brush;
  const inside: Point = [-normal[0], -normal[1], -normal[2]];
  const depth = (p: Point) => {
    const sample = stock.pick(offset(p, normal, pad), inside, pad + maxDepth);
    return sample ? sample.distance - pad : Infinity;
  };
  const center = depth(point);
  if (!Number.isFinite(center) || center < minOpen || center > maxDepth) return;
  const { side, rise } = apertureBasis(normal);
  const rim = 1.24 * brush;
  for (let i = 0; i < 8; i++) {
    const angle = i * Math.PI / 4;
    const q = offset(offset(point, side, rim * Math.cos(angle)), rise, rim * Math.sin(angle));
    const retained = depth(q);
    if (Math.abs(retained) > 0.3 * brush) return;
  }
  const radius = brush * 0.34;
  const halfWidth = 0.15 * brush;
  const inset = Math.min(center * 0.52, 0.22 * brush);
  // Test the four QUAD corners, not just its centreline. These are local
  // clearance samples, not a watertight proof of every sub-pixel edge;
  // the scene depth buffer still rejects covered pixels at oblique views.
  for (const x of [-halfWidth, halfWidth])
    for (const y of [-halfWidth, halfWidth])
      if (depth(offset(offset(point, side, x), rise, y)) < inset + 0.012 * brush)
        return { point, normal, radius, brush };
  return { point, normal, radius, brush, hearth: { inset, halfWidth } };
}
