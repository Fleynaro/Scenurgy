import { between, type Face } from "../human/head/frame";
import type { Draft, Level, V } from "../human/mesh";

/** Cubic Bézier controls in the shared, right-handed 230 mm portrait sculpt.
 * Keep all control points here until emission so Face.pos applies both the
 * neutral skull shape and the adult's final stature exactly once. */
export type Arc = readonly [root: V, outgoing: V, incoming: V, tip: V];

/** One physical appendage. Angular and axial coordinates parameterize
 * the section independently of tessellation, including in mirrored pairs. */
interface Growth {
  /** Unique occurrence key in the owning draft. */ readonly id: string;
  /** Anatomy vocabulary term. */ readonly type: string;
  /** Existing parent, usually the head or lower teeth. */ readonly parent: string;
  /** Occupied PBR slot, shared across the corresponding left and right members. */
  readonly paint: string;
  /** Shaped centreline, from the embedded cut to the free end. */ readonly arc: Arc;
  /** [Around, along] interval counts for near, mid and far. */
  readonly cuts: readonly [
    readonly [number, number],
    readonly [number, number],
    readonly [number, number],
  ];
  /** @param t - Fraction of travel on the cubic, root 0 to tip 1.
   * @param angle - Angle around the local tangent, radians.
   * @param lod - Requested level, used to suppress undersampled grooves.
   * @returns Radius in sculpt mm and linear finish multiplier. The tip
   * always closes at the centre regardless of this function's radius. */
  readonly section: (t: number, angle: number, lod: Level) => readonly [number, number];
  /** @param pos - Neutral sculpt point.
   * @returns Additive offsets in metres for oral appendages only.
   * The others follow the head joint without any facial expression. */
  readonly offsets?: (pos: V) => Readonly<Record<string, V>>;
}

/** @param base - Surface landmark, in sculpt mm.
 * @param amount - Shared growth coefficient, [0,1].
 * @param offsets - Cubic in offsets from the landmark. A negative start
 * extends into the face to bury the flat cut under an oblique surface.
 * @returns Absolute controls. Scaling the free controls about the attachment
 * rather than truncating the path retains the hook in a half-grown tusk. */
export function grow(base: V, amount: number, offsets: Arc): Arc {
  /** @param delta - Signed sculpt offset. @param scale - Growth factor,
   * overridable at the buried cut. @returns Position at this size. */
  const shift = (delta: V, scale = amount): V => [
    base[0] + scale * delta[0],
    base[1] + scale * delta[1],
    base[2] + scale * delta[2],
  ];
  // A faceted far skull lies inside the analytic shell by up to about
  // 3.5 mm on the expanded vault and 8 mm on the long muzzle in
  // sectional probes. Keep at least 10 mm of purchase, allowing for
  // oblique roots. Only the cut is extended.
  // The correction dies as (1−t)³ so the tip and its tangent stay exact.
  const depth = Math.max(amount, 10 / Math.hypot(...offsets[0]));
  return [shift(offsets[0], depth), shift(offsets[1]), shift(offsets[2]), shift(offsets[3])];
}

/** @param arc - Embedded root through tip.
 * @param t - Parameter in [0,1].
 * @returns Penultimate chord on the curve shared by the web and its spines.
 * The three nested affine steps are de Casteljau interpolation. Retaining
 * the two penultimate points also gives the tangent without finite
 * differences or dependence on the requested number of axial cuts. */
function chord(arc: Arc, t: number): readonly [V, V] {
  const a = between(arc[0], arc[1], t);
  const b = between(arc[1], arc[2], t);
  const c = between(arc[2], arc[3], t);
  return [between(a, b, t), between(b, c, t)];
}

/** @param arc - Centreline, sculpt mm. @param t - Travel in [0,1].
 * @returns The point at t, including the exact endpoints. */
export function station(arc: Arc, t: number): V {
  const [a, b] = chord(arc, t);
  return between(a, b, t);
}

/** @param arc - Oriented path. @param t - Travel in [0,1].
 * @returns Centre and orthonormal section axes in the unscaled sculpt.
 * Since B'(t) = 3(b-a), the factor three cancels on normalization.
 * The authored arcs always have a sagittal component (Y or Z). Choosing
 * its in-plane perpendicular as U avoids Frenet frame flips even where
 * curvature vanishes. V = tangent × U, so increasing angle then travel
 * winds outwards on either side without a separate mirrored index order. */
function frame(arc: Arc, t: number): readonly [V, V, V] {
  const [a, b] = chord(arc, t);
  const x = b[0] - a[0],
    y = b[1] - a[1],
    z = b[2] - a[2];
  const sagittal = Math.hypot(y, z),
    length = Math.hypot(x, sagittal);
  if (!sagittal) throw Error("Cranial path requires a sagittal tangent");
  const u: V = [0, z / sagittal, -y / sagittal];
  const v: V = [-sagittal / length, (-x * u[2]) / length, (x * u[1]) / length];
  return [between(a, b, t), u, v];
}

/** @param d - Owning construction.
 * @param f - Common chart and joint scale.
 * @param g - Part identity, path, finish and radial profile.
 * Register a lazy, closed periodic surface. The two fans share their
 * respective poles. With A angular and L longitudinal intervals this
 * costs exactly 2AL triangles (two fans plus L−1 strips). */
export function sweep(d: Draft, f: Pick<Face, "pos">, g: Growth): void {
  d.part(g.id, g.type, g.parent, f.pos(g.arc[0]), g.paint, 2, (m, lod) => {
    const [around, along] = g.cuts[lod];
    /** @param pos - Position in sculpt mm. @param light - Linear dye gain.
     * @returns Index with the proper expressive offsets, if any. */
    const vertex = (pos: V, light: number) =>
      m.vertex(f.pos(pos), "head", g.offsets?.(pos), [light, light, light]);
    const cut = vertex(g.arc[0], g.section(0, 0, lod)[1]);
    const tip = vertex(g.arc[3], g.section(1, 0, lod)[1]);
    let [centre, u, v] = frame(g.arc, 0);
    m.grid(
      around,
      along + 1,
      (s, row) => {
        if (row === 0) return cut;
        if (row === 1) return tip;
        // Skip the cut's fan when measuring axial travel. The mesh writer
        // visits complete rows, so only the first column needs a frame.
        const t = (Math.round(row * (along + 1)) - 1) / along;
        if (s === 0 && t > 0) [centre, u, v] = frame(g.arc, t);
        const angle = s * Math.PI * 2;
        const [r, light] = g.section(t, angle, lod);
        const a = r * Math.cos(angle),
          b = r * Math.sin(angle);
        return vertex(
          [
            centre[0] + a * u[0] + b * v[0],
            centre[1] + a * u[1] + b * v[1],
            centre[2] + a * u[2] + b * v[2],
          ],
          light,
        );
      },
      true,
    );
  });
}
