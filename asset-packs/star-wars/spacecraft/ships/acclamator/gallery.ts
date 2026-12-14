import type { GalleryBuilder } from "@scenurgy/asset-sdk";
import { buildGalleryProvider, type GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import { levels } from "../../shared/carrier-gallery";
import { platedAlloy } from "../../shared/plated-alloy";
import { acclamatorSymbols, paint, type Finish } from "./identity";
import { linkAcclamator } from "./builder";
import {
  acclamatorDefaults,
  acclamatorFields,
  decodeAcclamatorParameters,
  type AcclamatorControls as P,
} from "./parameters";

/** @param stock - Unpainted pigment, sRGB8. @param colour - Applied pigment.
 * @param coverage - Percent coverage. @returns Packed workshop colour;
 * interpolation is in pigment channels, never an illumination computation. */
function pigment(stock: number, colour: number, coverage: number) {
  const channel = (shift: number) =>
    Math.round(
      (((stock >>> shift) & 255) * (100 - coverage) + ((colour >>> shift) & 255) * coverage) / 100,
    );
  return (channel(16) << 16) | (channel(8) << 8) | channel(0);
}
/** @param p - Independent finish controls. @returns PBR inventory. The same
 * geometry accepts a muted nose stripe, bare lower plating and coloured wings
 * together. No scene colour, lamp halo or contact darkening in any pigment. */
export function acclamatorFinishes(p: P) {
  const wear = p.wear / 100,
    polish = p.polish / 100;
  const enamel = (rgb: number): GalleryFinish => ({
    rgb,
    metallic: 0.18,
    roughness: 0.66 - 0.35 * polish,
    weathering: wear,
    weatheringScale: 0.37,
    clearFinish: polish * 0.42,
  });
  const lamp = (rgb: number, level: number): GalleryFinish => ({
    rgb: level > 0 ? rgb : 0x1c2a34,
    roughness: 0.21,
    metallic: 0.08,
    emission: level * 0.029,
  });
  const swatches: Record<Finish, GalleryFinish> = {
    shell: enamel(p.enamel),
    light: enamel(pigment(p.enamel, 0xffffff, 12)),
    plate: enamel(p.repair),
    rim: enamel(p.trim),
    nickel: platedAlloy(0x999792, polish, wear),
    joint: platedAlloy(0x41454b, polish, wear),
    graphite: { rgb: 0x44494b, metallic: 0.44, roughness: 0.53 },
    recess: { rgb: 0x242b31, roughness: 0.7, metallic: 0.23 },
    spine: enamel(pigment(p.repair, p.accent, p.dorsalPaint)),
    keel: enamel(pigment(p.enamel, p.accent, p.ventralPaint)),
    band: enamel(pigment(p.enamel, p.accent, p.shoulderPaint)),
    bandPanel: enamel(pigment(p.repair, p.accent, p.shoulderPaint * 0.63)),
    circle: enamel(p.accent),
    disc: enamel(p.centre),
    glass: lamp(p.glazing, p.glassLight),
    cyan: lamp(p.signals, p.beltLight),
    warm: lamp(0xffbd60, p.beltLight * 0.89),
    glow: lamp(p.throat, p.driveLight),
  };
  return Object.fromEntries(Object.entries(swatches).map(([key, v]) => [paint(key as Finish), v]));
}
/** @returns Isolated Models vocabulary. Previously signed World saves
 * continue to use their exact pack edition without an implicit migration. */
export async function acclamatorInspectionManifest() {
  const { starWarsManifest } = await import("../../../worker-assets");
  return {
    ...starWarsManifest,
    // Sparse braces change the prepared owner graph. Use a different
    // inspection digest so old dense-belt recipes cannot cross this boundary.
    version: "1.18.0-acclamator.2",
    symbols: [...starWarsManifest.symbols, ...acclamatorSymbols],
  };
}
/** @param name - Display only. @param description - Example intent.
 * @param patch - Editable differences. @returns Complete editor controls. */
const preset = (name: string, description: string, patch: Partial<P>) => ({
  name,
  description,
  values: { ...acclamatorDefaults, ...patch, lod: "near" },
});
export const acclamatorGallery = {
  id: "acclamator",
  name: "Acclamator-class assault ship",
  category: "Vehicles",
  description:
    "Republic troop transport with a single swept command pod, exposed flank galleries and a deep ventral chine.",
  tags: [
    "Star Wars",
    "Republic",
    "Acclamator-class Star Destroyer",
    "Capital ship",
    "Transport",
    "Spacecraft",
  ],
  featured: true,
  fields: [
    ...acclamatorFields,
    {
      key: "lod",
      label: "Geometry detail",
      group: "Representation",
      kind: "select",
      options: levels,
    },
  ],
  presets: [
    preset(
      "Republic · red",
      "Red central trunk, paired wing bars, gold roundels and a red keel stripe.",
      {},
    ),
    preset("Unmarked · grey", "The same transport in plain grey armour without fleet markings.", {
      dorsalPaint: 0,
      shoulderPaint: 0,
      ventralPaint: 0,
      roundels: false,
    }),
    preset(
      "Patrol · cobalt",
      "A narrow, shorter hull with a high tower, three blue bars and no auxiliary engines.",
      {
        length: 624,
        beam: 402,
        shoulder: -115,
        neckHeight: 56,
        capsuleLength: 127,
        auxiliaries: false,
        barCount: 3,
        accent: 0x285e80,
        dorsalPaint: 35,
        ventralPaint: 0,
        roundels: false,
        polish: 68,
        detailSeed: 433,
        driveLight: 45,
      },
    ),
  ],
  /** @param values - Current editor picks. @returns SDK-checked ship meshes
   * in a scope sized for this capital ship, not the small-prop default. */
  async build(values) {
    const { lod = "near", ...raw } = values;
    const p = decodeAcclamatorParameters(raw),
      r = p.length;
    return buildGalleryProvider(
      await acclamatorInspectionManifest(),
      linkAcclamator,
      p,
      levels.findIndex((row) => row.value === lod),
      p.detailSeed,
      acclamatorFinishes(p),
      { min: [-r, -r, -r], max: [r, r, r] },
    );
  },
} satisfies GalleryBuilder;
