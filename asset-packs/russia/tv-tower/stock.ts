import type { GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import type { BuildingSurvey } from "@scenurgy/buildings-pack/architecture";
import { Draft, type Finish, type V } from "@scenurgy/buildings-pack/houses/draft";
import type { RoundSection } from "./turned";
import type { TvTower } from "./parameters";

export const turn = 2 * Math.PI;
/** @param a - Clockwise radians from +Z. @param r - Circumradius.
 * @param y - Grade-relative height. @returns A common radial datum for all trades. */
export const point = (a: number, r: number, y: number): V => [Math.sin(a) * r, y, Math.cos(a) * r];
/** @param a - Start. @param b - End. @param t - Unit distance along the actual
 * chord, not along a circular arc. @returns Coincident tie and brace junction. */
export const between = (a: V, b: V, t = 0.5): V => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

/** Per-request construction tools. Only the projected draft survives this call.
 * Facets of a turned component share a part and stock; adjacent poles, glazing
 * lights and brackets remain separate hits even when combined into one draw. */
export class Shop {
  readonly d: Draft;
  readonly round = new Map<string, RoundSection>();
  readonly bearings: BuildingSurvey["bearings"][number][] = [];
  readonly detail: number;
  readonly segments: number;
  readonly yaw: number;
  readonly step: number;
  constructor(
    readonly p: TvTower,
    seed: number,
    level: number,
    interactive: boolean,
    quality: GalleryGeometryQuality,
  ) {
    this.d = new Draft(level, seed, interactive);
    // At distance prefer silhouette over bolts. Ultra increases radial sampling
    // and adds fabrication hardware only in the close inspection pass.
    this.detail =
      level === 2 ? -2 : level === 1 ? -1 : { eco: 0, standard: 1, high: 2, ultra: 3 }[quality];
    this.segments = [8, 12, 16, 24, 36, 48][this.detail + 2] ?? 16;
    this.yaw = (p.heading * turn) / 360;
    this.step = turn / p.sides;
  }
  /** @param i - Bay datum including the head. @returns Height and leg pitch.
   * u + k·u(1-u) shortens successive bays while retaining positive rise.
   * The shoulder takes a fraction of taper out of the upper stem. The remaining
   * quadratic term bends the silhouette inwards without shrinking the head.
   * Only node positions come from this curve; each leg is straight stock. */
  node(i: number) {
    const p = this.p,
      u = i / p.stages,
      f = u + 0.68 * p.rise * u * (1 - u);
    const shape =
      (1 - p.flare) * (1 - f) * (1 - p.curve * f) + p.flare * Math.max(0, 1 - f / p.knee);
    const r = Math.max(1, p.base * p.head) + (p.base - Math.max(1, p.base * p.head)) * shape;
    return {
      r,
      y: p.foot + f * (p.height - p.foot),
      // Leave one-third of the chord clear at densely spaced upper rings.
      // The first bay cannot be wider than twice the exposed plinth height.
      g: Math.min(
        0.43 * r,
        1.32 * r * Math.sin(this.step / 2),
        p.leg * (1 - p.thinning * f),
        1.88 * p.foot,
      ),
    };
  }
  /** @param y - Representative height of a shop-painted assembly.
   * @returns A single enamel for each whole member, not a baked light gradient. */
  band(y: number): Finish {
    const p = this.p;
    return p.stripes && Math.floor((y / p.height) * p.stripes + 2 * p.phase) % 2 === 0
      ? "beam"
      : "trim";
  }
  /** @param id - Persistent component. @param type - Structural class.
   * @param role - Intrinsic finish. @param y - Lower cap. @param h - Rise.
   * @param bottom - Bottom radius. @param top - Top radius. @param parent - Assembly.
   * @param n - Polygon sides. @param collision - Optional inscribed bearing.
   * @returns Nothing. Real caps close each frustum; never span between the legs. */
  drum(
    id: string,
    type: string,
    role: Finish,
    y: number,
    h: number,
    bottom: number,
    top: number,
    parent: string,
    n = this.segments,
    collision = false,
  ) {
    const d = this.d,
      options = { parent },
      lower: V[] = [],
      upper: V[] = [];
    d.group(id, type, [0, y + h / 2, 0], parent);
    if (d.interactive && this.detail >= 0 && type !== "ExteriorWall")
      this.round.set(id, { origin: [0, y, 0], axis: [0, 1, 0], slope: (top - bottom) / h });
    for (let i = 0; i < n; i++) {
      const a = ((i - 0.5) * turn) / n,
        b = ((i + 0.5) * turn) / n;
      const lo = point(a, bottom, y),
        hi = point(a, top, y + h);
      lower.push(lo);
      upper.push(hi);
      d.face(
        id,
        type,
        role,
        point((i * turn) / n, 1, 0),
        [lo, point(b, bottom, y), point(b, top, y + h), hi],
        options,
      );
    }
    d.face(id, type, role, [0, -1, 0], lower, options);
    d.face(id, type, role, [0, 1, 0], upper, options);
    if (collision) {
      // Two crossed strips, each inscribed at the smaller end. A full disk
      // AABB would make an invisible square ledge outside the round balcony.
      const r = Math.min(bottom, top) * Math.cos(Math.PI / 8);
      this.bearings.push(
        { id, center: [0, y + h / 2, 0], size: [1.6 * r, h, 1.2 * r] },
        { id, center: [0, y + h / 2, 0], size: [1.2 * r, h, 1.6 * r] },
      );
    }
  }
}
