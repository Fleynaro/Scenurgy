import type { AssetPart, LocalPose, SurfaceSlot } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { Facets } from "../facets";
import type { Level, Stock } from "./controls";
import { local, substances, type Identity, type Paint } from "./identity";
export const zero: LocalPose = { position: [0, 0, 0], rotation: [0, 0, 0, 1] };
export const X: Vec3 = [1, 0, 0],
  Y: Vec3 = [0, 1, 0],
  Z: Vec3 = [0, 0, 1];
export const tau = Math.PI * 2;
/** A coordinate frame with unit axes. Views normal to −X swap the order
 * of the transverse axes. The stock writer fixes winding against the normal. */
export type Frame = { o: Vec3; u: Vec3; v: Vec3; n: Vec3 };
export const fore = (o: Vec3): Frame => ({ o, u: X, v: Y, n: Z });
export const top = (o: Vec3): Frame => ({ o, u: X, v: Z, n: Y });
export const side = (o: Vec3, sign: number): Frame => ({ o, u: Z, v: Y, n: [sign, 0, 0] });
export const delta = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
/** @param f - Drawing plane. @param u - Across. @param v - Up.
 * @param d - Positive distance towards the viewer. @returns A local metre point. */
export function point(f: Frame, u: number, v: number, d = 0): Vec3 {
  const axis = (k: 0 | 1 | 2) => f.o[k] + u * f.u[k] + v * f.v[k] + d * f.n[k];
  return [axis(0), axis(1), axis(2)];
}
export const shift = (f: Frame, u: number, v: number, d = 0): Frame => ({
  ...f,
  o: point(f, u, v, d),
});
/** @param x - Signed ordinate on the unit circle.
 * @param e - Superellipse exponent; 1 is elliptical, below 1 tends
 * toward a plate with rolled corners. Clamp axis round-off *before* pow. */
export const curve = (x: number, e: number) =>
  Math.abs(x) < 1e-10 ? 0 : Math.sign(x) * Math.abs(x) ** e;

/** One immutable occurrence frame per two-pass geometry build. No mesh is
 * made per detail: each part contributes to ranges within finish batches.
 * The independent proxy soup always uses the same stations at every LOD. */
export class Skin<P extends Stock> extends Facets<P, Paint> {
  readonly parts: AssetPart[] = [];
  readonly slots: SurfaceSlot[] = [];
  readonly contact: number[] = [];
  readonly owners = new Map<string, string>();
  private known = new Set<string>();
  private trace = true;
  /** @param id - Occurrence root, e.g. port.1.
   * @param catalog - Vocabulary for this design. @param p - Checked controls.
   * @param lod - Surface density; not used for collision tessellation. */
  constructor(
    readonly id: string,
    readonly catalog: Identity,
    readonly p: P,
    readonly lod: Level,
  ) {
    super("batch", p, lod, 1);
    local(id);
    this.partId("", "body");
  }
  /** Angular samples include cardinal points at all levels. */
  get sides() {
    return this.lod === 0 ? 32 : this.lod === 1 ? 20 : 12;
  }
  /** @param path - Dotted path relative to this occurrence.
   * @param role - Registered semantic type, not a rendering channel. */
  partId(path: string, role: string) {
    const id = path ? this.id + "." + path : this.id;
    this.owner = id;
    if (!this.trace || this.known.has(id)) return;
    if (!(role in this.catalog.roles)) throw Error("Unknown vehicle part type " + role);
    let parent = id;
    while (parent.length > this.id.length && !this.known.has(parent))
      parent = parent.slice(0, parent.lastIndexOf("."));
    this.parts.push({
      id: local(id),
      type: this.catalog.key("part." + role),
      pose: zero,
      ...(id === this.id ? {} : { parent: local(parent) }),
    });
    this.known.add(id);
  }
  /** @param paint - Material under the current part. A narrow trim stripe
   * and its underlying plate have distinct substance/appearance answers. */
  protected override finish(paint: Paint) {
    if (this.trace) {
      const label = this.owner + "." + paint;
      if (!this.owners.has(label)) {
        this.owners.set(label, this.owner);
        this.slots.push({
          id: local(label),
          part: local(this.owner),
          substance: this.catalog.key("substance." + substances[paint]),
          appearance: this.catalog.key("finish." + paint),
          optical: { kind: "opaque" },
        });
      }
    }
    return paint;
  }
  /** @param paint - Visible appearance. @param f - Drawing plane.
   * @param w - Full breadth. @param h - Full height. @param d - Offset along normal. */
  patch(paint: Paint, f: Frame, w: number, h: number, d = 0) {
    const a = w / 2,
      b = h / 2;
    this.face(
      paint,
      f.n,
      point(f, -a, -b, d),
      point(f, a, -b, d),
      point(f, a, b, d),
      point(f, -a, b, d),
    );
  }
  /** Loft two equally sampled concentric rings. Useful both for convex lids
   * and broad trim flanges in any orthonormal plane. A zero final radius is a
   * triangle fan, never a degenerate quad.
   * @param f - Local drawing frame. @param a - Outer (U radius,V radius,depth).
   * @param b - Next station in matching units. @param n - Angular count. */
  ring(paint: Paint, f: Frame, a: Vec3, b: Vec3, n = this.sides) {
    const p = (angle: number, r: Vec3) =>
      point(f, r[0] * Math.cos(angle), r[1] * Math.sin(angle), r[2]);
    let last = p(0, a),
      prev = p(0, b);
    for (let j = 1; j <= n; j++) {
      const angle = (tau * j) / n,
        next = p(angle, a),
        q = p(angle, b);
      const out =
        a[2] === b[2]
          ? f.n
          : delta(point(f, Math.cos(angle), Math.sin(angle), Math.sign(a[0] - b[0]) * 0.16), f.o);
      if (!b[0] && !b[1]) this.face(paint, f.n, last, next, q);
      else this.face(paint, out, last, next, q, prev);
      last = next;
      prev = q;
    }
  }
  /** @param paint - Coating. @param f - Axis-normal frame on the outer
   * face. @param r - Radius. @param d - Offset beyond the mounting face. */
  disc(paint: Paint, f: Frame, r: number, d: number, n = this.sides) {
    this.ring(paint, f, [r, r, d], [0, 0, d], n);
  }
  /** @param o - Centre. @param size - Full XYZ dimensions. Paint null emits
   * only a stable, closed proxy; the proxy is not added to optical geometry. */
  box(o: Vec3, size: Vec3, paint: Paint | null, solid = false) {
    const [x, y, z] = o,
      [a, b, c] = size;
    for (const k of [-1, 1]) {
      const frames: [Frame, number, number][] = [
        [side([x + (k * a) / 2, y, z], k), c, b],
        [{ ...top([x, y + (k * b) / 2, z]), n: [0, k, 0] }, a, c],
        [{ ...fore([x, y, z + (k * c) / 2]), n: [0, 0, k] }, a, b],
      ];
      for (const [f, w, h] of frames) {
        if (paint) this.patch(paint, f, w, h);
        if (!solid || !this.trace) continue;
        const u = w / 2,
          v = h / 2;
        const A = point(f, -u, -v),
          B = point(f, u, -v),
          C = point(f, u, v),
          D = point(f, -u, v);
        const positive = f.n[2] - f.n[0] - f.n[1] > 0;
        if (positive) this.contact.push(...A, ...B, ...C, ...A, ...C, ...D);
        else this.contact.push(...C, ...B, ...A, ...D, ...C, ...A);
      }
    }
  }
  /** @param draw - One referentially stable pass of the vehicle recipe.
   * @returns Surface batches; the second pass writes no contact duplicates. */
  fabricate(draw: () => void) {
    return this.build(() => {
      draw();
      this.trace = false;
    });
  }
}
