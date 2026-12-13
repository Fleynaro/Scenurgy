import type { GeometryBatch, SurfaceRange } from "@scenurgy/asset-sdk";
import { parseLocalId } from "@scenurgy/contracts";
import type { Vec3 } from "@scenurgy/contracts";
import type { Finish } from "./identity";
import type { Section, Skin } from "./layout";
import { layout, proportions } from "./layout";
import type { NabooN1Controls } from "./parameters";

/** User code passes just the one desired resolution. */
export type N1Level = 0 | 1 | 2;
/** @param key - Stable physical owner. @returns A slot key independent of its current tint. */
export const slotId = (key: string) => parseLocalId(key + ".skin", "");
/** A transformed ellipse in the shared metre frame. Wing sweep and hull camber
 * live in the station data rather than a second, easy-to-desynchronise path.
 * @param s - Surface orientation and origin. @param section - Ring data.
 * @param c - Unit-circle cosine. @param t - Unit-circle sine. @returns An unscaled point.
 */
function point(s: Skin, [z, x, y, shift = 0]: Section, c: number, t: number): Vec3 {
  const [a, b, d] = s.at;
  switch (s.axis) {
    case "z":
      return [a + x * c, b + shift + y * t, d + z];
    case "y":
      return [a + x * c, b + z, d - y * t];
    case "x":
      return [a + z, b + y * t, d + shift - x * c];
    case "-x":
      return [a - z, b + y * t, d + shift - x * c];
  }
}
/** @param a - Next section. @param b - Previous one. @returns Their chord. */
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
/** @param a - Tangent around the ellipse. @param b - Increasing station tangent.
 * @param sign - Mirror compensation, -1 only on the port wing.
 * @returns A smooth, unit, outward normal. All ring radii and axial advances
 * are strictly positive at admission, so neither tangent can vanish or coincide.
 */
function outward(a: Vec3, b: Vec3, sign: number): Vec3 {
  const x = a[1] * b[2] - a[2] * b[1],
    y = a[2] * b[0] - a[0] * b[2],
    z = a[0] * b[1] - a[1] * b[0];
  const k = sign / Math.hypot(x, y, z);
  return [x * k, y * k, z * k];
}
/** Group by finish, never by occurrence. A two-pass allocation keeps the geometry
 * transferable with no over-sized backing stores or per-feature draw calls. */
class Batch {
  private readonly positions: Float32Array;
  private readonly normals: Float32Array;
  private readonly indices: Uint16Array;
  private readonly surfaces: SurfaceRange[] = [];
  private vertices = 0;
  private count = 0;
  /** @param vertices - Exact number of vertex tuples. @param triangles - Exact triangle count.
   * @param scale - Overall uniform length factor. 16-bit indices cover the bounded profiles. */
  constructor(
    vertices: number,
    triangles: number,
    private readonly scale: number,
  ) {
    if (vertices > 65535) throw new RangeError("N-1 batch exceeded 16-bit capacity");
    this.positions = new Float32Array(vertices * 3);
    this.normals = new Float32Array(vertices * 3);
    this.indices = new Uint16Array(triangles * 3);
  }
  /** @param v - Position before scaling. @param n - Unit normal. @returns Its local index. */
  private vertex(v: Vec3, n: Vec3) {
    const index = this.vertices++;
    for (const axis of [0, 1, 2] as const) this.positions[index * 3 + axis] = v[axis] * this.scale;
    this.normals.set(n, index * 3);
    return index;
  }
  /** @param a - First index. @param b - Second index. @param c - Third index.
   * @param flip - Reflection, or the negative end of a flat cap.
   */
  private face(a: number, b: number, c: number, flip: boolean) {
    this.indices[this.count++] = a;
    this.indices[this.count++] = flip ? c : b;
    this.indices[this.count++] = flip ? b : c;
  }
  /** @param s - Visual and semantic owner. @param n - Segments around its arc.
   * Ellipse samples are shared by both adjacent triangles and the next ring.
   * The duplicate seam column is present only on open arcs. */
  public append(s: Skin, n: number) {
    const firstIndex = this.count,
      base = this.vertices,
      flip = s.axis === "-x";
    const [a, b] = s.arc ?? [0, Math.PI * 2],
      columns = s.arc ? n + 1 : n;
    const angles = Array.from({ length: columns }, (_, i) => {
      const theta = a + ((b - a) * i) / n;
      return [Math.cos(theta), Math.sin(theta)] as const;
    });
    for (const [row, section] of s.profile.entries()) {
      const prev = s.profile[row - 1] ?? section,
        next = s.profile[row + 1] ?? section;
      const centre = point(s, section, 0, 0);
      for (const [j, [c, t]] of angles.entries()) {
        // Rotate (cos,sin) by +90 degrees in parameter space to differentiate
        // the ellipse. The translation cancels when subtracting its centre.
        const tangent = sub(point(s, section, -t, c), centre);
        const along = sub(point(s, next, c, t), point(s, prev, c, t));
        this.vertex(point(s, section, c, t), outward(tangent, along, flip ? -1 : 1));
        if (row && j < n) {
          const i = base + (row - 1) * columns + j,
            k = base + (row - 1) * columns + ((j + 1) % columns);
          this.face(i, k, i + columns, flip);
          this.face(k, k + columns, i + columns, flip);
        }
      }
    }
    // Caps split vertices from the side wall to retain a sharp, planar edge.
    // Interfaces between adjacent finishes share rings but have no hidden lids.
    for (const start of [true, false]) {
      if (s.caps !== "both" && s.caps !== (start ? "start" : "end")) continue;
      const section = s.profile[start ? 0 : s.profile.length - 1];
      if (!section || s.arc) throw new RangeError("Cannot cap an incomplete profile");
      const h = start ? -1 : 1;
      const normal: Vec3 = s.axis === "y" ? [0, h, 0] : [0, 0, h];
      const middle = this.vertex(point(s, section, 0, 0), normal);
      for (const [j, [c, t]] of angles.entries()) {
        this.vertex(point(s, section, c, t), normal);
        this.face(middle, middle + 1 + j, middle + 1 + ((j + 1) % n), start);
      }
    }
    this.surfaces.push({ slot: slotId(s.name), firstIndex, indexCount: this.count - firstIndex });
  }

  /** @param strength - Depth of satin fluting from 0 to 1.
   * @param level - Omit the narrow second harmonic below its angular Nyquist rate.
   * @returns Per-vertex linear RGB attenuation. A coordinate on the local sheet
   * addresses the same brushed stripe at successive Z stations. This stays
   * attached to the metal; view-dependent reflections still come from the
   * host's clear coat. The undercoat is slightly cooler in the faint grooves.
   */
  private fluting(strength: number, level: N1Level) {
    const rgba = new Float32Array(this.vertices * 4);
    for (let i = 0; i < this.vertices; i++) {
      // A small shear follows the tapered panels; never key to world position.
      const phase = 7.2 * (this.positions[3 * i] ?? 0) + 0.41 * (this.positions[3 * i + 2] ?? 0);
      const broad = 0.5 + 0.5 * Math.cos(phase + 0.4);
      const fine = level === 0 ? 0.5 + 0.5 * Math.cos(2.25 * phase - 0.72) : 0.5;
      const groove = strength * (0.12 * broad * broad + 0.06 * fine * fine);
      rgba[4 * i] = 1 - groove;
      rgba[4 * i + 1] = 1 - 0.96 * groove;
      rgba[4 * i + 2] = 1 - 0.91 * groove;
      rgba[4 * i + 3] = 1;
    }
    return rgba;
  }
  /** @param paint - Stable channel. @param brushing - Brushed finish strength.
   * @param level - Detail selection. @returns Exact-length, local, CPU-owned buffers. */
  public finish(paint: Finish, brushing: number, level: N1Level): GeometryBatch {
    if (this.count !== this.indices.length || this.vertices * 3 !== this.positions.length)
      throw new Error("N-1 allocation diverged from emission");
    return {
      id: parseLocalId(paint, ""),
      positions: this.positions,
      normals: this.normals,
      indices: this.indices,
      ...(brushing > 0 && (paint === "silver" || paint === "glass")
        ? { colors: this.fluting(brushing, level) }
        : {}),
      mapping: { kind: "triplanar", metresPerUnit: 1 },
      surfaces: this.surfaces,
    };
  }
}
/** @param p - Resolved assignments. @param level - Actual requested LOD.
 * @param signal - Optional worker fence. @returns Batches in first-appearance order.
 */
export function geometry(
  p: NabooN1Controls,
  level: N1Level,
  signal?: AbortSignal,
): GeometryBatch[] {
  return lofts(p, level, layout(p), signal);
}
/** The same wing, prow, tail and drive lofts also fit the inspection edition.
 * @param p - Admitted airframe controls. @param level - Current resolution.
 * @param skins - Only the surfaces actually installed in this edition.
 * @param signal - Worker fence. @returns Batches with the original optical range keys. */
export function lofts(
  p: NabooN1Controls,
  level: N1Level,
  skins: readonly Skin[],
  signal?: AbortSignal,
): GeometryBatch[] {
  const groups = new Map<Finish, { skin: Skin; n: number }[]>();
  const radial = ([40, 24, 12] as const)[level];
  for (const skin of skins) {
    if (level > (skin.last ?? 2)) continue;
    // All closed collars use the same multiple of four so adjacent rings
    // coincide and hit their true axis extrema, even at the coarsest LOD.
    const arc = skin.arc;
    const n = arc ? Math.max(2, Math.ceil((radial * (arc[1] - arc[0])) / (Math.PI * 2))) : radial;
    const group = groups.get(skin.finish) ?? [];
    group.push({ skin, n });
    groups.set(skin.finish, group);
  }
  const { scale } = proportions(p);
  return Array.from(groups, ([paint, group]) => {
    signal?.throwIfAborted();
    let vertices = 0,
      triangles = 0;
    for (const { skin, n } of group) {
      const caps = skin.caps === "both" ? 2 : skin.caps ? 1 : 0;
      vertices += skin.profile.length * (n + (skin.arc ? 1 : 0)) + caps * (n + 1);
      triangles += n * (2 * (skin.profile.length - 1) + caps);
    }
    const writer = new Batch(vertices, triangles, scale);
    for (const { skin, n } of group) writer.append(skin, n);
    return writer.finish(paint, p.brushing / 100, level);
  });
}
