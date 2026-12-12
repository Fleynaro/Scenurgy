/** A color-only preview texture. The data is sRGB RGB with an optional coverage alpha
 * byte, in north-first rows. U wraps; V clamps. Vertex UVs are normalized.
 * This is presentation data, not the physical optical/collision contract. */
export interface GallerySurfaceMap {
  readonly width: number;
  readonly height: number;
  readonly rgba: Uint8Array;
  readonly uv: Float32Array;
  /** Use the fourth byte as raster coverage; never implies physical transmission. */
  readonly alpha?: boolean;
  /** Binary depth-writing coverage. Absent retains sorted alpha blending.
   * A numeric cutoff requires a declared coverage channel. */
  readonly alphaCutoff?: number;
}

/** One per model or composition. Charge unique backing stores, not just the
 * visible length of a view; compatible draws may intentionally share pixels. */
export class GallerySurfaceMapBudget {
  readonly #counted = new Set<ArrayBuffer>();
  readonly #layouts = new Map<Uint8Array, readonly [number, number, boolean]>();

  /**
   * @param map - Untrusted provider output, if a color map was emitted.
   * @param vertices - Actual positions divided by three.
   * @returns Newly observed bytes; caller applies its cumulative budget.
   */
  bytes(map: GallerySurfaceMap | undefined, vertices: number): number {
    if (!map) return 0;
    const { width, height, rgba, uv, alpha } = map;
    if (
      !optionalBoolean(alpha) ||
      (map.alphaCutoff !== undefined &&
        (!alpha ||
          !Number.isFinite(map.alphaCutoff) ||
          map.alphaCutoff <= 0 ||
          map.alphaCutoff > 1)) ||
      !axis(width) ||
      !axis(height) ||
      width * height > 2_097_152 ||
      !(rgba instanceof Uint8Array) ||
      !(uv instanceof Float32Array) ||
      !(rgba.buffer instanceof ArrayBuffer) ||
      !(uv.buffer instanceof ArrayBuffer) ||
      rgba.length !== width * height * 4 ||
      uv.length !== vertices * 2 ||
      uv.some((x) => !Number.isFinite(x) || x < 0 || x > 1)
    )
      throw new RangeError("Invalid gallery surface map");
    const prior = this.#layouts.get(rgba);
    if (prior && (prior[0] !== width || prior[1] !== height || prior[2] !== !!alpha))
      throw new RangeError("Gallery pixel data cannot change image dimensions");
    if (!prior) this.#layouts.set(rgba, [width, height, !!alpha]);
    let bytes = 0;
    for (const storage of [rgba.buffer, uv.buffer]) {
      if (!this.#counted.has(storage)) {
        bytes += storage.byteLength;
        this.#counted.add(storage);
      }
    }
    return bytes;
  }
}

/** @param n - Mipmapped image dimension. Power-of-two supports repeat on phones. */
function axis(n: number): boolean {
  return Number.isSafeInteger(n) && n > 0 && n <= 2048 && (n & (n - 1)) === 0;
}

/** @param value - Raster coverage claim emitted by a provider. */
function optionalBoolean(value: unknown): boolean {
  return value === undefined || typeof value === "boolean";
}
