import type { GalleryBuilder } from "@scenurgy/asset-sdk";
import { nominal, wiring, type Section, type Circuit, type Lod } from "../buildings/controls";
import { buildCityBuilding } from "../buildings/projection";
import { pickedControls, workshop } from "../buildings/workshop";
import { rotundas } from "./recipes";
export { rotundas } from "./recipes";

// An elliptical drum with a projecting upper gallery. No satellite towers,
// fin decoration or spire controls are silently accepted in this family.
const drum = "Rotunda · drum & vault";
const rotundaControls = {
  ...pickedControls(
    "width",
    "depth",
    "height",
    "podium",
    "apron",
    "pilasters",
    "rails",
    "stairs",
    "baseTop",
    "waist",
    "taper",
    "setback",
    "tiers",
    "jog",
    "belt",
    "band",
    "parapet",
    "posts",
    "postHeight",
    "lock",
    "crown",
    "knuckle",
    "apronBay",
    "setbackRoof",
    "fascia",
    "clips",
    "lanternRise",
    "curve",
    "truncation",
    "courses",
    "pitch",
    "module",
    "stripe",
    "phaseOffset",
    "face",
  ),
  radius: [drum, "Drum roundness · %", 65, 100, 100],
  lip: [drum, "Gallery projection · %", 1, 100, 74],
} as const;
export type RotundaProfile = Pick<Section, keyof typeof rotundaControls>;
const editor = workshop(rotundaControls);
const recipes = [
  [
    "Civic · elevated rotunda",
    rotundas.senate,
    "Raised Senate chamber on a narrow gallery with paired cantilever braces.",
  ],
  [
    "Civic · terraced forum",
    rotundas.forum,
    "Low civic forum with annular terraces, recessed belts and stepped approaches.",
  ],
] as const;

/** @param section - An existing civic section, e.g. rotundas.forum.
 * @returns The editable controls for a radial chamber. */
export function civicProfile(section: Section): RotundaProfile {
  return editor.admit(editor.select(section));
}

/** @param profile - Drum, service galleries, roof courses and braced frame.
 * @param circuit - Glazing and shared power. @param phase - Day to night [0,1].
 * @param lod - Geometry detail tier. @returns A projected civic rotunda.
 * Disabled spire and satellite controls belong to the section compiler;
 * they are neither accepted from the editor nor inferred from a label. */
export function buildCityRotunda(
  profile: RotundaProfile,
  circuit: Circuit = wiring,
  phase = 0,
  lod: Lod = 0,
) {
  const civic = editor.admit(profile);
  return buildCityBuilding(
    { ...nominal, ...civic, arch: 0, ribs: 0, fins: 0, lug: 0, mast: 0, nub: 0, needles: 1 },
    circuit,
    phase,
    lod,
  );
}

export const cityRotundaGallery: GalleryBuilder = {
  id: "city-rotunda",
  name: "Coruscant · civic rotundas",
  category: "City / Civic landmarks",
  description:
    "Senate chambers and terraced forums. Shape the drum, projecting canopy, gallery piers and tiered roof independently.",
  tags: [
    "Star Wars",
    "Coruscant",
    "Senate",
    "rotunda",
    "forum",
    "dome",
    "mushroom",
    "Корусант",
    "Корускант",
    "сенат",
    "гриб",
    "ротонда",
    "купол",
    "форум",
  ],
  fields: editor.fields,
  presets: recipes.map(([name, section, description]) => ({
    name,
    description,
    previousModelId: "city-building",
    values: editor.values(section),
  })),
  build: editor.builder(buildCityRotunda),
};
