import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { daylight } from "@scenurgy/atmosphere-pack";
import type { Lod, XYZ } from "../contracts";

/** @param value - Linear relative radiance. @returns Display sRGB, clamped
 * only at the output, never applied to object albedo or emissive maps. */
function srgb(value: number): number {
  const v = Math.max(0, Math.min(1, value));
  return v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055;
}

/**
 * @param seed - Stable world seed, reduced to the unsigned astronomical key.
 * @param hour - Local solar hour in [0,24].
 * @param lod - Detail tier, independent of observer placement.
 * @returns One lighting sample for a whole exterior window, plus a camera-
 * relative native sky only below daylight. No per-page celestial objects.
 */
export async function skyFor(
  seed: number,
  hour: number,
  lod: Lod,
): Promise<{
  sun: XYZ;
  intensity: number;
  color: readonly [number, number, number];
  stars: readonly GalleryMesh[];
}> {
  const sky = daylight.prepare({ hour }).sample(0);
  const [x, y, z] = sky.sun,
    [r, g, b] = sky.horizon;
  const sample = {
    sun: { x, y, z },
    intensity: sky.daylight,
    color: [srgb(r), srgb(g), srgb(b)] as const,
  };
  if (sky.daylight >= 0.99) return { ...sample, stars: [] };
  const { starlightGallery } = await import("@scenurgy/cosmos-pack/starlight");
  const provider = starlightGallery.find((item) => item.id === "star-sky");
  const recipe = provider?.presets[0];
  if (!provider || !recipe) throw Error("No observer-relative star sky installed");
  // Preserve a constant angular sky. At world scale a radius of 1 km is
  // outside the loaded streets, while still within the viewer's far plane.
  const model = await provider.build({
    ...recipe.values,
    seed: seed >>> 0,
    lod: (["near", "mid", "far"] as const)[lod],
    skyRadius: 1000,
    systems: ([2200, 1250, 640] as const)[lod],
    airglow: 0,
    exposure: Math.round(-30 * sky.daylight) / 10,
  });
  return { ...sample, stars: model.meshes.map((mesh) => ({ ...mesh, background: true })) };
}
