import type { GalleryBuilder } from "@scenurgy/asset-sdk";
import { buildGalleryProvider, type GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import { galleryArticulation } from "../../shared/articulation";
import { levels } from "../../shared/carrier-gallery";
import { cr90Symbols, paint, type Finish } from "./identity";
import { linkCr90 } from "./builder";
import { axle, dimensions } from "./drawing";
import {
  cr90Defaults,
  cr90Fields,
  decodeCr90Parameters,
  type Cr90Controls as P,
} from "./parameters";

/** @param p - Artist pigments, wear, polish and independent emitters.
 * @returns Meter-scale stock properties; lamps are emitters, not painted
 * light spilling onto adjacent panels. Optics are externally opaque. */
export function cr90Finishes(p: P) {
  const wear = p.wear / 100,
    gloss = p.gloss / 100;
  const enamel = (rgb: number): GalleryFinish => ({
    rgb,
    stock: "enamel",
    stockStrength: 0.85,
    metallic: 0.16,
    roughness: 0.66 - 0.38 * gloss,
    weathering: wear,
    weatheringScale: 0.53,
    clearFinish: 0.34 * gloss,
  });
  const alloy = (rgb: number): GalleryFinish => ({
    rgb,
    stock: "metal",
    stockStrength: 0.73,
    metallic: 0.58,
    roughness: 0.63 - 0.26 * gloss,
    weathering: wear * 0.75,
    weatheringScale: 0.71,
  });
  const lamp = (rgb: number, level: number): GalleryFinish => ({
    rgb: level ? rgb : 0x282625,
    roughness: 0.38,
    emission: level * 0.025,
  });
  const swatches: Record<Finish, GalleryFinish> = {
    hull: enamel(p.paint),
    cover: enamel(p.ivory),
    accent: enamel(p.accent),
    trim: alloy(p.trim),
    iron: alloy(0x5a5a59),
    seam: alloy(0x313233),
    glass: { rgb: p.glass, roughness: 0.16, metallic: 0.31, clearFinish: 0.58 },
    // Use a hotter inner disk and a separate illuminated annulus;
    // each is a real face and neither casts a painted halo on metal.
    glow: lamp(p.core, p.driveLight),
    corona: lamp(p.core, p.driveLight * 0.38),
    lamp: lamp(0xffc687, p.beacon),
  };
  return Object.fromEntries(Object.entries(swatches).map(([key, v]) => [paint(key as Finish), v]));
}
/** @returns Opt-in manifest; no changes to any previous World lock. */
export async function cr90InspectionManifest() {
  const { starWarsManifest } = await import("../../../worker-assets");
  return {
    ...starWarsManifest,
    version: "1.18.0-cr90.1",
    symbols: [...starWarsManifest.symbols, ...cr90Symbols],
  };
}
/** @param name - UI name. @param description - Intended use. @param patch - Editable changes.
 * @returns Fully specified controls. No geometry depends on a preset name. */
const preset = (name: string, description: string, patch: Partial<P> = {}) => ({
  name,
  description,
  values: { ...cr90Defaults, ...patch, lod: "near" },
});
export const cr90Gallery = {
  id: "cr90",
  name: "CR90 corvette · Tantive IV",
  category: "Vehicles",
  description:
    "Corellian blockade runner with a transverse bridge, twin service collars and eleven individually sleeved drives.",
  tags: [
    "Star Wars",
    "Tantive IV",
    "CR90",
    "CR-90",
    "Rebel Alliance",
    "Blockade runner",
    "Corellian Corvette",
    "Spacecraft",
  ],
  featured: true,
  fields: [
    ...cr90Fields,
    {
      key: "lod",
      label: "Geometry detail",
      group: "Representation",
      kind: "select",
      options: levels,
    },
  ],
  presets: [
    preset("Tantive IV", "Weathered ivory and red, Episode IV silhouette."),
    preset("Studio inspection", "Cold, unlit drives and beacons, revealing the recessed throats.", {
      driveLight: 0,
      beacon: 0,
    }),
    preset(
      "Civil dispatch",
      "Shorter blue refit with fewer escape pods, broader bridge and no aerial.",
      {
        length: 11000,
        beam: 112,
        bridge: 114,
        taper: 77,
        accent: 0x37628c,
        wear: 24,
        detailSeed: 491,
        receiver: false,
        pods: 3,
        stripe: false,
        lines: false,
        core: 0x70d5ff,
      },
    ),
  ],
  /** @param values - Editor settings. @returns Real worker projection plus
   * one retained bearing around the installed mast, not a regeneration. */
  async build(values) {
    const { lod = "near", ...raw } = values,
      p = decodeCr90Parameters(raw),
      r = p.length / 100;
    const motion = galleryArticulation(
      p.receiver
        ? [
            {
              id: "receiver",
              label: "Communications array",
              initial: 0,
              durationTicks: 100,
              motions: [
                {
                  root: "turntable",
                  kind: "hinge",
                  pivot: dimensions(p).metric([0, 11, axle]),
                  axis: [0, 1, 0],
                  radians: Math.PI * 1.5,
                },
              ],
            },
          ]
        : [],
    );
    const model = await buildGalleryProvider(
      await cr90InspectionManifest(),
      linkCr90,
      p,
      levels.findIndex((row) => row.value === lod),
      p.detailSeed,
      cr90Finishes(p),
      { min: [-r, -r, -r], max: [r, r, r] },
      "standard",
      (construction) => {
        motion.capture(construction);
      },
    );
    return motion.publish(model);
  },
} satisfies GalleryBuilder;
