import type { GeometryBatch } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { surfaceId } from "./materials";
import type { Paint, Part } from "./materials";
import type { ArclightParameters } from "./parameters";

/** Exterior directions in the positive half drawing. Reflection is applied by the writer. */
export const up: Vec3 = [0, 1, 0],
  down: Vec3 = [0, -1, 0],
  out: Vec3 = [1, 0, 0],
  inside: Vec3 = [-1, 0, 0],
  bow: Vec3 = [0, 0, 1],
  aft: Vec3 = [0, 0, -1];

/** @param p - Resolved hull scale. @param v - Drawing point or extent. @returns Right-handed asset metres. */
export function metres(p: Pick<ArclightParameters, "length" | "beam">, v: Vec3): Vec3 {
  const s = p.length / 1000;
  return [(s * v[0] * p.beam) / 100, s * v[1], s * v[2]];
}

/** Counts during sizing, and cursors over exactly sized buffers during the write pass. */
interface Draw {
  /** Packed XYZ offset. */ floats: number;
  /** Next index offset. */ count: number;
  /** Allocated only once per nonempty owner and finish pair. */ batch?: GeometryBatch;
}

/** One half or one centreline assembly. Allocation follows a dry count, so a draw never
 * references unused capacity or the vertex buffers of a different material.
 */
export class Plating<
  P extends Pick<ArclightParameters, "length" | "beam"> = ArclightParameters,
  Extra extends string = never,
  Owner extends string = Part,
> {
  private readonly draws = new Map<Paint | Extra, Draw>();
  private readonly xScale: number;
  private readonly scale: number;

  /** @param part - Stable picked assembly. @param params - Drawing dimensions.
   * @param level - Selected representation only. @param side - Reflect the drawing across X=0 when negative.
   */
  public constructor(
    private readonly part: Owner,
    public readonly params: P,
    public readonly level: number,
    private readonly side = 1,
  ) {
    this.scale = params.length / 1000;
    this.xScale = (this.scale * params.beam) / 100;
  }

  /** @param emit - Pure local loft evaluated twice, without shared random state.
   * @returns A compact, transferable draw per used slot with 16-bit indices.
   */
  public build(emit: (plates: this) => void): GeometryBatch[] {
    emit(this);
    const result: GeometryBatch[] = [];
    for (const [paint, draw] of this.draws) {
      if (draw.floats > 65535 * 3)
        throw new RangeError("Plating draw exceeds 16-bit vertex budget");
      const id = surfaceId(this.part, paint);
      draw.batch = {
        id,
        positions: new Float32Array(draw.floats),
        normals: new Float32Array(draw.floats),
        indices: new Uint16Array(draw.count),
        mapping: { kind: "triplanar", metresPerUnit: 8 },
        surfaces: [{ firstIndex: 0, indexCount: draw.count, slot: id }],
      };
      result.push(draw.batch);
      draw.count = draw.floats = 0;
    }
    emit(this);
    for (const draw of this.draws.values()) {
      if (draw.batch?.indices.length !== draw.count || draw.batch.positions.length !== draw.floats)
        throw new Error("Plating sizing and fabrication disagree");
    }
    return result;
  }

  /** @param paint - Full-resolution finish. @returns The shared slot used by this detail level. */
  protected finish(paint: Paint | Extra): Paint | Extra {
    // At fleet scale consolidate surface finishes per semantic owner before allocating.
    // This cuts both the draw count and the number of material switches on small screens.
    if (this.level === 2) {
      if (paint === "ceramic" || paint === "ash")
        paint = this.part === "engines" ? "steel" : "shell";
      if (paint === "carbon" || paint === "trench") paint = "steel";
      if (paint === "ion") paint = "core";
      if (paint === "signal") paint = "window";
    }
    return paint;
  }

  /** Write one convex facet. The diagonal cross product gives an area-weighted normal
   * across both triangles of a gently twisted station strip. Apply anisotropic scale
   * before normalisation and invert winding on the mirrored half only.
   * @param paint - Surface role. @param exterior - A vector pointing out of the solid.
   * @param a - First corner. @param b - Adjacent corner. @param c - Opposite corner.
   * @param d - Last corner, omitted for a triangle.
   */
  public face(paint: Paint | Extra, exterior: Vec3, a: Vec3, b: Vec3, c: Vec3, d?: Vec3): void {
    paint = this.finish(paint);
    let draw = this.draws.get(paint);
    if (!draw) {
      draw = { floats: 0, count: 0 };
      this.draws.set(paint, draw);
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
      normals[offset] = x * factor * this.side;
      normals[offset + 1] = ny * factor;
      normals[offset + 2] = nz * factor;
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

  /** Flat inset with no hidden backing triangles.
   * @param paint - Finish. @param y - Dorsal or ventral elevation.
   * @param x0 - Left. @param x1 - Right. @param z0 - Aft. @param z1 - Forward. @param normal - Override the external skin direction for an inset floor.
   */
  public tile(
    paint: Paint | Extra,
    y: number,
    x0: number,
    x1: number,
    z0: number,
    z1: number,
    normal: Vec3 = y < 0 ? down : up,
  ): void {
    this.face(paint, normal, [x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]);
  }

  /** @param paint - Stock finish. @param min - Lower drawing corner. @param max - Upper drawing corner.
   * Six faces suit small projecting stock. Large surfaces use ruled lofts instead.
   */
  public box(paint: Paint | Extra, min: Vec3, max: Vec3): void {
    const [l, b, z] = min,
      [r, t, f] = max;
    const a: Vec3 = [l, b, z],
      c: Vec3 = [r, b, z],
      e: Vec3 = [r, b, f],
      g: Vec3 = [l, b, f];
    const h: Vec3 = [l, t, z],
      i: Vec3 = [r, t, z],
      j: Vec3 = [r, t, f],
      k: Vec3 = [l, t, f];
    this.face(paint, down, a, c, e, g);
    this.face(paint, up, h, i, j, k);
    this.face(paint, aft, a, c, i, h);
    this.face(paint, bow, g, e, j, k);
    this.face(paint, inside, a, g, k, h);
    this.face(paint, out, c, e, j, i);
  }
}

/** Horizontal cross-section of a chamfered, potentially raked deck. */
export type Deck = readonly [
  height: number,
  halfBeam: number,
  aftZ: number,
  foreZ: number,
  clip: number,
];

/** @param row - Octagonal deck limits. @returns Ordered perimeter with the same correspondence at each level. */
function corners([y, w, z, f, c]: Deck): Vec3[] {
  return [
    [-w + c, y, z],
    [w - c, y, z],
    [w, y, z + c],
    [w, y, f - c],
    [w - c, y, f],
    [-w + c, y, f],
    [-w, y, f - c],
    [-w, y, z + c],
  ];
}

/** Loft a clipped superstructure. Changes in width and sweep are distributed
 * along corresponding edges instead of stacking axis-aligned boxes.
 * @param m - Target assembly. @param paint - Side material. @param from - Root section.
 * @param to - Terminal section. @param cap - Visible end material, omit where a continuous loft follows.
 */
export function tier(m: Plating, paint: Paint, from: Deck, to: Deck, cap?: Paint): void {
  const lower = corners(from),
    upper = corners(to);
  const sign = to[0] > from[0] ? 1 : -1;
  for (const [i, a] of lower.entries()) {
    const j = (i + 1) % lower.length,
      b = lower[j],
      c = upper[j],
      d = upper[i];
    if (!b || !c || !d) throw new RangeError("Missing deck edge");
    m.face(paint, [b[2] - a[2], 0, a[0] - b[0]], a, b, c, d);
    if (cap) m.face(cap, [0, sign, 0], d, c, [0, to[0], (to[2] + to[3]) / 2]);
  }
}
