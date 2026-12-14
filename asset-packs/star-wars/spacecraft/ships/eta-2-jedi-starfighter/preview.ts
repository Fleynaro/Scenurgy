import type { GalleryMesh, GalleryModel } from "@scenurgy/asset-sdk";
import type { GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import { paint, type Finish } from "./identity";
import { drawing } from "./construction";
import { fabricate, type Detail } from "./surfaces";
import { decodeEta2Parameters, type Eta2Controls } from "./parameters";

/** @param exhaust - Initial setting from the authored recipe, in percent.
 * @returns Intensity of the lamp coating. The pilot instruments retain a
 * standby level; a fully cold aft aperture uses joint metal instead. */
export const etaLampEmission = (exhaust: number) => 0.48 + exhaust * 0.021;

/** @param p - Material controls. @returns PBR coefficients. The glass has
 * independent coverage, not a metallic black shell painted over an empty seat. */
function palette(p: Eta2Controls): Record<Finish, GalleryFinish> {
  const gloss = p.polish / 100,
    wear = p.wear / 100;
  const base = {
    roughness: 0.66 - gloss * 0.29,
    metallic: 0.28,
    weathering: wear,
    weatheringScale: 24,
  };
  const enamel = { ...base, metallic: 0.115, clearFinish: gloss * 0.61 };
  return {
    body: { ...base, rgb: p.bodyColor },
    enamel: { ...enamel, rgb: p.paintColor },
    accent: { ...enamel, rgb: p.foilColor },
    metal: { ...base, rgb: p.frameColor, metallic: 0.46 },
    glaze: {
      rgb: p.lensColor,
      roughness: 0.137,
      clearFinish: 0.8,
      metallic: 0.12,
      opacity: p.opacity / 100,
    },
    shadow: { rgb: 0x25272b, roughness: 0.52, metallic: 0.245 },
    mark: { rgb: 0xe5dcc2, roughness: 0.57 },
    joint: { rgb: 0x51545a, roughness: 0.58, metallic: 0.33 },
    upholstery: { rgb: p.seatColor, roughness: 0.657 },
    inset: { ...enamel, rgb: p.insertColor },
    lamp: { rgb: p.glowColor, roughness: 0.177, emission: etaLampEmission(p.exhaust) },
  };
}
/** @param p - Validated assignment. @returns Presentation keyed by construction appearance. */
export function finishes(p: Eta2Controls) {
  return Object.fromEntries(Object.entries(palette(p)).map(([k, v]) => [paint(k as Finish), v]));
}
/** @param lod - Requested level. @param overrides - Optional inspector assignment.
 * @returns Fresh batches for a deck composer. Positions, normals, per-occurrence
 * labels and finishes share the exact fabrication route of the linked worker.
 * Namespace all surface IDs when placing more than one hull in the parent. */
export function buildEta2(lod: Detail = 0, overrides: Partial<Eta2Controls> = {}): GalleryModel {
  if (![0, 1, 2].includes(lod)) throw new RangeError("Unsupported Eta-2 LOD");
  const p = decodeEta2Parameters(overrides),
    paletteByName = palette(p);
  const meshes = fabricate(p, lod, drawing(p)).map(
    ({ id, positions, normals, indices, surfaces }): GalleryMesh => {
      const coat = id.slice("capsule.".length) as Finish,
        { rgb, ...finish } = paletteByName[coat];
      return {
        part: "capsule",
        material: paint(coat),
        color: [(rgb >>> 16) / 255, ((rgb >>> 8) & 255) / 255, (rgb & 255) / 255],
        metallic: 0,
        ...finish,
        positions,
        normals,
        indices,
        surfaces: surfaces.map((s) => ({ ...s, part: s.slot.slice(0, -coat.length - 1) })),
      };
    },
  );
  return {
    meshes,
    facts: { Design: "Eta-2 Actis-class light interceptor", Length: p.length, LOD: lod },
  };
}
