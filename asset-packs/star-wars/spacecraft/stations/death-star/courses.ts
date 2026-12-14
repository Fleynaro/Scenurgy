import type { Vec3 } from "@scenurgy/contracts";
import { sample } from "../../shared/paint";
import { turn } from "./frame";

/** Opposite the dish, in the right quarter of the inspection view. */
export const azimuth = 2.16;
export const flank: Vec3 = [Math.sin(azimuth), 0, Math.cos(azimuth)];
export const collar = 0.043;

/** @param x - Distance along the open flank. @param y - Deck elevation.
 * @param z - Transverse coordinate on the cut. @returns Point in the station's axes.
 */
export function local(x: number, y: number, z: number): Vec3 {
  return [flank[0] * x - flank[2] * z, y, flank[2] * x + flank[0] * z];
}

/** @param y - Height in radii. @param angle - Longitude from the centre of the work site.
 * @param radius - Horizontal radius of a recessed layer, defaulting to the shell.
 * @returns A point on a horizontal course of plating.
 */
export function polar(y: number, angle: number, radius = Math.sqrt(1 - y * y)): Vec3 {
  return local(radius * Math.cos(angle), y, radius * Math.sin(angle));
}

/** @param y - Course centre. @param amount - Incompleteness percentage.
 * @returns Half opening in radians. The intact collar and polar caps carry the shell.
 * The broader, lower bay cuts past the centreline. The northern cut is
 * shallower to leave solid stock all around the inclined circular seat.
 */
export function opening(y: number, amount: number): number {
  const h = Math.abs(y);
  if (!amount || h < collar || h > 0.987) return 0;
  const envelope =
    y > 0
      ? Math.min(1.295, 0.38 + 2.63 * h)
      : 1.19 +
        1.18 * Math.exp(-(((h - 0.405) / 0.125) ** 2)) +
        0.37 * Math.exp(-(((h - 0.79) / 0.105) ** 2));
  const edges = Math.min(1, (h - 0.024) * 6, (0.995 - h) * 14);
  return Math.sqrt(amount / 100) * edges * envelope;
}

/** Each construction course removes a contiguous arc of adjacent hull panels. */
export interface Course {
  /** Bottom and top elevations. */ readonly low: number;
  readonly high: number;
  /** Number of excluded half-ring columns on either side. */ readonly cut: number;
  /** Light horizontal service lane. */ readonly seam: boolean;
  /** Stable address independent of removed panels. */ readonly row: number;
}

/** @param level - Selected detail. @returns Number of four-column bays around the equator. */
export const bays = (level: number) => (level === 0 ? 32 : level === 1 ? 20 : 12);

/** @param column - Index from the open flank. @param count - Number of bays.
 * @returns A longitude with a narrow meridian strip every fourth panel.
 */
export function longitude(column: number, count: number): number {
  const i = Math.abs(column),
    strip = i % 4;
  return (
    ((Math.sign(column) * turn) / count) *
    (Math.floor(i / 4) + (strip === 0 ? 0 : strip === 1 ? 0.105 : strip === 2 ? 0.385 : 0.73))
  );
}

/** @param level - Demand LOD. @param amount - Missing construction.
 * @param variation - Prepared seed. @returns Courses shared by the cut shell and its deck ends.
 * A change of the slider admits nested sets of removed panels without re-rolling edge noise.
 */
export function courses(level: number, amount: number, variation: number): Course[] {
  const result: Course[] = [];
  const widths =
    level === 0
      ? [0.043, 0.237, 0.427, 0.627, 0.84, 1.045, 1.275, 1.45, Math.PI / 2]
      : level === 1
        ? [0.043, 0.237, 0.427, 0.627, 0.84, 1.045, 1.275, Math.PI / 2]
        : [0.043, 0.237, 0.427, 0.627, 0.84, 1.045, Math.PI / 2];
  const n = bays(level);
  for (const direction of [1, -1]) {
    let from = collar;
    for (const [k, start] of widths.entries()) {
      const end = widths[k + 1];
      if (end === undefined) break;
      const rows = end === Math.PI / 2 ? 2 : level === 0 ? 4 : level === 1 ? 3 : 2;
      for (let j = 0; j < rows; j++) {
        const t = 0.056 + (0.944 * j) / (rows - 1);
        const to = Math.sin(start + (end - start) * t);
        const row = result.length;
        const mid = direction * (from + to) * 0.5;
        const width = opening(mid, amount) * (0.875 + sample(variation, row + 8013) * 0.172);
        let cut = 0;
        // Quantization keeps all adjoining plates on one exact vertex lattice.
        if (width > 0 && to < 1) {
          cut = 1;
          while (longitude(cut + 1, n) <= width) cut++;
        }
        result.push({
          low: direction > 0 ? from : -to,
          high: direction > 0 ? to : -from,
          cut,
          seam: j === 0,
          row,
        });
        from = to;
      }
    }
  }
  return result;
}
