import type { GeometryBatch, SurfaceRange } from "@scenurgy/asset-sdk";
import { parseLocalId } from "@scenurgy/contracts";
import type { Vec3 } from "@scenurgy/contracts";

/** Counts during sizing, and cursors over exactly sized buffers during the write pass. */
interface Draw {
  /** Packed XYZ offset. */ floats: number;
  /** Next index offset. */ count: number;
  /** Shared allocation and exclusive stop offsets after prefix sums. */
  batch?: GeometryBatch;
  endIndex?: number;
  endFloat?: number;
}

/** Count first so only populated part/finish pairs allocate transferable buffers.
 * Drawing coordinates can use a uniform scale or a mirrored transverse stretch.
 */
export class Facets<P, Color extends string> {
  // Each finish is one draw. Grouping by owner inside it permits a single
  // buffer to describe many pickable instances with identical coatings.
  private readonly draws = new Map<Color, Map<string, Draw>>();

  /** Current semantic owner. Subclasses can switch this between faces. */
  protected owner: string;

  /** @param part - Stable part key. @param params - Complete design controls.
   * @param level - Requested LOD. @param scale - Metres per drawing unit.
   * @param xScale - Metres per transverse unit. @param side - Reflection sign.
   */
  public constructor(
    protected readonly part: string,
    public readonly params: P,
    public readonly level: number,
    private readonly scale: number,
    private readonly xScale = scale,
    private readonly side = 1,
  ) {
    this.owner = part;
  }

  /** @param emit - Pure local loft evaluated twice, without shared random state.
   * @returns A compact, transferable draw per used slot with 16-bit indices.
   */
  public build(emit: (plates: this) => void): GeometryBatch[] {
    emit(this);
    const result: GeometryBatch[] = [];
    for (const [paint, owners] of this.draws) {
      const surfaces: SurfaceRange[] = [];
      let floats = 0,
        indices = 0;
      for (const [owner, draw] of owners) {
        // Reserve adjacent slices in first-appearance order. The second
        // pass may revisit any owner without fragmenting its range.
        surfaces.push({
          firstIndex: indices,
          indexCount: draw.count,
          slot: parseLocalId(owner + "." + paint, ""),
        });
        draw.endFloat = floats + draw.floats;
        draw.endIndex = indices + draw.count;
        draw.floats = floats;
        draw.count = indices;
        floats = draw.endFloat;
        indices = draw.endIndex;
      }
      if (floats > 65535 * 3) throw new RangeError("Plating draw exceeds 16-bit vertex budget");
      const batch: GeometryBatch = {
        id: parseLocalId(this.part + "." + paint, ""),
        positions: new Float32Array(floats),
        normals: new Float32Array(floats),
        indices: new Uint16Array(indices),
        mapping: { kind: "triplanar", metresPerUnit: 8 },
        surfaces,
      };
      result.push(batch);
      for (const draw of owners.values()) draw.batch = batch;
    }
    this.owner = this.part;
    emit(this);
    for (const owners of this.draws.values())
      for (const draw of owners.values()) {
        if (draw.endIndex !== draw.count || draw.endFloat !== draw.floats)
          throw new Error("Plating sizing and fabrication disagree");
      }
    return result;
  }

  /** @param paint - Requested finish. @returns Draw key after optional LOD consolidation. */
  protected finish(paint: Color): Color {
    return paint;
  }

  /** Write one convex facet. The diagonal cross product gives an area-weighted normal
   * across both triangles of a gently twisted station strip. Apply anisotropic scale
   * before normalisation and invert winding on the mirrored half only.
   * @param paint - Surface role. @param exterior - A vector pointing out of the solid.
   * @param a - First corner. @param b - Adjacent corner. @param c - Opposite corner.
   * @param d - Last corner, omitted for a triangle.
   * @param smooth - True for a concentric skin. Offset or non-spherical arcs supply
   * an outward normal in drawing coordinates. Only the write pass evaluates it.
   */
  public face(
    paint: Color,
    exterior: Vec3,
    a: Vec3,
    b: Vec3,
    c: Vec3,
    d?: Vec3,
    smooth: boolean | ((v: Vec3) => Vec3) = false,
  ): void {
    paint = this.finish(paint);
    let owners = this.draws.get(paint);
    if (!owners) {
      owners = new Map();
      this.draws.set(paint, owners);
    }
    let draw = owners.get(this.owner);
    if (!draw) {
      draw = { floats: 0, count: 0 };
      owners.set(this.owner, draw);
    }
    const index = draw.count,
      start = draw.floats,
      first = start / 3;
    draw.count += d ? 6 : 3;
    draw.floats += d ? 12 : 9;
    if (!draw.batch) return;
    const { positions, normals, indices } = draw.batch;
    const u = d ?? a;
    const ax = b[0] - u[0],
      ay = b[1] - u[1],
      az = b[2] - u[2],
      bx = c[0] - a[0],
      by = c[1] - a[1],
      bz = c[2] - a[2];
    const nx = ay * bz - az * by,
      ny = az * bx - ax * bz,
      nz = ax * by - ay * bx;
    const sign = nx * exterior[0] + ny * exterior[1] + nz * exterior[2] < 0 ? -1 : 1;
    const x = (nx * this.scale) / this.xScale;
    const factor = sign / Math.sqrt(x * x + ny * ny + nz * nz);
    for (let offset = start; offset < draw.floats; offset += 3) {
      const v =
        offset === start ? a : offset === start + 3 ? b : offset === start + 6 ? c : (d ?? a);
      positions[offset] = v[0] * this.side * this.xScale;
      positions[offset + 1] = v[1] * this.scale;
      positions[offset + 2] = v[2] * this.scale;
      if (smooth) {
        // Normals transform by the inverse transpose. Reflection and beam
        // stretch affect the transverse component before renormalization.
        const n = smooth === true ? v : smooth(v);
        const dx = (n[0] * this.side * this.scale) / this.xScale;
        const inv = 1 / Math.hypot(dx, n[1], n[2]);
        normals[offset] = dx * inv;
        normals[offset + 1] = n[1] * inv;
        normals[offset + 2] = n[2] * inv;
      } else {
        normals[offset] = x * factor * this.side;
        normals[offset + 1] = ny * factor;
        normals[offset + 2] = nz * factor;
      }
    }
    const direct = sign * this.side > 0;
    indices[index] = first;
    indices[index + 1] = first + (direct ? 1 : 2);
    indices[index + 2] = first + (direct ? 2 : 1);
    if (d) {
      indices[index + 3] = first;
      indices[index + 4] = first + (direct ? 2 : 3);
      indices[index + 5] = first + (direct ? 3 : 2);
    }
  }
}
