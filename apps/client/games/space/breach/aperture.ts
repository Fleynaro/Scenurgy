import type { FractureHit, GalleryDamageSession } from "@scenurgy/asset-runtime";

type Point = FractureHit["point"];
type Mouth = Pick<FractureHit, "point" | "normal">;

/** Aperture in the mounted hull's immutable authoring frame. Depth and width
 * describe only free space in the displayed surface, not body geometry. */
export interface Aperture extends Mouth {
  readonly radius: number;
  /** Absent on an open skin with no local backing or an inset too narrow. */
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
 * A remaining lip/other hull may occlude the effect; don't treat the
 * existence of replacement triangles as proof of a visible hole. A glow
 * additionally requires a nearby back and a clear cross over its footprint. */
export function witnessAperture(
  stock: Pick<GalleryDamageSession, "pick">,
  mouth: Mouth,
  brush: number,
): Aperture | undefined {
  const { point, normal } = mouth;
  const pad = 0.16 * brush;
  const maxDepth = 0.92 * brush;
  const minOpen = 0.058 * brush;
  const inside: Point = [-normal[0], -normal[1], -normal[2]];
  const depth = (p: Point) => {
    const sample = stock.pick(offset(p, normal, pad), inside, pad + maxDepth);
    return sample ? sample.distance - pad : Infinity;
  };
  const center = depth(point);
  if (center < minOpen) return;
  // Smoke belongs to the mouth even if no small, enclosed hearth fits.
  const radius = brush * 0.24;
  if (!Number.isFinite(center)) return { point, normal, radius };
  const halfWidth = 0.13 * brush;
  const inset = Math.min(center * 0.54, 0.25 * brush);
  const { side, rise } = apertureBasis(normal);
  // Test the four QUAD corners, not just its centreline. These are local
  // clearance samples, not a watertight proof of every sub-pixel edge;
  // the scene depth buffer still rejects covered pixels at oblique views.
  for (const x of [-halfWidth, halfWidth])
    for (const y of [-halfWidth, halfWidth])
      if (depth(offset(offset(point, side, x), rise, y)) < inset + 0.012 * brush)
        return { point, normal, radius };
  return { point, normal, radius, hearth: { inset, halfWidth } };
}
