import { mix, noise, type SiteMaterial, type SitePoint, type Stock, type Swatch } from "./stream";

type Outline = readonly (readonly [number, number])[];

/** Close two matching outward (top-facing) sections. @param s - Owner/frame. @param part - Stable part.
 * @param mat - Finish. @param color - Surface tint. @param low - Lower ring. @param high - Upper ring. */
function sleeve(
  s: Stock,
  part: string,
  mat: SiteMaterial,
  color: Swatch,
  low: readonly SitePoint[],
  high: readonly SitePoint[],
): void {
  s.face(part, mat, color, ...[...low].reverse());
  s.face(part, mat, color, ...high);
  for (let i = 0; i < low.length; i++) {
    const j = (i + 1) % low.length,
      a = low[i],
      b = low[j],
      c = high[j],
      d = high[i];
    if (a && b && c && d) s.face(part, mat, color, a, b, c, d);
  }
}
/** Chamfered rectangular stock. @param s - Owner/frame. @param part - Construction feature.
 * @param mat - Finish. @param color - sRGB swatch. @param p - Bottom centre.
 * @param w - X span. @param h - Height. @param d - Z span. @param cut - Corner cut in metres. */
export function slab(
  s: Stock,
  part: string,
  mat: SiteMaterial,
  color: Swatch,
  p: SitePoint,
  w: number,
  h: number,
  d: number,
  cut = 0,
): void {
  const x = w / 2,
    z = d / 2,
    c = Math.min(cut, x * 0.8, z * 0.8);
  const ring: Outline =
    c > 1e-5
      ? [
          [-x, -z + c],
          [-x, z - c],
          [-x + c, z],
          [x - c, z],
          [x, z - c],
          [x, -z + c],
          [x - c, -z],
          [-x + c, -z],
        ]
      : [
          [-x, -z],
          [-x, z],
          [x, z],
          [x, -z],
        ];
  const at = (y: number): SitePoint[] => ring.map(([a, b]) => [a + p[0], p[1] + y, b + p[2]]);
  sleeve(s, part, mat, color, at(0), at(h));
}
/** Extrude a rectangular member between arbitrary endpoints. @param s - Owner/frame. @param part - Feature.
 * @param mat - Finish. @param color - sRGB tint. @param a - Start. @param b - End.
 * @param width - Section width. @param depth - Section depth perpendicular to width. */
export function beam(
  s: Stock,
  part: string,
  mat: SiteMaterial,
  color: Swatch,
  a: SitePoint,
  b: SitePoint,
  width: number,
  depth = width,
): void {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    dz = b[2] - a[2],
    length = Math.hypot(dx, dy, dz);
  if (length <= 1e-7) throw Error("Zero length structural member");
  const ex = dx / length,
    ey = dy / length,
    ez = dz / length;
  const horizontal = Math.hypot(ex, ez);
  const ux = horizontal > 1e-6 ? ez / horizontal : 1,
    uz = horizontal > 1e-6 ? -ex / horizontal : 0;
  const vx = ey * uz,
    vy = ez * ux - ex * uz,
    vz = -ey * ux;
  const ring = (p: SitePoint): SitePoint[] =>
    [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([i = 0, j = 0]) => [
      p[0] + (i * ux * width + j * vx * depth) / 2,
      p[1] + (j * vy * depth) / 2,
      p[2] + (i * uz * width + j * vz * depth) / 2,
    ]);
  sleeve(s, part, mat, color, ring(a), ring(b));
}

/** Successive horizontal rings for turned stock, lamps, irregular rocks and crowns.
 * Heights increase upward. Radii stay positive to make even narrow caps nondegenerate. */
export interface Ring {
  readonly y: number;
  readonly x: number;
  readonly z: number;
  readonly skirt?: number;
  readonly dx?: number;
  readonly dz?: number;
  readonly angle?: number;
}
/** Profile of revolution, allowing offset/rotated elliptical rings and deterministic facets.
 * @param s - Owner/frame. @param part - Feature. @param mat - Finish. @param color - Base swatch.
 * @param p - Base origin. @param rings - Bottom to top in metres. @param sides - At least three.
 * @param seed - Perturbs facets without coupling to iteration order. @param irregularity - Radial jitter fraction. */
export function turned(
  s: Stock,
  part: string,
  mat: SiteMaterial,
  color: Swatch,
  p: SitePoint,
  rings: readonly Ring[],
  sides: number,
  seed = 0,
  irregularity = 0,
): void {
  const at = (r: Ring, k: number): SitePoint[] =>
    Array.from({ length: sides }, (_, i) => {
      const a = -(i / sides) * Math.PI * 2 + (r.angle ?? 0),
        j = 1 + (noise(seed, i, k) - 0.5) * irregularity;
      return [
        p[0] + (r.dx ?? 0) + Math.cos(a) * r.x * j,
        p[1] + r.y + (r.skirt ?? 0) * (noise(seed, i, 0) - 0.5),
        p[2] + (r.dz ?? 0) + Math.sin(a) * r.z * j,
      ];
    });
  let last: SitePoint[] | undefined;
  for (const [k, r] of rings.entries()) {
    const next = at(r, k);
    if (last) {
      for (let i = 0; i < sides; i++) {
        const j = (i + 1) % sides,
          a = last[i],
          b = last[j],
          c = next[j],
          d = next[i];
        if (!a || !b || !c || !d) continue;
        const tint = irregularity
          ? mix(
              color,
              noise(seed, i, k) > 0.45 ? 0xf2dfaa : 0x263d40,
              noise(seed, k, i) * irregularity * 0.55,
            )
          : color;
        if (irregularity || r.angle) {
          s.face(part, mat, tint, a, b, c);
          s.face(part, mat, tint, a, c, d);
        } else s.face(part, mat, tint, a, b, c, d);
      }
    } else s.face(part, mat, color, ...[...next].reverse());
    last = next;
  }
  if (last) s.face(part, mat, color, ...last);
}
/** Circular tapered stock. @param s - Owner/frame. @param part - Feature. @param mat - Finish.
 * @param c - Tint. @param p - Bottom centre. @param h - Height. @param base - Base radius.
 * @param top - Top radius. @param sides - Angular tessellation. */
export function column(
  s: Stock,
  part: string,
  mat: SiteMaterial,
  c: Swatch,
  p: SitePoint,
  h: number,
  base: number,
  top = base,
  sides = 8,
): void {
  turned(
    s,
    part,
    mat,
    c,
    p,
    [
      { y: 0, x: base, z: base },
      { y: h, x: top, z: top },
    ],
    sides,
  );
}
