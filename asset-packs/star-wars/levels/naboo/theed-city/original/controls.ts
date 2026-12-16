import { checkedGalleryValues, type GalleryField } from "@scenurgy/asset-sdk";
import { defaults as routeDefaults, type TheedControls } from "../controls";

/** Numeric controls change the dress, profile and depth of individual
 * components while preserving the surveyed streets and thresholds. For a
 * different composition, call the kit instead of silently moving rooms. */
export const originalDomains = {
  units: [30, 56, 0.5, 40, "Source units per metre", "Registration"],
  masonry: [0.05, 0.42, 0.01, 0.18, "Wall thickness (m)", "Stonework"],
  slab: [0.04, 0.36, 0.01, 0.16, "Street support (m)", "Stonework"],
  rim: [0.06, 0.31, 0.01, 0.16, "Opening trim (m)", "Stonework"],
  projection: [0.05, 0.45, 0.01, 0.19, "Projecting bands (m)", "Stonework"],
  quarry: [0, 0xffffff, 1, 0xd4aa7c, "Cut sandstone", "Palette"],
  facing: [0, 0xffffff, 1, 0xf2d6ad, "Pale tufa", "Palette"],
  brick: [0, 0xffffff, 1, 0xb7795b, "Fired brick", "Palette"],
  floor: [0, 0xffffff, 1, 0xe2d1b8, "Limestone flags", "Palette"],
  copper: [0, 0xffffff, 1, 0x428577, "Aged copper", "Palette"],
  crest: [0, 0xffffff, 1, 0x82302a, "Court standards", "Palette"],
  water: [0, 0xffffff, 1, 0x307e87, "River tint", "Palette"],
  grit: [0, 1, 0.01, 0.72, "Mineral grain", "Surfaces"],
  sheen: [0, 1, 0.01, 0.4, "Polish", "Surfaces"],
  door: [0, 1, 0.01, 1, "Opening at rest", "Doors"],
  relief: [1, 5, 1, 3, "Recesses per leaf", "Doors"],
  light: [0, 1, 0.01, 0.6, "Lantern emission", "Lighting"],
  phase: [0, 1, 0.01, 0.2, "Sky · day to night", "Lighting"],
  dome: [0.68, 1.35, 0.01, 1, "Cupola rise", "Skyline"],
  crown: [0, 1, 1, 1, "Roof finials", "Skyline"],
  foliage: [0, 1, 0.01, 1, "Tree coverage", "Greenery"],
  stems: [0.7, 1.3, 0.01, 1, "Tree height", "Greenery"],
  seed: [0, 65535, 1, 73, "Planting seed", "Greenery"],
  lod: [0, 2, 1, 0, "LOD · near to far", "Inspection"],
} as const;
export type OriginalControls = { readonly [K in keyof typeof originalDomains]: number };
export const originalFields = Object.entries(originalDomains).map(
  ([key, [min, max, step, , label, group]]): GalleryField => ({
    key,
    kind: "range",
    min,
    max,
    step,
    label,
    group,
    ...(max === 0xffffff ? { display: "color" } : {}),
  }),
);
export const originalDefaults = Object.fromEntries(
  Object.entries(originalDomains).map(([name, s]) => [name, s[3]]),
) as OriginalControls;
export function resolveOriginal(changes: Partial<OriginalControls> = {}): OriginalControls {
  return checkedGalleryValues(
    { fields: originalFields },
    { ...originalDefaults, ...changes },
  ) as OriginalControls;
}
export function workshop(c: OriginalControls): TheedControls {
  return {
    ...routeDefaults,
    seed: c.seed,
    open: c.door,
    coffers: c.relief,
    crown: c.dome,
    lantern: c.crown,
    growth: c.stems,
    stone: c.quarry,
    trim: c.facing,
    roof: c.copper,
    tile: c.brick,
    banner: c.crest,
    pool: c.water,
    patina: c.grit,
    polish: c.sheen,
    lamps: c.light,
    phase: c.phase,
    lod: c.lod,
  };
}
