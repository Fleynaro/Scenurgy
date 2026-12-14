import { siteAssetPack, siteNativeGround, sitePalette } from "@scenurgy/settlement-pack";
import type { SiteStyle } from "@scenurgy/settlement-pack";
import condenser from "./condenser";
import hydrant from "./hydrant";
import cabinet from "./service-cabinet";
import pole from "./service-pole";
import stand from "./water-stand";

const prefix = "utility-fixtures:";
/** @param style - Local installed finish axes. @param seed - Owner-specific colour variation.
 * @returns Native coatings only; a seeded body cannot create a live power or water system. */
function finish(style: SiteStyle, seed: number) {
  const p = sitePalette(style, seed);
  return {
    body: p.metal,
    trim: p.accent,
    wear: Math.round(78 - style.richness * 65) / 100,
    gloss: Math.round(14 + style.richness * 59) / 100,
  };
}

/** Stand-alone utility bodies whose support really is grade. Covers and grates
 * require pavement insets, and pipes require terminals; those are not dry props. */
export default siteAssetPack(
  "utility-fixtures",
  "1.0.0",
  { EquipmentShell: "Outdoor service equipment shell", WaterFixture: "Static water fixture" },
  [
    siteNativeGround(hydrant.native, {
      name: "Hydrant",
      label: "Capped street hydrant",
      services: [prefix + "WaterFixture"],
      parcel: { widthM: 1, depthM: 1, affinity: { period: 0.64, richness: 0.52 } },
      settings(style, seed) {
        return {
          ...finish(style, seed),
          body: style.period < 0.57 ? 0x9f422e : 0xcd4c31,
          ribs: Math.round(16 * (1 - style.period)),
        };
      },
    }),
    siteNativeGround(stand.native, {
      name: "WaterStand",
      label: "Outdoor tap pedestal",
      services: [prefix + "WaterFixture"],
      useApproach: true,
      parcel: { widthM: 1.7, depthM: 1.9, affinity: { period: 0.27, richness: 0.47 } },
      settings(style, seed) {
        return {
          ...finish(style, seed),
          column: style.period > 0.53 ? "body" : "stone",
          stone: sitePalette(style, seed).stone,
          flutes: Math.round(17 * style.richness * (1 - style.period)),
        };
      },
    }),
    siteNativeGround(cabinet.native, {
      name: "ServiceCabinet",
      label: "Outdoor service cabinet",
      services: [prefix + "EquipmentShell"],
      parcel: { widthM: 1.7, depthM: 1.3, affinity: { period: 0.73, richness: 0.43 } },
      settings: finish,
    }),
    siteNativeGround(pole.native, {
      name: "UtilityPole",
      label: "Utility pole with insulators",
      services: [prefix + "EquipmentShell"],
      parcel: { widthM: 3.3, depthM: 1.4, affinity: { period: 0.39, richness: 0.36 } },
      settings(style, seed) {
        return {
          ...finish(style, seed),
          stock: style.period < 0.57 ? "wood" : "body",
          wood: sitePalette(style, seed).wood,
          collars: 1 + Math.round(3 * style.richness),
        };
      },
    }),
    siteNativeGround(condenser.native, {
      name: "Condenser",
      label: "Grade-mounted condenser shell",
      services: [prefix + "EquipmentShell"],
      parcel: { widthM: 2.2, depthM: 1.2, affinity: { period: 0.81, richness: 0.47 } },
      settings: finish,
    }),
  ],
);
