import { checkedGalleryValues, type GalleryBuilder, type GalleryModel } from "@scenurgy/asset-sdk";
import {
  buildSkyline,
  circuitControls,
  fields,
  skyFields,
  switchedPower,
  take,
  wiring,
  type Circuit,
  type Lod,
} from "../buildings";
import { defaults } from "../buildings/controls";
import { buildCityTerrain } from "../terrain";
import { buildJediTempleExterior } from "../landmarks/jedi-temple";
import { surveyDistrict, sanctuary } from "./plan";
import { civicApproaches } from "./approaches";

const terrain = "Landscape · metres";
const controls = {
  rise: ["Skyline", "Tower rise · %", 65, 125, 100],
  seed: [terrain, "Terrace subdivision seed", 0, 65535, 27],
  coverage: [terrain, "Terrace density", 260, 820, 740],
  seam: [terrain, "Utility gap", 3, 30, 13],
  slope: [terrain, "Retaining taper · %", 0, 24, 9],
  baseY: [terrain, "Trench floor", -500, -100, -210],
  equipment: [terrain, "Rooftop equipment · %", 0, 100, 71],
  panelPitch: [terrain, "Plate texture repeat", 64, 300, 104],
  spanInterval: [terrain, "Skyway pitch", 200, 1000, 385],
} as const;
const nominal = defaults(controls);
export type CityRequest = typeof nominal &
  Circuit & { phase: number; visibility: number; lod: Lod };
const parameters = [...skyFields, ...fields(controls), ...fields(circuitControls)];
export const cityDefault: CityRequest = {
  ...nominal,
  ...wiring,
  phase: 0,
  lod: 0,
  visibility: 6800,
};

/** @param request - Complete metric, optical and display controls.
 * @returns Serializable Models projection. Layout and occupied window
 * identity are deliberately immutable between time-of-day presets. */
export function buildCoruscant(request: CityRequest = cityDefault): GalleryModel {
  checkedGalleryValues({ fields: parameters }, request);
  const { phase, visibility, lod, rise, seed, coverage, seam, baseY, panelPitch, spanInterval } =
    request;
  const time = phase / 100;
  const power = switchedPower(time, request.network);
  const { mounts, pads, clearances } = surveyDistrict(rise);
  const landscape = buildCityTerrain({
    pads,
    lod,
    power,
    seed,
    coverage,
    seam,
    baseY,
    panelPitch,
    spanInterval,
    slope: request.slope / 100,
    equipment: request.equipment / 100,
  });
  const towers = buildSkyline(mounts, take(request, wiring), time, lod, civicApproaches(pads, lod));
  const { x, y, z } = sanctuary;
  const temple = buildJediTempleExterior({
    x,
    y,
    z,
    width: 840,
    depth: 840,
    lod,
    power: Math.round(power * 100) / 100,
  });
  return {
    meshes: [...landscape.meshes, ...towers, ...temple.meshes],
    facts: {
      "Building addresses": mounts.length,
      "Overhanging civic roofs": mounts.filter((m) => m.profile.lip > 0).length,
      "Reserved pads": pads.length,
      ...Object.fromEntries(
        clearances.map(({ id, nearest }) => [
          "High-rise distance · " + id + " (m)",
          Math.floor(nearest),
        ]),
      ),
      Terraces: landscape.terraces.length,
      Crossings: landscape.spans.length,
      "Office power · %": Math.round(power * 100),
      "Jedi Temple · height": temple.height,
    },
    stage: {
      profile: "landscape",
      floor: "none",
      camera: [-45, 785, -2010, 40, 179, 520, 0.748],
      atmosphere: { phase: time, visibility },
    },
  };
}
export const coruscantGallery: GalleryBuilder = {
  id: "coruscant",
  name: "Coruscant · Senate District",
  category: "City / Districts",
  description:
    "Hand-composed metropolitan skyline, terraced undercity and two civic rotundas. Change the light without changing addresses.",
  tags: [
    "Star Wars",
    "architecture",
    "Coruscant",
    "city",
    "Корусант",
    "Корускант",
    "город",
    "мегаполис",
  ],
  heavy: true,
  previewImage: new URL("./day.jpg", import.meta.url).href,
  fields: parameters,
  presets: [
    {
      name: "Daylight",
      description: "High sun over the terraces and civic precinct.",
      values: cityDefault,
    },
    {
      name: "Golden hour",
      description: "Low raking light over the same rooftops.",
      values: { ...cityDefault, phase: 50 },
    },
    {
      name: "Night shift",
      description: "Aperture illumination, navigation lamps and live moonlight.",
      values: { ...cityDefault, phase: 100 },
    },
  ],
  build(input) {
    return buildCoruscant(checkedGalleryValues({ fields: parameters }, input) as CityRequest);
  },
};
