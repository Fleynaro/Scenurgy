import type { SitePoint } from "../../builders/site/stream";

/** Width parallel to the real façade and depth along its approach direction.
 * These inclusive millimetre limits apply to each native body in this group,
 * not the graded parcel, street path or adjacent building. */
export type StreetFootprint = readonly [
  minWidthMm: number,
  maxWidthMm: number,
  minDepthMm: number,
  maxDepthMm: number,
];

export const footprintOperation = "urbanrims:footprint";

/** @param input - Authored group contract, or its independent retained projection.
 * @returns True only for a small finite box of positive integral millimetres. */
export function validStreetFootprint(input: unknown): input is StreetFootprint {
  if (!Array.isArray(input) || input.length !== 4) return false;
  const [a, b, c, d] = input as readonly unknown[];
  const bound = (v: unknown): v is number =>
    typeof v === "number" && Number.isSafeInteger(v) && v > 0 && v <= 128_000;
  return bound(a) && bound(b) && a <= b && bound(c) && bound(d) && c <= d;
}

/** Constant-space measurement in the charged native local stream. Translating
 * the doorway to the street, rotating it or splitting its faces over signed
 * pages cannot change the dimensions in this original façade frame. */
export class NativeFootprint {
  private minX = Infinity;
  private maxX = -Infinity;
  private minZ = Infinity;
  private maxZ = -Infinity;

  /** @param points - Actual emitted native body face, excluding street approach. */
  add(points: readonly SitePoint[]): void {
    for (const [x, , z] of points) {
      if (x < this.minX) this.minX = x;
      if (x > this.maxX) this.maxX = x;
      if (z < this.minZ) this.minZ = z;
      if (z > this.maxZ) this.maxZ = z;
    }
  }

  /** @returns Positive width/depth, or no proof from an absent/degenerate body. */
  span(): readonly [width: number, depth: number] | undefined {
    const width = this.maxX - this.minX,
      depth = this.maxZ - this.minZ;
    return width > 0 && depth > 0 && Number.isFinite(width) && Number.isFinite(depth)
      ? [width, depth]
      : undefined;
  }
}

/** @param span - Measured dimensions in metres. @param wanted - Exact authored integer range.
 * @returns False if the observation cannot prove both ends of BOTH intervals.
 * Round observed bounds outwards, never snap a near miss into the request. */
export function matchesStreetFootprint(
  span: NonNullable<ReturnType<NativeFootprint["span"]>>,
  wanted: StreetFootprint,
) {
  const [w, d] = span;
  return (
    Math.floor(w * 1000) >= wanted[0] &&
    Math.ceil(w * 1000) <= wanted[1] &&
    Math.floor(d * 1000) >= wanted[2] &&
    Math.ceil(d * 1000) <= wanted[3]
  );
}
