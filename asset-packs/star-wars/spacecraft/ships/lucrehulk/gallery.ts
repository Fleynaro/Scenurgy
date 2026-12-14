import type { GalleryBuilder } from "@scenurgy/asset-sdk";
import { buildGalleryProvider, type GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import { levels } from "../../shared/carrier-gallery";
import { platedAlloy } from "../../shared/plated-alloy";
import { lucrehulkSymbols, paint, type Finish } from "./identity";
import { linkLucrehulk } from "./builder";
import {
  lucrehulkDefaults,
  lucrehulkFields,
  decodeLucrehulkParameters,
  type LucrehulkControls as P,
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
 * geometry accepts a plain ring or coloured fleet bars independently of core markings. No scene colour, lamp halo or contact darkening in any pigment. */
export function lucrehulkFinishes(p: P) {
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
    band: enamel(pigment(p.enamel, p.accent, p.beltPaint)),
    mark: enamel(pigment(p.enamel, p.accent, p.corePaint)),
    badge: enamel(0xe4e8ed),
    deck: platedAlloy(0x76818d, polish, wear),
    cyan: lamp(p.lens, p.beaconLight),
    warm: lamp(p.signals, p.windowLight),
    glow: lamp(p.throat, p.driveLight),
  };
  return Object.fromEntries(Object.entries(swatches).map(([key, v]) => [paint(key as Finish), v]));
}
/** @returns Isolated Models vocabulary. Previously signed World saves
 * continue to use their exact pack edition without an implicit migration. */
export async function lucrehulkInspectionManifest() {
  const { starWarsManifest } = await import("../../../worker-assets");
  return {
    ...starWarsManifest,
    version: "1.18.0-lucrehulk.1",
    symbols: [...starWarsManifest.symbols, ...lucrehulkSymbols],
  };
}
/** @param name - Display only. @param description - Example intent.
 * @param patch - Editable differences. @returns Complete editor controls. */
const preset = (name: string, description: string, patch: Partial<P>) => ({
  name,
  description,
  values: { ...lucrehulkDefaults, ...patch, lod: "near" },
});
export const lucrehulkGallery = {
  id: "lucrehulk",
  name: "Lucrehulk-class battleship",
  category: "Vehicles",
  description:
    "An open carrier ring with paired hangars, a detachable Core Ship and articulated landing gear.",
  tags: [
    "Star Wars",
    "Trade Federation Battleship",
    "Separatist",
    "Core Ship",
    "Capital ship",
    "Spacecraft",
  ],
  featured: true,
  fields: [
    ...lucrehulkFields,
    {
      key: "lod",
      label: "Geometry detail",
      group: "Representation",
      kind: "select",
      options: levels,
    },
  ],
  presets: [
    preset("Trade Federation", "Grey hull, stowed feet and a docked Core Ship.", {}),
    preset("Separatist fleet", "Blue fleet arcs and running gear shrouds, triple drive bank.", {
      beltPaint: 97,
      corePaint: 98,
      insignia: true,
      towers: false,
      dishes: 1,
      accent: 0x234a99,
    }),
    preset("Release", "Carrier overhead; collar retracted and feet unfolding.", {
      release: 1,
      gear: 0.64,
    }),
    preset("Core Ship · landed", "Independent descent module on level supports.", {
      ring: false,
      gear: 1,
    }),
    preset("Core Ship · transit", "Same module with closed leg wells.", { ring: false }),
    preset("Open berth", "Ring without its Core Ship, docking arm at recovery reach.", {
      core: false,
    }),
    preset("Trade Federation · full beam", "Databank-width hull, blue squadron markings.", {
      diameter: 3009,
      beltPaint: 89,
      corePaint: 82,
      dishes: 2,
      insignia: true,
    }),
  ],
  /** @param values - Current editor picks. @returns SDK-checked ship meshes
   * in a scope sized for this capital ship, not the small-prop default. */
  async build(values) {
    const { lod = "near", ...raw } = values;
    const p = decodeLucrehulkParameters(raw),
      r = p.diameter;
    return buildGalleryProvider(
      await lucrehulkInspectionManifest(),
      linkLucrehulk,
      p,
      levels.findIndex((row) => row.value === lod),
      p.detailSeed,
      lucrehulkFinishes(p),
      { min: [-r, -r, -r], max: [r, r, r] },
    );
  },
} satisfies GalleryBuilder;
