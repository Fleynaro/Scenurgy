import { parseLocalId } from "@scenurgy/contracts";
import type { GeometryBatch } from "@scenurgy/asset-sdk";

/** Pinned geometry, winding, dimensions and part/slot names for the coarse evergreen. */
export const treePrototypeVersion = "nature:coarse-evergreen/v1";
const sides = 8;
type Point = readonly [number, number, number];

/** Normalized trunk and crown are drawn with separate horizontal scales but share one height and yaw. */
export interface CoarseTreePrototype {
  readonly trunk: GeometryBatch;
  readonly crown: GeometryBatch;
}

/** Small flat-shaded facet emitter. Each face has its own normal, so averaging across a bough
 * or bark silhouette cannot hide the crisp edge at this explicitly low detail level. */
class Facets {
  private readonly xyz: number[] = [];
  private readonly directions: number[] = [];

  /** @param a - First vertex. @param b - Second vertex. @param c - Third vertex; winding is outward CCW. */
  public triangle(a: Point, b: Point, c: Point): void {
    const ux = b[0] - a[0],
      uy = b[1] - a[1],
      uz = b[2] - a[2],
      vx = c[0] - a[0],
      vy = c[1] - a[1],
      vz = c[2] - a[2];
    const nx = uy * vz - uz * vy,
      ny = uz * vx - ux * vz,
      nz = ux * vy - uy * vx,
      length = Math.hypot(nx, ny, nz);
    if (length === 0) throw new Error("Degenerate evergreen prototype facet");
    this.xyz.push(...a, ...b, ...c);
    for (let k = 0; k < 3; k++) this.directions.push(nx / length, ny / length, nz / length);
  }

  /** @param slot - Stable source/appearance role, unrelated to the tile or instance order.
   * @returns Fresh transferable geometry in a normalized, right-handed tree frame (Y up).
   */
  public finish(slot: "bark" | "needles"): GeometryBatch {
    const count = this.xyz.length / 3;
    return {
      id: parseLocalId(slot === "bark" ? "trunk" : "crown", "/geometry"),
      positions: Float32Array.from(this.xyz),
      normals: Float32Array.from(this.directions),
      indices: Uint16Array.from({ length: count }, (_, i) => i),
      mapping: { kind: "triplanar", metresPerUnit: 1 },
      surfaces: [{ firstIndex: 0, indexCount: count, slot: parseLocalId(slot, "/surface") }],
    };
  }
}

/** @param i - Sector. @param angle - Rotation around the trunk. @param r - Horizontal radius.
 * @param y - Normalized height. @returns Ring vertex; modulo closes the ring bit-identically.
 */
function polar(i: number, angle: number, r: number, y: number): Point {
  const theta = (i % sides) * ((2 * Math.PI) / sides) + angle;
  return [Math.cos(theta) * r, y, Math.sin(theta) * r];
}

/** Build one reusable trunk and one three-whorl crown; the number of vertices is independent
 * of the site's density, seed and candidate count. This is coarse display geometry, not a tree asset
 * with promised branches, physics or optical semantics.
 * @returns Two small closed indexed triangle batches: 32 bark and 96 needle triangles.
 */
export function buildCoarseTreePrototype(): CoarseTreePrototype {
  const bark = new Facets(),
    needles = new Facets();
  for (let i = 0; i < sides; i++) {
    const a = polar(i, 0, 1, 0),
      b = polar(i + 1, 0, 1, 0),
      c = polar(i, 0, 0.48, 0.7),
      d = polar(i + 1, 0, 0.48, 0.7);
    bark.triangle(a, c, b);
    bark.triangle(b, c, d);
    bark.triangle([0, 0, 0], a, b);
    bark.triangle([0, 0.7, 0], d, c);
  }
  const whorls = [
    { base: 0.2, top: 0.69, radius: 1, rotation: 0 },
    { base: 0.39, top: 0.86, radius: 0.79, rotation: 0.3 },
    { base: 0.59, top: 1, radius: 0.55, rotation: 0.1 },
  ];
  for (const w of whorls) {
    // Alternating drooping tips and shorter, lifted gaps keep the silhouette irregular without
    // alpha-tested foliage cards, textures or a separate draw per branch.
    const rim = (j: number) =>
      polar(j, w.rotation, w.radius * (j % 2 === 0 ? 1 : 0.8), w.base + (j % 2 === 0 ? 0 : 0.045));
    const mid = (j: number) =>
      polar(j, w.rotation + 0.1, w.radius * 0.68, w.base + (w.top - w.base) * 0.36);
    for (let i = 0; i < sides; i++) {
      const a = rim(i),
        b = rim(i + 1),
        c = mid(i),
        d = mid(i + 1);
      needles.triangle([0, w.base + 0.065, 0], a, b);
      needles.triangle(a, c, b);
      needles.triangle(b, c, d);
      needles.triangle(c, [0, w.top, 0], d);
    }
  }
  return { trunk: bark.finish("bark"), crown: needles.finish("needles") };
}
