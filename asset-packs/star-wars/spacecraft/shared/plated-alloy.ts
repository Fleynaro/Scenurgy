import type { GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";

/**
 * Exposed plated alloy, shared by the flying and parked Naboo craft. The old
 * swatches deliberately mixed in diffuse white because the inspector had no
 * incident reflection field. That made a polished hull look like white paint.
 * Polishing narrows highlights; it does not turn a metal into a dielectric.
 * Oxidation can obscure part of the metal without raising the base colour.
 *
 * @param rgb - Intrinsic plated tint in sRGB8; never a sky or studio gradient.
 * @param polish - Normalized [0,1] mechanical polish.
 * @param wear - Normalized [0,1] exposed oxide/patina share for this surface.
 * @returns An inspection material for the existing surface ID and draw. The
 * small clear response keeps the silhouette readable on probe-less devices;
 * it is view dependent, not an emissive fallback or a second geometry pass.
 */
export function platedAlloy(rgb: number, polish: number, wear: number): GalleryFinish {
  return {
    rgb,
    metallic: 0.94 - 0.21 * wear,
    roughness: 0.115 + 0.365 * (1 - polish) + 0.14 * wear,
    clearFinish: 0.24 * polish,
    weathering: wear,
  };
}
