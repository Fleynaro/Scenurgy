/** Two linear RGBA8 textures on the pigment UV chart, at equal or lower density.
 * The renderer decodes signed tangent-space normal components from RGB, and
 * roughness and metallic from the material map's G and B. These are input
 * parameters for live shading, never baked light or occlusion. */
interface GalleryPhysicalSurface {
  /** Power-of-two width in texels, not greater than the pigment width. */
  readonly width: number;
  /** Power-of-two height in texels, not greater than the pigment height. */
  readonly height: number;
  /** Tangent-space normal R/G/B, with unused alpha; follows pigment row order. */
  readonly normal: Uint8Array;
  /** Roughness G, metallic B; R and A reserved. Follows pigment row order. */
  readonly roughMetal: Uint8Array;
}

/** A preview texture. The pigment data is sRGB RGB with an optional coverage
 * alpha byte, in north-first rows. U wraps; V clamps by default. Vertex UVs
 * are normally normalized; opt-in seamless stocks can tile in both directions.
 * This is presentation data, not the physical optical/collision contract. */
export interface GallerySurfaceMap {
  /** A seamless stock may use signed coordinates in [-4096, 4096] tile
   * units on both axes. Missing retains clamped V and UV in [0,1]. */
  readonly repeatV?: true;
  /** Optional linear HD micro-pigment and slope amount [0,1]. Only for
   * static, opaque repeated stocks. Never a baked normal or lighting map. */
  readonly grain?: number;
  /** Optional linear shading channels for opaque, non-emissive pigment. */
  readonly physical?: GalleryPhysicalSurface;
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

type LinearRole = "normal" | "finish";
type LinearLayout = readonly [width: number, height: number, repeatV: boolean, role: LinearRole];

/** One per model or composition. Charge unique backing stores, not just the
 * visible length of a view; compatible draws may intentionally share pixels. */
export class GallerySurfaceMapBudget {
  /** @param ultra - Enable the larger extent for explicit standalone Ultra inspection only. */
  constructor(private readonly ultra = false) {}
  readonly #counted = new Set<ArrayBuffer>();
  readonly #linear = new Map<Uint8Array, LinearLayout>();
  readonly #layouts = new Map<Uint8Array, readonly [number, number, boolean, boolean]>();

  /**
   * @param map - Untrusted provider output, if a pigment map was emitted.
   * @param vertices - Actual positions divided by three.
   * @returns Newly observed bytes; caller applies its cumulative budget.
   */
  bytes(map: GallerySurfaceMap | undefined, vertices: number): number {
    if (!map) return 0;
    const { width, height, rgba, uv, alpha, repeatV, physical } = map;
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
    if (this.#linear.has(rgba)) throw new RangeError("A linear texture cannot be an albedo map");
    const prior = this.#layouts.get(rgba);
    if (
      prior &&
      (prior[0] !== width || prior[1] !== height || prior[2] !== !!alpha || prior[3] !== !!repeatV)
    )
      throw new RangeError("Gallery pixel data cannot change image dimensions");
    const buffers: ArrayBuffer[] = [rgba.buffer, uv.buffer];
    if (physical !== undefined) {
      if (!physical || typeof physical !== "object")
        throw new RangeError("Invalid gallery physical maps");
      const { width: w, height: h, normal, roughMetal } = physical;
      if (
        alpha ||
        map.emissionMask ||
        !axis(w, width) ||
        !axis(h, height) ||
        !(normal instanceof Uint8Array) ||
        !(roughMetal instanceof Uint8Array) ||
        !(normal.buffer instanceof ArrayBuffer) ||
        !(roughMetal.buffer instanceof ArrayBuffer) ||
        normal.length !== 4 * w * h ||
        roughMetal.length !== 4 * w * h ||
        normal === roughMetal ||
        normal === rgba ||
        roughMetal === rgba
      )
        throw new RangeError("Invalid gallery physical maps");
      // The renderer caches by view identity. Never let the same pixels
      // silently change their channel interpretation or sampler layout.
      const planes = [
        ["normal", normal],
        ["finish", roughMetal],
      ] as const;
      for (const [role, pixels] of planes) {
        const previous = this.#linear.get(pixels);
        if (
          this.#layouts.has(pixels) ||
          (previous &&
            (previous[0] !== w ||
              previous[1] !== h ||
              previous[2] !== !!repeatV ||
              previous[3] !== role))
        )
          throw new RangeError("Incompatible gallery physical map reuse");
      }
      for (const [role, pixels] of planes) this.#linear.set(pixels, [w, h, !!repeatV, role]);
      buffers.push(normal.buffer, roughMetal.buffer);
    }
    if (!prior) this.#layouts.set(rgba, [width, height, !!alpha, !!repeatV]);
    let bytes = 0;
    for (const storage of buffers) {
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
