import { starfieldDome } from "../../shared/preview-sky";
import type { TowerLod, TowerSettings } from "./controls";

/** @param lod - Sampling density for the wrap. @param c - Editable preview
 * atmosphere only. @returns A single unpickable celestial shell. The sky
 * generator gives the chamber a new private atlas with matching seam texels.
 * Recolour the low cloud bank around a longitude-periodic horizon instead of
 * putting a fixed photograph over the panes. No background enters residency. */
export function horizon(lod: TowerLod, c: TowerSettings) {
  const sky = starfieldDome(lod, c.seed),
    map = sky.surfaceMap;
  if (!map) throw RangeError("Missing tower preview atlas");
  if (!c.haze) return sky;
  const { width, height, rgba } = map;
  const phase = c.seed * 0.024;
  // Integer counts around the equator preserve the join of the spherical map.
  // Precompute each longitude's distortion once, not once per cloud sample.
  for (let x = 0; x < width; x++) {
    // Reuse the exact first direction (including its city lights) at the
    // last texel. This avoids a one-pixel vertical seam close to the wrap.
    const column = x === width - 1 ? 0 : x;
    const u = (column * 2 * Math.PI) / (width - 1);
    const bend =
      0.01 * Math.sin(5 * u + phase) + 0.006 * Math.sin(15 * u) + 0.003 * Math.cos(45 * u - phase);
    const wisp =
      0.53 +
      0.23 * Math.sin(12 * u + phase) +
      0.13 * Math.cos(33 * u - phase) +
      0.11 * Math.sin(59 * u);
    const skyline = 0.061 + 0.011 * Math.sin(117 * u) + 0.025 * Math.cos(43 * u);
    for (let y = 0; y < height; y++) {
      const k = (y * width + x) * 4,
        v = y / height - 0.5 + c.horizon / 180;
      const a = (v + bend) / 0.053;
      const ripple = Math.sin(78 * a + 53 * u + phase) * 0.027 + Math.sin(21 * a + 5 * u) * 0.085;
      const cloud = Math.max(
        0,
        (0.55 + wisp * 0.48 + ripple) / (1 + 2.2 * a * a) - 0.23 / (1 + 37 * (a - 0.27) ** 2),
      );
      const vignette = 1 / (1 + 30 * v * v);
      // Sparse points mimic distant lights below the skyline. Fold two
      // dimensions together to avoid diagonal lines in a modulo pattern.
      const hash = Math.imul(column + 1973 * y + c.seed, 0x9e3779b1);
      const lights =
        v > skyline && v < 0.25 && ((hash ^ (hash >>> 16)) & 255) < 12 ? 1 / (1 + 65 * v * v) : 0;
      for (let i = 0; i < 3; i++) {
        const base = rgba[k + i] ?? 0;
        // Preserve isolated bright stars while dimming the violet nebula
        // above the horizon and allowing pinprick amber city lights below.
        const star = Math.max(0, base - 69);
        // Blue scattering and warm street lights, in sRGB8 coordinates.
        const tint =
          cloud * (i === 0 ? 54 : i === 1 ? 96 : 104) +
          lights * (i === 0 ? 125 : i === 1 ? 91 : 47) +
          base * (0.21 + 0.11 * vignette) +
          star * 0.72;
        rgba[k + i] = Math.min(255, base + (tint - base) * c.haze);
      }
    }
  }
  return sky;
}
