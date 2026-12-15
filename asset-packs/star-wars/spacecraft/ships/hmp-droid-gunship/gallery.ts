import type { AssetConstruction, GalleryBuilder, GalleryBuildContext, GalleryValues } from "@scenurgy/asset-sdk";
import { buildGalleryProvider, type GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import { controls, driveRating, eyeRating } from "./controls";
import { levels } from "../../shared/carrier-gallery";
import { hmpSymbols, paint, type Finish } from "./identity";
import { linkHmp } from "./builder";
import {
  hmpDefaults,
  hmpFields,
  decodeHmpParameters,
  type HmpControls as P,
} from "./parameters";

/** @param p - Artist pigments, wear, polish and independent emitters.
 * @returns Meter-scale stock properties; lamps are emitters, not painted
 * light spilling onto adjacent panels. Optics are externally opaque. */
export function hmpFinishes(p: P) {
  const wear = p.wear / 100,
    gloss = p.gloss / 100;
  const enamel = (rgb: number): GalleryFinish => ({
    rgb,
    stock: "enamel",
    stockStrength: 0.85,
    metallic: 0.16,
    roughness: 0.66 - 0.38 * gloss,
    weathering: wear,
    weatheringScale: 0.3,
    clearFinish: 0.34 * gloss,
  });
  const alloy = (rgb: number): GalleryFinish => ({
    rgb,
    stock: "metal",
    stockStrength: 0.73,
    metallic: 0.58,
    roughness: 0.63 - 0.26 * gloss,
    weathering: wear * 0.75,
    weatheringScale: 0.37,
  });
  const lamp = (rgb: number, level: number): GalleryFinish => ({
    rgb: level ? rgb : 0x282625,
    roughness: 0.38,
    emission: level,
  });
  const swatches: Record<Finish, GalleryFinish> = {
    hull:enamel(p.paint),cover:enamel(p.cover),trim:alloy(p.trim),
    accent:enamel(p.accent),stripe:enamel(p.stripe),logo:enamel(p.emblem),
    iron:alloy(0x424958),seam:alloy(0x181d25),
    glow:lamp(p.core,driveRating*p.driveLight/100),
    eye:lamp(p.iris,eyeRating*p.beacon/100),
  };
  return Object.fromEntries(Object.entries(swatches).map(([key,v])=>[paint(key as Finish),v]));
}
/** @returns Opt-in manifest; no changes to any previous World lock. */
export async function hmpInspectionManifest() {
  const { starWarsManifest } = await import("../../../worker-assets");
  return {
    ...starWarsManifest,
    version: "1.18.0-hmp.1",
    symbols: [...starWarsManifest.symbols, ...hmpSymbols],
  };
}
/** @param name - UI name. @param description - Intended use. @param patch - Editable changes.
 * @returns Fully specified controls. No geometry depends on a preset name. */
const preset = (name: string, description: string, patch: Partial<P> = {}) => ({
  name,
  description,
  values: { ...hmpDefaults, ...patch, lod: "near" },
});
export const hmpGallery = {
  id: "hmp-droid-gunship",
  name: "HMP droid gunship",
  category: "Vehicles",
  description:
    "Crewless Separatist saucer. Recessed crown, lit sensor eyes, folding outriggers and staggered ventral pods.",
  tags:["Star Wars","HMP","Droid","CIS","Separatist","Gunship","Spacecraft"],
  featured:true,
  fields:[...hmpFields,{key:"lod",label:"Geometry detail",group:"Representation",kind:"select",options:levels}],
  presets:[
    preset("HMP · Separatist", "Blue-grey field plates, low fins and a full ventral rack."),
    preset("Offline", "Dark emitters, clear underside and raised side leaves.", {
      beacon:0,driveLight:0,pods:0,deflection:64,wear:24,gloss:55,detailSeed:590,
    }),
    preset("Night patrol", "Dark graphite refit with cyan running lights and shorter racks.",{
      paint:0x536375,cover:0x69798a,accent:0x192d47,stripe:0x8c9aac,core:0x5bd9ff,
      deflection:29,pods:4,beam:105,crest:86,wear:42,detailSeed:197,
    }),
    preset("Salvage refit", "Weathered neutral plates, muted ochre crest and a single row.",{
      paint:0x988e81,cover:0xbcb4a9,accent:0x553e32,stripe:0x946844,marks:false,
      dome:108,cheek:106,pods:5,wear:94,complexity:91,detailSeed:231,comb:12,
    }),
  ],
  build:buildShip,
  buildGeometry:buildShip,
} satisfies GalleryBuilder;

/** @param values - Checked assignments from either Models or SpaceSim.
 * @param context - Camera-independent device geometry tier.
 * @returns The actual worker fabrication and retained pose overlay. */
async function buildShip(values:GalleryValues,context?:GalleryBuildContext) {
  const {lod="near",...raw} = values;
  const p = decodeHmpParameters(raw), r=p.length/100;
  let survey: AssetConstruction|undefined;
  const model = await buildGalleryProvider(
    await hmpInspectionManifest(),linkHmp,p,levels.findIndex(row=>row.value===lod),
    p.detailSeed,hmpFinishes(p),{min:[-r,-r,-r],max:[r,r,r]},"standard",
    construction=>{survey=construction;},context?.geometryQuality,
  );
  if (!survey) throw Error("Missing HMP survey");
  return controls(p,survey,model);
}
