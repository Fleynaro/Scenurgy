import type { GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import { finish, palette } from "../human/materials";
import { dye, resolveSpecies, type Species } from "./parameters";
import { morphology } from "./traits";

/** @param p - Raw recipe including the independent cloth swatches.
 * @param level - Requested gallery detail.
 * @returns One PBR palette shared by all occurrences. Derive the auxiliary
 * skin pigments from the result of the mix, so manual recolouring affects
 * ears, face, fins and coat together. Ordinary fabric, hair and metal use
 * exactly the human finishes and the same near-only detail policy. */
export function speciesPalette(p: Species, level = 0): Record<string, GalleryFinish> {
  const sculpt = resolveSpecies(p);
  const t = sculpt[morphology];
  const color = sculpt.skinColor;
  const result = palette(sculpt, level);
  const skin = result[finish("skin")];
  // Keratin plates have a narrower highlight than the soft, diffuse pelt.
  // Keep the original skin finish when both responses vanish.
  if (skin) result[finish("skin")] = { ...skin, roughness: 0.55 + 0.29 * t.fur - 0.18 * t.scales };
  return {
    ...result,
    [finish("horn")]: { rgb: dye(0xead5aa, [color, 0.14]), roughness: 0.39 },
    [finish("marking")]: { rgb: dye(color, [0x180f1d, 0.74]), roughness: 0.57 },
    [finish("secondary")]: { rgb: dye(color, [0xffefc9, 0.65]), roughness: 0.53 },
    [finish("fur")]: { rgb: dye(color, [0x271a1b, 0.34]), roughness: 0.9 },
  };
}
