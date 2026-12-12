import type { GeometryBatch, SurfaceRange } from "@scenurgy/asset-sdk";
import { parseLocalId } from "@scenurgy/contracts";
import type { Vec3 } from "@scenurgy/contracts";
import type { Finish, RoyalRole } from "./identity";
import type { RoyalControls } from "./parameters";

/** Parametric patch: u runs around a circumference or across a face, v along it.
 * The outside is always the positive cross product dP/du × dP/dv. */
type Patch = (u: number, v: number) => Vec3;
/** Shared descriptor for construction and meshing. Positions are in the
 * 76 m drawing's asset coordinates; only the serializer makes them relative. */
export interface Feature {
  /** Stable path in the local assembly, independent of buffer sort order. */
  readonly name: string;
  /** Semantic type, e.g. 'pane' shared by many separately pickable windows. */
  readonly role: RoyalRole;
  /** Earlier entry in the hierarchy; the principal shell alone has no parent. */
  readonly parent?: string;
  /** Reference anchor in unscaled metres. */
  readonly centre: Vec3;
  /** All patches for this occurrence have the same optical/material role. */
  readonly finish: Finish;
  /** Last level retaining the physical surface. Omitted means all levels. */
  readonly through?: 0 | 1;
  /** Realize only after LOD filtering. Construction never invokes this callback. */
  readonly draw: (skin: Skin) => void;
}
export type Add = (feature: Feature) => void;
/** @param name - Local semantic address. @returns Its single finish slot. */
export const slot = (name: string) => parseLocalId(name + ".coat", "");
/** @param a - End. @param b - Start. @returns Directed chord between samples. */
const minus = ([x, y, z]: Vec3, [a, b, c]: Vec3): Vec3 => [x - a, y - b, z - c];
/** @param a - First tangent. @param b - Second tangent. @returns Right-handed surface normal.
 * A zero area is an invalid drawing, not a reason to substitute an arbitrary up vector. */
function normal([x, y, z]: Vec3, [a, b, c]: Vec3): Vec3 {
  const i = y * c - z * b,
    j = z * a - x * c,
    k = x * b - y * a,
    d = Math.hypot(i, j, k);
  if (!(d > 0)) throw new RangeError("Singular Nubian patch");
  return [i / d, j / d, k / d];
}
/** @param t - Fraction along an interval. @param a - Start. @param b - End.
 * @returns Linear interpolation, exact at each end of a closed join. */
export const mix = (t: number, a: number, b: number) => a * (1 - t) + b * t;

/** Indexed patch writer for a *single* finish. Ownership lives in ranges so
 * adding a window, a collar or a landing shoe does not add a GPU draw call. */
export class Skin {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly indices: number[] = [];
  private readonly surfaces: SurfaceRange[] = [];
  /** @param level - One requested level. @param scale - Uniform reference-to-asset scale. */
  constructor(
    private readonly level: number,
    private readonly scale: number,
  ) {}
  /** @param fine - Near intervals. @param medium - Mid intervals. @param distant - Far intervals.
   * @returns A sampling count, never a request to decimate an already generated fine mesh. */
  steps(fine: number, medium: number, distant: number) {
    return this.level === 0 ? fine : this.level === 1 ? medium : distant;
  }
  /** @param f - Renderable occurrence. @returns Nothing; appends a contiguous range. */
  emit(f: Feature) {
    const firstIndex = this.indices.length;
    f.draw(this);
    this.surfaces.push({
      slot: slot(f.name),
      firstIndex,
      indexCount: this.indices.length - firstIndex,
    });
  }
  /** @param p - Point in reference space. @param n - Already normalized normal.
   * @returns Vertex index in this finish. Uniform length scaling cannot rotate n. */
  private vertex([x, y, z]: Vec3, n: Vec3) {
    this.normals.push(...n);
    this.positions.push(this.scale * x, this.scale * y, this.scale * z);
    return this.positions.length / 3 - 1;
  }
  /** @param nu - Number of horizontal spans. @param nv - Number of longitudinal spans.
   * @param point - Oriented surface generator. @param wrap - Periodic around u (no duplicate seam).
   * @returns Nothing. Derivatives use a 1/10000 patch secant rather than adjacent triangles:
   * highlights then follow the same surface on every level, despite asymmetric triangle fans.
   * At hard patch boundaries the one-sided derivative preserves deliberate creases. */
  grid(nu: number, nv: number, point: Patch, wrap = false) {
    const start = this.positions.length / 3,
      stride = wrap ? nu : nu + 1,
      h = 0.0001;
    for (let j = 0; j <= nv; j++)
      for (let i = 0; i < stride; i++) {
        const u = i / nu,
          v = j / nv;
        const a = minus(
          point(wrap ? u + h : Math.min(u + h, 1), v),
          point(wrap ? u - h : Math.max(0, u - h), v),
        );
        const b = minus(point(u, Math.min(v + h, 1)), point(u, Math.max(0, v - h)));
        this.vertex(point(u, v), normal(a, b));
        if (j < nv && i < nu) {
          const left = start + j * stride + i,
            right = start + j * stride + ((i + 1) % stride);
          this.indices.push(left, right, left + stride, right, right + stride, left + stride);
        }
      }
  }
  /** @param count - Rim sample count matching the adjacent patch. @param centre - Centre of a planar disc.
   * @param rim - Perimeter traversed counterclockwise from outside. @returns Nothing.
   * A true triangle fan has one pole instead of a degenerate ring of identical positions. */
  disc(count: number, centre: Vec3, rim: (u: number) => Vec3) {
    const n = normal(minus(rim(0), centre), minus(rim(0.25), centre)),
      hub = this.vertex(centre, n);
    for (let i = 0; i < count; i++) {
      this.vertex(rim(i / count), n);
      this.indices.push(hub, hub + 1 + i, hub + 1 + ((i + 1) % count));
    }
  }
  /** @param from - Foot. @param to - Head. @param r0 - Foot radius. @param r1 - Head radius.
   * @param flat - Optional flattening along the horizontal X direction for skids.
   * @returns Nothing. Struts lie in XY. Rotating their in-plane perpendicular onto
   * the +Z axis gives an orthogonal pair whose cross product points up the strut. */
  leg(from: Vec3, to: Vec3, r0: number, r1: number, flat = 1) {
    const [dx, dy] = minus(to, from),
      d = Math.hypot(dx, dy),
      n = this.steps(16, 10, 6);
    const surface: Patch = (u, v) => {
      const a = 2 * Math.PI * u,
        r = mix(v, r0, r1),
        perp = r * Math.cos(a) * flat;
      return [
        mix(v, from[0], to[0]) - (perp * dy) / d,
        mix(v, from[1], to[1]) + (perp * dx) / d,
        from[2] + r * Math.sin(a),
      ];
    };
    this.grid(n, 1, surface, true);
    this.disc(n, from, (u) => surface(-u, 0));
    this.disc(n, to, (u) => surface(u, 1));
  }
  /** @param centre - Box origin. @param size - Full extents in reference metres.
   * @returns Nothing. Cycling XYZ keeps a right-handed basis on all six faces. */
  plate(centre: Vec3, size: Vec3) {
    for (const sign of [-1, 1])
      for (const axis of [0, 1, 2])
        this.grid(1, 1, (u, v) => {
          const a = sign / 2,
            b = (u - 0.5) * sign,
            c = v - 0.5;
          const [x, y, z] = axis === 0 ? [a, b, c] : axis === 1 ? [c, a, b] : [b, c, a];
          return [centre[0] + size[0] * x, centre[1] + size[1] * y, centre[2] + size[2] * z];
        });
  }
  /** @param p - Finish controls. @returns Linear vertex tints on the polished
   * skin only. The generic renderer has no hangar reflection probe. Use a
   * low-frequency *static* studio environment term, leaving the camera-
   * dependent specular lobes to PBR. Two light banks face the flanks at
   * slightly different inclinations. Their reflected patterns bend naturally
   * around a nose or a shoulder; they are not stripes in texture coordinates.
   * Fade this term when the director roughens the hull or requests a coarse LOD. */
  private sheen(p: RoyalControls) {
    const colours = new Float32Array((this.normals.length / 3) * 4);
    const strength = (p.polish / 100) * (1 - (0.6 * p.wear) / 100) * this.steps(1, 0.85, 0.52);
    for (let i = 0, j = 0; i < this.normals.length; i += 3, j += 4) {
      const nx = this.normals[i] ?? 0,
        ny = this.normals[i + 1] ?? 0,
        nz = this.normals[i + 2] ?? 0;
      const axis = Math.abs(nx + 0.24 * nz);
      // Broad dark horizon broken by two bright, soft overhead cards.
      const card =
        Math.exp(-(((axis - 0.19) / 0.102) ** 2)) + 0.72 * Math.exp(-(((axis - 0.63) / 0.14) ** 2));
      const tint = 1 - strength * (0.4 - 0.36 * card + 0.08 * Math.max(0, -ny));
      colours[j] = tint;
      colours[j + 1] = tint;
      colours[j + 2] = tint;
      colours[j + 3] = 1;
    }
    return colours;
  }
  /** @param coat - Shared finish. @param p - Admitted controls. @returns Fresh transferable buffers for this draw. */
  batch(coat: Finish, p: RoyalControls): GeometryBatch {
    return {
      id: parseLocalId(coat, ""),
      positions: Float32Array.from(this.positions),
      normals: Float32Array.from(this.normals),
      indices: Uint16Array.from(this.indices),
      ...(coat === "silver" ? { colors: this.sheen(p) } : {}),
      mapping: { kind: "triplanar", metresPerUnit: 1 },
      surfaces: this.surfaces,
    };
  }
}
/** @param p - Admitted assignment. @param level - LOD selected by the provider or the owning hangar.
 * @param emit - Shared assembly drawing. @returns One batch per *used* finish. */
export function fabricate(
  p: RoyalControls,
  level: number,
  emit: (p: RoyalControls, add: Add) => void,
): GeometryBatch[] {
  const groups = new Map<Finish, Skin>();
  emit(p, (f) => {
    if ((f.through ?? 2) < level) return;
    let skin = groups.get(f.finish);
    if (!skin) {
      skin = new Skin(level, p.length / 76);
      groups.set(f.finish, skin);
    }
    skin.emit(f);
  });
  return Array.from(groups, ([coat, skin]) => skin.batch(coat, p));
}
