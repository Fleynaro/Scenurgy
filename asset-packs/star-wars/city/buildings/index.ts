import type { GalleryBuilder } from "@scenurgy/asset-sdk";
import { arcologies, spires, utilities } from "./recipes";
import { nominal, wiring, type Lod, type Circuit, type Section } from "./controls";
import { buildCityBuilding } from "./projection";
import { workshop, pickedControls } from "./workshop";

export { arcologies, spires, utilities, rotundas } from "./recipes";
export { circuitControls, fields, skyFields, wiring, switchedPower } from "./controls";
export { buildSkyline, buildCityBuilding, take, type Occurrence } from "./projection";
export type { Lod, Section, Circuit } from "./controls";
export type { Mount } from "./loft";

// Roof posts also occur on non-projecting terrace towers. Preserve those,
// but never offer projecting galleries, undercrofts or civic service decks.
const towerControls = pickedControls(
  "width",
  "depth",
  "height",
  "radius",
  "podium",
  "apron",
  "baseTop",
  "waist",
  "taper",
  "setback",
  "tiers",
  "jog",
  "belt",
  "band",
  "fins",
  "reach",
  "breadth",
  "alternate",
  "ribs",
  "ribRadius",
  "channels",
  "boss",
  "arch",
  "lug",
  "parapet",
  "posts",
  "postHeight",
  "crown",
  "curve",
  "truncation",
  "courses",
  "mast",
  "needles",
  "nub",
  "pitch",
  "module",
  "stripe",
  "phaseOffset",
  "face",
  "patina",
);
export type TowerProfile = Pick<Section, keyof typeof towerControls>;
const editor = workshop(towerControls);

/** @param section - A complete non-projecting loft, e.g. spires.lancet.
 * @returns Only the editable tower controls, never a civic conversion. */
export function towerProfile(section: Section): TowerProfile {
  if (section.lip !== 0) throw new RangeError("Use the projecting rotunda builder");
  return editor.admit(editor.select(section));
}

/** @param profile - Tower-only controls, including satellites and masts.
 * @param circuit - Glazing and shared power. @param phase - Day to night [0,1].
 * @param lod - Geometry detail tier. @returns One bounded tower projection. */
export function buildCityTower(
  profile: TowerProfile,
  circuit: Circuit = wiring,
  phase = 0,
  lod: Lod = 0,
) {
  const tower = editor.admit(profile);
  return buildCityBuilding({ ...nominal, ...tower, lip: 0 }, circuit, phase, lod);
}

const presets = [
  ["Arcology · vaulted exchange", arcologies.arcade],
  ["Spire · rounded lantern", spires.lantern],
  ["Spire · square forks", spires.split],
  ["Spire · repeater", spires.flare],
  ["Spire · pointed lancet", spires.lancet],
  ["Arcology · layered offices", arcologies.ledge],
  ["Arcology · radial terraces", arcologies.citadel],
  ["Arcology · narrow slab", arcologies.oblong],
  ["Services · relay drums", utilities.stack],
  ["Services · interchange", utilities.exchange],
] as const;
export const cityBuildingGallery: GalleryBuilder = {
  id: "city-building",
  name: "Coruscant · towers and arcologies",
  category: "City / Buildings",
  description:
    "Tower shafts, soaring spires, service buildings and ribbed arcologies. Edit the wings, flutes, roof and mast separately.",
  tags: [
    "Star Wars",
    "Coruscant",
    "architecture",
    "skyscraper",
    "tower",
    "spire",
    "небоскрёб",
    "Корусант",
    "Корускант",
    "здание",
    "шпиль",
    "башня",
  ],
  fields: editor.fields,
  presets: presets.map(([name, s]) => ({
    name,
    description: "Edit dimensions, sashes, tiers, outriggers and roof independently.",
    values: editor.values(s),
  })),
  build: editor.builder(buildCityTower),
};
