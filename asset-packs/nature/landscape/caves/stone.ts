import { parseLocalId } from "@scenurgy/contracts";
import type { Vec3 } from "@scenurgy/contracts";
import type { GeometryBatch, SurfaceRange } from "@scenurgy/asset-sdk";
import { signedNoise } from "../../terrain/relief";

/** Indexed CPU surface with an explicit per-vertex linear albedo multiplier. */
export interface CaveGeometry extends GeometryBatch {
  /** Local indexed triangles; roof, floor, approach and end cap share one draw. */
  readonly indices: Uint16Array;
  /** Tight linear RGBA stream. */ readonly colors: Float32Array;
}
/** Stable slots divide the exposed cut and the unlit interior, not a visual colour test. */
export const caveParts = ["approach", "arch", "vault", "floor", "endwall"] as const;
type Part = (typeof caveParts)[number];

/** Collect face normals and primitive ranges. Weld within each slot for smooth
 * shading; adjacent slots keep a sharp material break at identical XYZ positions. */
export class StoneMesh {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly colors: number[] = [];
  private readonly indices: number[] = [];
  private readonly ranges: SurfaceRange[] = [];
  private readonly weld = new Map<string, number>();
  /** @param seed - Cosmetic stream word shared across all tessellations.
   * @param rim - Original bank samples at shared XYZ points, not newly assigned cliff colors. */
  public constructor(
    private readonly seed: number,
    private readonly rim: ReadonlyMap<Vec3, Vec3>,
  ) {}
  /** @param part - Semantic slot. @param draw - Emits a nonempty contiguous index range. */
  public section(part: Part, draw: () => void): void {
    this.weld.clear();
    const firstIndex = this.indices.length;
    draw();
    const indexCount = this.indices.length - firstIndex;
    if (!indexCount) throw Error("Empty stone interval");
    this.ranges.push({ slot: parseLocalId(part, "/surface"), firstIndex, indexCount });
  }
  /** @param pos - XYZ metres. @returns Existing or new per-part vertex index. */
  private corner(pos: Vec3): number {
    const [x, y, z] = pos,
      key = pos.map(Math.fround).join("/");
    const old = this.weld.get(key);
    if (old !== undefined) return old;
    const i = this.positions.length / 3;
    this.weld.set(key, i);
    this.positions.push(x, y, z);
    this.normals.push(0, 0, 0);
    const stratum = 0.8 + 0.2 * signedNoise(this.seed, 15, x + z, y * 4, 4);
    // Ochre scree in daylight; the adjoining limestone grades to a cooler,
    // darker value as the canyon roof shelters the rock from indirect sky.
    const cover = [1, 0.76, 0.31, 0.39, 0.18][this.ranges.length] ?? 1;
    const k = cover * stratum;
    const lip = this.rim.get(pos);
    if (lip) this.colors.push(...lip, 1);
    else this.colors.push(0.28 * k, 0.237 * k, 0.196 * k, 1);
    return i;
  }
  /** @param a - First vertex. @param b - Second. @param c - Third.
   * @returns Nothing. Unit face weights prevent coarse rim triangles dominating a fine lip. */
  public triangle(a: Vec3, b: Vec3, c: Vec3): void {
    if (a === b || a === c || b === c) return;
    const ux = b[0] - a[0],
      uy = b[1] - a[1],
      uz = b[2] - a[2];
    const vx = c[0] - a[0],
      vy = c[1] - a[1],
      vz = c[2] - a[2];
    const x = uy * vz - uz * vy,
      y = uz * vx - ux * vz,
      z = ux * vy - uy * vx;
    const l = Math.hypot(x, y, z);
    if (!(l > 1e-6)) throw Error("Degenerate cave face");
    for (const p of [a, b, c]) {
      const i = this.corner(p);
      this.indices.push(i);
      this.normals[3 * i] = Number(this.normals[3 * i]) + x / l;
      this.normals[3 * i + 1] = Number(this.normals[3 * i + 1]) + y / l;
      this.normals[3 * i + 2] = Number(this.normals[3 * i + 2]) + z / l;
    }
  }
  /** @returns Tight right-handed streams and a complete stable part partition. */
  public finish(): CaveGeometry {
    for (let i = 0; i < this.normals.length; i += 3) {
      const d = Math.hypot(
        Number(this.normals[i]),
        Number(this.normals[i + 1]),
        Number(this.normals[i + 2]),
      );
      if (!(d > 1e-6)) throw Error("Singular cave normal");
      for (let k = i; k < i + 3; k++) this.normals[k] = Number(this.normals[k]) / d;
    }
    return {
      id: parseLocalId("excavation", "/geometry"),
      mapping: { kind: "triplanar", metresPerUnit: 1 },
      surfaces: this.ranges,
      positions: new Float32Array(this.positions),
      normals: new Float32Array(this.normals),
      colors: new Float32Array(this.colors),
      indices: new Uint16Array(this.indices),
    };
  }
}
