import type { Vec3 } from "@scenurgy/contracts";
import { Facets } from "../../../shared/facets";
import type { Finish, Role } from "./identity";
import type { Eta2Controls } from "./parameters";

export type Detail = 0 | 1 | 2;
/** A physical occurrence and its delayed fabrication. The fact that the canopy
 * is raised belongs to the recipe, not the current camera or render level. */
export interface Piece {
  /** Persistent local owner. */ readonly name: string;
  /** Semantic class, independent of which paint the director selects. */ readonly role: Role;
  /** Parent reference; the lower cockpit is the sole root. */ readonly parent: string | undefined;
  /** Unscaled drawing origin, in common assembly coordinates. */ readonly centre: Vec3;
  /** Facets groups by paint but preserves an independent range per piece. */ readonly coat: Finish;
  /** Last represented level. Logical identity survives when the draw drops out. */ readonly through: Detail;
  /** Construction does not allocate a single vertex. */ readonly draw: (s: Metal) => void;
}
export type Put = (
  name: string,
  role: Role,
  parent: string | undefined,
  centre: Vec3,
  coat: Finish,
  draw: Piece["draw"],
  through?: Detail,
) => void;
export const up: Vec3 = [0, 1, 0],
  front: Vec3 = [0, 0, 1],
  across: Vec3 = [1, 0, 0];
export const tau = 2 * Math.PI;
export const radians = (d: number) => (d * Math.PI) / 180;
export const mul = (v: Vec3, k: number): Vec3 => [v[0] * k, v[1] * k, v[2] * k];
export const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mid = (a: Vec3, b: Vec3) => mul(add(a, b), 0.5);
export const cross = ([a, b, c]: Vec3, [x, y, z]: Vec3): Vec3 => [
  b * z - c * y,
  c * x - a * z,
  a * y - b * x,
];
const unit = (v: Vec3): Vec3 => mul(v, 1 / Math.hypot(...v));

/** Common fabrication vocabulary. All curved parts are sampled at the requested
 * detail level, never obtained by constructing the dense representation first. */
export class Metal extends Facets<Eta2Controls, Finish> {
  private coat: Finish = "body";
  /** @param part - Current occurrence. One draw can contain hundreds of labelled components. */
  emit(part: Piece) {
    if (this.level > part.through) return;
    this.owner = part.name;
    this.coat = part.coat;
    part.draw(this);
  }
  /** @param near - Near count. @param midCount - Medium count. @param far - Silhouette count. @returns Current sampling count. */
  n(near: number, midCount: number, far: number) {
    return this.level === 0 ? near : this.level === 1 ? midCount : far;
  }
  /** @param out - Exterior hint. @param a - First corner. @param b - Next corner.
   * @param c - Opposite corner. @param d - Last corner if quadrilateral.
   * @param normal - Optional analytical shading normal. */
  sheet(out: Vec3, a: Vec3, b: Vec3, c: Vec3, d?: Vec3, normal?: (v: Vec3) => Vec3) {
    this.face(this.coat, out, a, b, c, d, normal);
  }
  /** @param centre - Box centre. @param size - Full extent. @param pitch - Rotation about the lateral axis in radians. */
  box(centre: Vec3, size: Vec3, pitch = 0) {
    const c = Math.cos(pitch),
      s = Math.sin(pitch);
    const axis = [across, [0, c, s] as Vec3, [0, -s, c] as Vec3] as const;
    const [x, y, z] = axis.map((a, i) => mul(a, (size[i] ?? 0) * 0.5)) as [Vec3, Vec3, Vec3];
    for (const [a, b, d] of [
      [x, y, z],
      [y, z, x],
      [z, x, y],
    ] as const)
      for (const k of [-1, 1]) {
        const out = mul(a, k),
          p = add(centre, out);
        this.sheet(out, sub(sub(p, b), d), add(sub(p, d), b), add(add(p, b), d), add(sub(p, b), d));
      }
  }
  /** @param a - Axial origin. @param b - Other end. @param r - Radius at a.
   * @param q - Radius at b. @param count - Segments. @param caps - Close both ends unless hidden by mating parts.
   * Parallel rings around the actual segment rather than a rotated axis-aligned cylinder. */
  tube(a: Vec3, b: Vec3, r: number, q = r, count = this.n(14, 9, 6), caps = true) {
    const n = unit(sub(b, a)),
      u = unit(cross(n, Math.abs(n[1]) < 0.86 ? up : front)),
      v = cross(n, u);
    const radial = (i: number) =>
      add(mul(u, Math.cos((tau * i) / count)), mul(v, Math.sin((tau * i) / count)));
    const tangent = mul(n, (r - q) / Math.hypot(...sub(b, a)));
    for (let i = 0; i < count; i++) {
      const d = radial(i),
        e = radial((i + 1) % count),
        p = add(a, mul(d, r)),
        s = add(a, mul(e, r)),
        t = add(b, mul(e, q)),
        h = add(b, mul(d, q));
      this.sheet(d, p, s, t, h, (corner) => add(corner === p || corner === h ? d : e, tangent));
      if (caps) {
        this.sheet(mul(n, -1), a, p, s);
        this.sheet(n, b, t, h);
      }
    }
  }
  /** @param centre - Hub centre. @param u - First tangent unit vector. @param v - Second tangent unit vector.
   * @param outer - Outer radius. @param inner - Optional bore. @param count - Number of facets.
   * @param start - First angular station. @param arc - Signed sweep. A bore is actual empty space, not a painted disk. */
  ring(
    centre: Vec3,
    u: Vec3,
    v: Vec3,
    outer: number,
    inner = 0,
    count = this.n(28, 16, 8),
    start = 0,
    arc = tau,
  ) {
    const out = cross(u, v);
    const edge = (i: number, r: number) =>
      add(
        centre,
        add(
          mul(u, r * Math.cos(start + (arc * i) / count)),
          mul(v, r * Math.sin(start + (arc * i) / count)),
        ),
      );
    for (let i = 0; i < count; i++) {
      if (inner > 0)
        this.sheet(out, edge(i, outer), edge(i + 1, outer), edge(i + 1, inner), edge(i, inner));
      else this.sheet(out, centre, edge(i, outer), edge(i + 1, outer));
    }
  }
}
/** @param p - Assignment. @param lod - Exact requested level only. @param pieces - The shared construction drawing.
 * @param signal - Optional worker cancellation fence. @returns Right-sized transferable buffers by finish. */
export function fabricate(
  p: Eta2Controls,
  lod: number,
  pieces: readonly Piece[],
  signal?: AbortSignal,
) {
  return new Metal("capsule", p, lod, p.length / 5.47).build((s) => {
    for (const part of pieces) {
      signal?.throwIfAborted();
      s.emit(part);
    }
  });
}
