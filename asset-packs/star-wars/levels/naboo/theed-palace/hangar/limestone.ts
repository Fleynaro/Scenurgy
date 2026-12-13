import type { GallerySurfaceMap } from "@scenurgy/asset-sdk";
import type { HangarControls, Detail } from "./controls";

/** @param c - Bay rhythm, sRGB emitter and working height.
 * @param lod - Requested resolution. @returns One shared powder/grout
 * modulation atlas per arcade, with a chart factory for individual batches.
 * The inspected room has many sconces; installing dozens of shadow-casting
 * point lights is expensive and would leak into other assets. This diffuse
 * tint suggests the incident lamp wash instead. It is not dynamic lighting.
 */
export function limestone(c: HangarControls, lod: Detail) {
  const size = ([256, 128, 64] as const)[lod],
    data = new Uint8Array(size * size * 4);
  const h = c.spring - c.ribDrop,
    base = h * 0.22,
    top = h * 0.83;
  // The atlas covers two pitches. A joint at its centre, and one at either
  // edge, make the cross-section repeat with matching value and derivative.
  const tint = [(c.light >> 16) / 255, ((c.light >> 8) & 255) / 255, (c.light & 255) / 255];
  for (let y = 0; y < size; y++) {
    const height = ((y + 0.5) * c.spring) / size;
    const count = Math.round(((height - base) * c.lights) / (top - base) - 0.5);
    const lamp =
      base +
      ((top - base) * (Math.min(c.lights - 1, Math.max(0, count)) + 0.5)) / Math.max(c.lights, 1);
    const d = Math.max(0, Math.abs(height - lamp) - c.lampLength * 0.38);
    // Ground dust and the shade from the cornice are independent of lamps.
    const shade = 0.8 - 0.18 * Math.exp(-height / 1.5) - 0.22 * Math.exp(-(c.spring - height) / 2);
    for (let x = 0; x < size; x++) {
      const u = ((x + 0.5) * 2) / size;
      const dz = c.pitch * (u - Math.round(u));
      const wash = c.lights
        ? Math.min(0.39, 0.3 * c.glow) / (1 + 0.62 * d * d + 0.58 * dz * dz)
        : 0;
      let hash = Math.imul(x + 971 * y, 0x45d9f3b);
      hash = Math.imul(hash ^ (hash >>> 16), 0x45d9f3b);
      const dust = c.wear * ((hash >>> 0) / 4294967296 - 0.5) * 0.19;
      const k = 4 * (x + size * y);
      for (let i = 0; i < 3; i++)
        data[k + i] = Math.min(255, Math.round(255 * (shade + dust + wash * (tint[i] ?? 0))));
      data[k + 3] = 255;
    }
  }
  /** @param positions - Unshared face corners. @param bays - Total pitch
   * count, one for a freestanding bay. @returns Normalized UVs. The atlas centre lies on the nearest arch line, so opposite
   * sides of the same pilaster sample the same falloff. */
  return (positions: Float32Array, bays: number): GallerySurfaceMap => {
    const uv = new Float32Array((2 * positions.length) / 3);
    for (let i = 0, k = 0; i < positions.length; i += 3, k += 2) {
      const z = (positions[i + 2] ?? 0) / c.pitch + bays / 2,
        y = (positions[i + 1] ?? 0) / c.spring;
      // Fold onto the nearest rib. The wash is radially symmetric and
      // extrema coincide at joints, avoiding a dark stripe down a pilaster.
      uv[k] = 0.5 + 0.5 * (z - Math.round(z));
      uv[k + 1] = Math.max(0, Math.min(1, y));
    }
    return { width: size, height: size, rgba: data, uv };
  };
}
