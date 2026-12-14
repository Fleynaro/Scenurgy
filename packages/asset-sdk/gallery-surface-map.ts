/** A color-only preview texture. The data is sRGB RGB with an optional coverage alpha
 * byte, in north-first rows. U wraps; V clamps by default. Vertex UVs are normally
 * normalized; opt-in seamless stocks can tile in both directions.
 * This is presentation data, not the physical optical/collision contract. */
export interface GallerySurfaceMap {
  /** A seamless stock may use signed coordinates in [-4096, 4096] tile
   * units on both axes. Missing retains clamped V and UV in [0,1]. */
  readonly repeatV?: true;
  /** Optional linear HD micro-pigment and slope amount [0,1]. Only for
   * static, opaque repeated stocks. Never a baked normal or lighting map. */
  readonly grain?: number;
  readonly width: number;
  readonly height: number;
  readonly rgba: Uint8Array;
  readonly uv: Float32Array;
  /** On opaque stock only, linear A8 fraction of the material's self-light.
   * Zero for the frame around each luminous opening. Never affects coverage. */
  readonly emissionMask?: true;
  /** Use the fourth byte as raster coverage; never implies physical transmission. */
  readonly alpha?: boolean;
  /** Binary depth-writing coverage. Absent retains sorted alpha blending.
   * A numeric cutoff requires a declared coverage channel. */
  readonly alphaCutoff?: number;
}

/** One per model or composition. Charge unique backing stores, not just the
 * visible length of a view; compatible draws may intentionally share pixels. */
export class GallerySurfaceMapBudget {
  // Only the standalone Gallery's explicitly requested Ultra provider gets
  // the larger extent. World, composition and default publication stay bounded.
  constructor(private readonly ultra = false) {}
  readonly #counted = new Set<ArrayBuffer>();
  readonly #layouts = new Map<Uint8Array, readonly [number, number, boolean, boolean]>();

  /**
   * @param map - Untrusted provider output, if a color map was emitted.
   * @param vertices - Actual positions divided by three.
   * @returns Newly observed bytes; caller applies its cumulative budget.
   */
  bytes(map: GallerySurfaceMap | undefined, vertices: number): number {
    if (!map) return 0;
    const { width, height, rgba, uv, alpha, repeatV } = map;
    if (
      !optionalBoolean(alpha) ||
      (map.emissionMask !== undefined && (!Object.is(map.emissionMask, true) || !!alpha)) ||
      (repeatV !== undefined && !Object.is(repeatV, true)) ||
      (map.grain !== undefined &&
        (!repeatV || !!alpha || !Number.isFinite(map.grain) || map.grain < 0 || map.grain > 1)) ||
      (map.alphaCutoff !== undefined &&
        (!alpha ||
          !Number.isFinite(map.alphaCutoff) ||
          map.alphaCutoff <= 0 ||
          map.alphaCutoff > 1)) ||
      !axis(width, this.ultra ? 4096 : 2048) ||
      !axis(height, this.ultra ? 4096 : 2048) ||
      width * height > (this.ultra ? 8_388_608 : 2_097_152) ||
      !(rgba instanceof Uint8Array) ||
      !(uv instanceof Float32Array) ||
      !(rgba.buffer instanceof ArrayBuffer) ||
      !(uv.buffer instanceof ArrayBuffer) ||
      rgba.length !== width * height * 4 ||
      uv.length !== vertices * 2 ||
      uv.some((x) => !Number.isFinite(x) || (repeatV ? Math.abs(x) > 4096 : x < 0 || x > 1))
    )
      throw new RangeError("Invalid gallery surface map");
    const prior = this.#layouts.get(rgba);
    if (
      prior &&
      (prior[0] !== width || prior[1] !== height || prior[2] !== !!alpha || prior[3] !== !!repeatV)
    )
      throw new RangeError("Gallery pixel data cannot change image dimensions");
    if (!prior) this.#layouts.set(rgba, [width, height, !!alpha, !!repeatV]);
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

/** @param n - Mipmapped image dimension. @param limit - Admitted viewport scope. */
function axis(n: number, limit: number): boolean {
  return Number.isSafeInteger(n) && n > 0 && n <= limit && (n & (n - 1)) === 0;
}

/** @param value - Raster coverage claim emitted by a provider. */
function optionalBoolean(value: unknown): boolean {
  return value === undefined || typeof value === "boolean";
}
