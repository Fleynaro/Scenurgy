import { Facets } from "../../../shared/facets";
import type { Vec3 } from "@scenurgy/contracts";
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

/** One half or one centreline assembly. Allocation follows a dry count, so a draw never
 * references unused capacity or the vertex buffers of a different material.
 */
export class Plating<
  P extends Pick<ArclightParameters, "length" | "beam"> = ArclightParameters,
  Extra extends string = never,
  Owner extends string = Part,
> extends Facets<P, Paint | Extra> {
  /** @param part - Stable picked assembly. @param params - Drawing dimensions.
   * @param level - Selected representation only. @param side - Reflect the drawing across X=0 when negative.
   * @param referenceLength - Physical length of the full drawing in metres. Cruiser drafts use 1000 units.
   */
  public constructor(part: Owner, params: P, level: number, side = 1, referenceLength = 1000) {
    const scale = params.length / referenceLength;
    super(part, params, level, scale, (scale * params.beam) / 100, side);
  }

  /** @param paint - Full-resolution finish. @returns The shared slot used by this detail level. */
  protected override finish(paint: Paint | Extra): Paint | Extra {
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
