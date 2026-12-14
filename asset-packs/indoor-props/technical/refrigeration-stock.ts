import type { GalleryValues } from "@scenurgy/asset-sdk";
import {
  sitePalette,
  type SiteAssetOffer,
  type SiteFabrication,
  type SiteStyle,
} from "@scenurgy/settlement-pack";
import refrigerator from "../appliances/refrigerator";
import { bearsSiteDatum } from "../site-bearing";
import type { ArticleBuilder } from "./builder";

const nativeNamespace = "indoor-props";
const newPrefix = nativeNamespace + ":";
const nativeSubstances = newPrefix + "substance.";
export const refrigerationRole = "Refrigeration";
export const poweredCooling = "props:PoweredCooling";

/** @param article - Native metre-local technical builder, not a Gallery card.
 * @param controls - Individual shape and coating controls selected by the provider.
 * @param level - Exact geometry tier. @param structural - Package-declared
 * physical parts that take actual static contact. The Gallery AABB proxy
 * cannot turn cosmetic handles or emissive pixels into bearing surfaces.
 * @returns The actual indexed model, exact slots and the checked finish pairing. */
function technicalStock(
  article: ArticleBuilder,
  controls: GalleryValues,
  level: 1 | 2,
  structural: (part: string) => boolean,
): SiteFabrication {
  const model = article.buildNative(controls, level);
  const { construction, geometry } = model;
  const slots = new Map(construction.slots.map((row) => [row.id, row]));
  const palette: Record<string, { rgb: number }> = {};
  const appearances: Record<string, string> = {};
  const substances: Record<string, string> = {};
  for (const [i, batch] of geometry.entries()) {
    const material = model.meshes[i];
    if (!material || material.material !== batch.id) throw Error("Unmatched technical finish");
    const appearance = newPrefix + "finish." + batch.id;
    const first = batch.surfaces[0];
    const slot = first && slots.get(first.slot);
    if (!slot?.substance.startsWith(nativeSubstances)) throw Error("Missing technical substrate");
    appearances[batch.id] = appearance;
    substances[batch.id] = slot.substance.slice(nativeSubstances.length);
    const [r, g, b] = material.color;
    palette[appearance] = {
      rgb: (Math.round(r * 255) << 16) | (Math.round(g * 255) << 8) | Math.round(b * 255),
    };
  }
  return {
    geometry,
    palette,
    appearances,
    substances,
    finishPrefix: newPrefix + "finish.",
    substancePrefix: nativeSubstances,
    slots: () => construction.slots,
    solidParts: new Set(
      construction.slots.filter(({ part }) => structural(part)).map(({ part }) => part),
    ),
  };
}

/** @param style - Appearance and remodeling parameters, independent of
 * whether powered refrigeration is available in this physical district. */
function coolingDials(style: SiteStyle, seed: number): GalleryValues {
  const p = sitePalette(style, seed);
  return {
    width: 670 + Math.round(220 * style.richness),
    height: 1450 + Math.round(420 * style.richness),
    depth: 550 + Math.round(130 * style.richness),
    doors: 1 + Math.round(style.richness),
    drawers: Math.round(3 * style.richness),
    display: Math.round(45 * style.period) / 100,
    sideRibs: Math.round(5 * style.period * style.richness),
    paint: p.cut,
    trim: p.accent,
    polish: Math.round(20 + 76 * style.richness) / 100,
  };
}

export const refrigeratorOffer: SiteAssetOffer = {
  name: "Refrigerator",
  label: refrigerator.name,
  slotNamespace: nativeNamespace,
  requiresTechnology: poweredCooling,
  // The same fitted-room provider can support all floor storage through
  // this interface. The new possible function is deliberately distinct.
  services: ["site:Storage", "props:" + refrigerationRole],
  parcel: { widthM: 1.1, depthM: 1.1 },
  survey(style, _floors, seed, level) {
    return technicalStock(
      refrigerator,
      coolingDials(style, seed),
      level,
      (part) =>
        part === "cabinet.insulation" ||
        (part.startsWith("doors.") && part.endsWith(".skin")) ||
        part.startsWith("drawers.front"),
    );
  },
  inspect(item, mesh) {
    // No naked ground fallback. A matched bay must separately prove the
    // actual host floor, elevation, clearance and aisle. The body itself
    // still has to present its true indexed bottom at that datum.
    return !!item.bay && !item.joint && bearsSiteDatum(mesh, "cabinet.insulation");
  },
};
