import type { GeometryBatch, SurfaceRange } from "@scenurgy/asset-sdk";
import { parseLocalId } from "@scenurgy/contracts";
import type { Vec3 } from "@scenurgy/contracts";

/** An oriented ring around the limb's axis. The first angle maps to the
 * local outer face, the second quarter-turn to its upper or positive-Z face. */
export type CrossSection = (cos: number, sin: number, ray: number) => Vec3;

/** One indexed, opaque stock batch shared by every instance of a species.
 * Construct watertight lobes rather than coincident transparent cards: a
 * viewer approaching from below can actually hit the underside of a frond. */
export class CanopyMesh {
  private readonly xyz: number[] = [];
  private readonly normals: number[] = [];
  private readonly colors: number[] = [];
  private readonly indices: number[] = [];
  private readonly surfaces: SurfaceRange[] = [];

  /** @param p - Position in local metres. @param rgb - Linear base reflectance.
   * @param shade - Cavity and tip modulation. @returns Private vertex index. */
  private point(p: Vec3, rgb: Vec3, shade: number): number {
    this.xyz.push(...p);
    this.normals.push(0, 0, 0);
    this.colors.push(rgb[0] * shade, rgb[1] * shade, rgb[2] * shade, 1);
    return this.xyz.length / 3 - 1;
  }

  /** @param a - First point. @param b - Second point. @param c - Third point.
   * Each incident facet contributes one outward unit vector. Area weighting
   * would drown the small folds at the ends of long, narrow palm leaves. */
  private face(a: number, b: number, c: number): void {
    const diff = (from: number, to: number, axis: number) =>
      Number(this.xyz[to * 3 + axis]) - Number(this.xyz[from * 3 + axis]);
    const u = diff(a, b, 0),
      v = diff(a, b, 1),
      w = diff(a, b, 2);
    const p = diff(a, c, 0),
      q = diff(a, c, 1),
      r = diff(a, c, 2);
    const x = v * r - w * q,
      y = w * p - u * r,
      z = u * q - v * p;
    const length = Math.hypot(x, y, z);
    if (!(length > 1e-10)) throw Error("Empty tree surface");
    for (const k of [a, b, c]) {
      const n = 3 * k;
      this.normals[n] = Number(this.normals[n]) + x / length;
      this.normals[n + 1] = Number(this.normals[n + 1]) + y / length;
      this.normals[n + 2] = Number(this.normals[n + 2]) + z / length;
    }
    this.indices.push(a, b, c);
  }

  /** @param slot - Physical surface and parent part in the SDK construction.
   * @param rgb - Linear diffuse base. @param rays - Sector count.
   * @param a - Closed stem or branch base. @param b - Leader or tip.
   * @param rings - Ordered intermediate cross-sections. @param upright - True
   * for a trunk or an upright mass whose occlusion increases towards its base.
   * Emits exactly 2 × rays × rings.length triangles. Caps share their ring;
   * independent limbs intersect inside their parent rather than only touching. */
  shell(
    slot: string,
    rgb: Vec3,
    rays: number,
    a: Vec3,
    b: Vec3,
    rings: readonly CrossSection[],
    upright = false,
  ): void {
    const firstIndex = this.indices.length;
    const start = this.point(a, rgb, 0.56),
      end = this.point(b, rgb, 1.17);
    let prior = 0;
    for (const [j, f] of rings.entries()) {
      const current = this.xyz.length / 3;
      for (let i = 0; i < rays; i++) {
        const t = (i * 2 * Math.PI) / rays,
          c = Math.cos(t),
          s = Math.sin(t);
        const exposure = 0.77 + (0.32 * (j + 0.5)) / rings.length + (upright ? 0.08 * c : 0.27 * s);
        this.point(f(c, s, i), rgb, exposure * (0.92 + 0.08 * Math.cos(i * 3.8 + j * 1.7)));
      }
      for (let i = 0; i < rays; i++) {
        const next = (i + 1) % rays;
        if (!j) this.face(start, current + i, current + next);
        else {
          this.face(prior + i, current + i, prior + next);
          this.face(prior + next, current + i, current + next);
        }
        if (j + 1 === rings.length) this.face(current + i, end, current + next);
      }
      prior = current;
    }
    this.surfaces.push({
      slot: parseLocalId(slot, "/slot"),
      firstIndex,
      indexCount: this.indices.length - firstIndex,
    });
  }

  /** @returns Transfer-tight, independently owned arrays. No vertex can be
   * shared accidentally across bark, foliage or two different named limbs. */
  finish(): GeometryBatch {
    for (let k = 0; k < this.normals.length; k += 3) {
      const length = Math.hypot(
        Number(this.normals[k]),
        Number(this.normals[k + 1]),
        Number(this.normals[k + 2]),
      );
      if (!(length > 0)) throw Error("Ambiguous tree normals");
      for (let j = 0; j < 3; j++) this.normals[k + j] = Number(this.normals[k + j]) / length;
    }
    return {
      id: parseLocalId("canopy", "/id"),
      mapping: { kind: "triplanar", metresPerUnit: 1 },
      positions: Float32Array.from(this.xyz),
      normals: Float32Array.from(this.normals),
      colors: Float32Array.from(this.colors),
      indices: Uint16Array.from(this.indices),
      surfaces: this.surfaces,
    };
  }
}
