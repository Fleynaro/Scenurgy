import type { GalleryMesh, GallerySurfaceMap } from "@scenurgy/asset-sdk";
import type { InteriorControls, InteriorLod } from "../controls";
import type { Finish } from "../identity";
import { makeMarbleStone, stoneChart } from "./marble";

/** Presentation only: the construction kit owns slot IDs, geometry and optical transmission. */
type Coating = Omit<
  GalleryMesh,
  "positions" | "normals" | "indices" | "material" | "part" | "surfaces"
>;
type RGB = GalleryMesh["color"];
/** @param value - Packed sRGB8 inspector tint. @returns Normalized sRGB, not linear radiance. */
function rgb(value: number): RGB {
  return [(value >>> 16) / 255, ((value >>> 8) & 255) / 255, (value & 255) / 255];
}
/** A material pin never owns a UV chart. Each individual draw must still
 * map its own geometry and preserve that chart across rigid transformations. */
interface Slab {
  /** Albedo headroom for pale veins in an otherwise dark rock. */
  readonly color: RGB;
  /** The same typed-array object is shared by compatible draws in one model. */
  readonly pixels: Omit<GallerySurfaceMap, "uv">;
}
/** Bounded cache for one synchronous or asynchronous palace build. Create
 * one atlas per destination model and pass it to its rooms, not one per
 * application. The gallery deduplicates transfer buffers by identity and
 * Babylon reuses a texture for the same Uint8Array. No cross-job state. */
export class PalaceStoneAtlas {
  /** One draw cannot choose an arbitrary image size. Cap retained cache
   * entries even when a director specifies many independent colourways. */
  private readonly slabs = new Map<string, Slab>();
  /** @param paint - Mineral family. @param base - Admitted albedo.
   * @param gain - Pigment-adjusted strength. @param seed - Material seed.
   * @param lod - Near or mid density. @returns An immutable-by-contract
   * swatch. Detachment invalidates an entry even if its key still matches. */
  slab(paint: Finish, base: RGB, gain: number, seed: number, lod: 0 | 1): Slab {
    const key = [paint, lod, seed, gain, ...base].join(":");
    const prior = this.slabs.get(key);
    if (prior && prior.pixels.rgba.byteLength > 0) return prior;
    // An eight-palette working set for varied rooms, with a hard cap of
    // 12 MiB even if the most expensive 512² stone colours dominate.
    const tile = makeMarbleStone(base, gain, seed, paint, lod);
    this.slabs.delete(key);
    this.slabs.set(key, tile);
    let bytes = 0;
    for (const item of this.slabs.values()) bytes += item.pixels.rgba.byteLength;
    for (const [name, item] of this.slabs) {
      if (bytes <= 12 * 1024 * 1024 && this.slabs.size <= 48) break;
      bytes -= item.pixels.rgba.byteLength;
      this.slabs.delete(name);
    }
    return tile;
  }
}
/** @param c - Admitted palace materials. @param lod - Requested inspection level.
 * @param atlas - Optional model-scoped cache shared across rooms. A single
 * room defaults to its own private cache. @returns A per-build closure.
 * Repeated columns and panel batches share RGBA storage, not UVs. */
export function makeStoneFinish(
  c: InteriorControls,
  lod: InteriorLod,
  atlas = new PalaceStoneAtlas(),
): (paint: Finish, positions: Float32Array, normals: Float32Array) => Coating {
  const p = c.polish;
  const stone = (value: number, gloss: number): Coating => ({
    color: rgb(value),
    roughness: 0.78 - 0.55 * p * gloss,
    metallic: 0,
    clearFinish: 0.67 * p * gloss,
  });
  const palette: Record<Finish, Coating> = {
    field: stone(c.wallColor, 0.75),
    vein: stone(c.shaftColor, 1),
    base: stone(c.floorColor, 1),
    tile: stone(c.inlayColor, 1),
    edge: stone(c.trimColor, 0.44),
    dark: stone(0x2b322f, 0.95),
    vault: { color: rgb(0xe5cda4), roughness: 0.84, metallic: 0 },
    gold: {
      color: rgb(0xe1b76b),
      roughness: 0.39 - 0.18 * p,
      metallic: 0.59,
      clearFinish: 0.35 * p,
    },
    door: { color: rgb(0x201e20), roughness: 0.47, metallic: 0.42 },
    lamp: { color: rgb(0xfa3927), roughness: 0.24, metallic: 0, emission: 1.65 },
    glazing: {
      color: rgb(0x9ac3de),
      roughness: 0.19,
      metallic: 0,
      clearFinish: 0.36,
      opacity: c.glassOpacity,
    },
  };
  const strength: Partial<Record<Finish, number>> = {
    field: 0.88,
    vein: 1,
    base: 0.42,
    tile: 0.8,
    dark: 1,
    edge: 0.23,
  };
  return (paint, positions, normals) => {
    const response = palette[paint],
      gain = (strength[paint] ?? 0) * c.veinStrength;
    if (!gain || lod === 2) return response;
    const data = atlas.slab(paint, response.color, gain, c.seed, lod);
    return {
      ...response,
      color: data.color,
      surfaceMap: { ...data.pixels, uv: stoneChart(positions, normals) },
    };
  };
}
