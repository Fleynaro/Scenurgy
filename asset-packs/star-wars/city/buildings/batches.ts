import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { parseLocalId } from "@scenurgy/contracts";
import type { Finish, Stock } from "./stock";
type Span = NonNullable<GalleryMesh["surfaces"]>[number];
export type Point = readonly [number, number, number];
export type Cut = readonly [number, number];
/** Append-only draw in the district frame. A surface is a coherent
 * architectural element, not a loose triangle and not a whole district. */
export class Draw {
  private readonly p: number[] = [];
  private readonly uv: number[] = [];
  private readonly n: number[] = [];
  private readonly i: number[] = [];
  private readonly surfaces: Span[] = [];
  private first = 0;
  private owner = "";
  /** @param kind - Finish shared across unrelated occurrences. */
  constructor(private readonly kind: Finish) {}
  /** Flush one owner when changing to the next semantic feature.
   * @param part - Complete location and feature address, or empty at seal. */
  public select(part: string) {
    if (part === this.owner) return;
    if (this.i.length > this.first) {
      this.surfaces.push({
        firstIndex: this.first,
        indexCount: this.i.length - this.first,
        slot: parseLocalId(this.owner + "." + this.kind, ""),
        part: this.owner,
      });
    }
    this.first = this.i.length;
    this.owner = part;
  }
  /** Quads duplicate only sharp-edge vertices. The shared diagonal uses
   * one facade normal; wall wrappings need exact per-facet texture charts.
   * @param a - First corner. @param b - Second corner. @param c - Third corner.
   * @param d - Optional fourth corner on the same side.
   * @param chart - Corresponding metric UV pairs; cap triangles omit this. */
  public face(a: Point, b: Point, c: Point, d?: Point, chart?: readonly number[]) {
    const j = this.p.length / 3;
    const ux = b[0] - a[0],
      uy = b[1] - a[1],
      uz = b[2] - a[2],
      vx = c[0] - a[0],
      vy = c[1] - a[1],
      vz = c[2] - a[2];
    const nx = uy * vz - uz * vy,
      ny = uz * vx - ux * vz,
      nz = ux * vy - uy * vx;
    const s = Math.hypot(nx, ny, nz);
    if (s < 1e-9) throw new RangeError("Collapsed face: " + this.owner);
    for (const p of d ? [a, b, c, d] : [a, b, c]) {
      this.p.push(...p);
      this.n.push(nx / s, ny / s, nz / s);
      if (!chart) this.uv.push(p[0] / 54, p[2] / 54);
    }
    if (chart) this.uv.push(...chart);
    this.i.push(j, j + 1, j + 2);
    if (d) this.i.push(j, j + 2, j + 3);
  }
  /** @param props - Appearance unrelated to the survey and clock.
   * @returns Transferable arrays with stable per-owner ranges. */
  public seal(props: Stock): GalleryMesh {
    this.select("");
    const { tile, ...paint } = props;
    return {
      ...paint,
      part: "skyline." + this.kind,
      positions: Float32Array.from(this.p),
      normals: Float32Array.from(this.n),
      indices: this.p.length > 65535 * 3 ? Uint32Array.from(this.i) : Uint16Array.from(this.i),
      surfaces: this.surfaces,
      frontFacesOnly: true,
      ...(tile && { surfaceMap: { ...tile, uv: Float32Array.from(this.uv) } }),
    };
  }
}
/** Group construction by coating, keeping an exact index-to-feature map. */
export class Skyline {
  private readonly draws = new Map<Finish, Draw>();
  /** @param part - Explicit hierarchical location. @param kind - Stock ID. */
  public draw(part: string, kind: Finish): Draw {
    let d = this.draws.get(kind);
    if (!d) {
      d = new Draw(kind);
      this.draws.set(kind, d);
    }
    d.select(part);
    return d;
  }
  /** @param materials - Stocks for the entire group.
   * @returns A bounded number of draws, independent of the number of parts. */
  public meshes(materials: Record<Finish, Stock>) {
    return [...this.draws].map(([finish, draw]) => draw.seal(materials[finish]));
  }
}
