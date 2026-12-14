import { checkedGalleryValues, type GalleryBuilder, type GalleryField } from "@scenurgy/asset-sdk";
import { buildCityTerrain } from "./build";
export { buildCityTerrain } from "./build";
export type { TerrainRequest, TerrainPad, PlanPoint, Avenue, Deck, Span } from "./survey";

/** Each row contains the editor title, inclusive bounds and default.
 * Percentages are decoded on this boundary only; the geometry works
 * entirely in metres, degrees and normalized linear fractions. */
const inputs = {
  seed: ["Survey seed", 0, 65535, 27],
  coverage: ["Structural compartments", 80, 820, 740],
  concentration: ["District concentration · %", 0, 80, 64],
  radiusX: ["Half-width · m", 1800, 8400, 5400],
  radiusZ: ["Half-depth · m", 1800, 8400, 5400],
  baseY: ["Undercity floor · m", -500, -100, -210],
  seam: ["Secondary cuts · m", 3, 30, 13],
  slope: ["Retaining undercut · %", 0, 24, 9],
  equipment: ["Roof plant density · %", 0, 100, 56],
  panelPitch: ["Sheet repeat · m", 64, 300, 128],
  spanInterval: ["Crossing pitch · m", 200, 1000, 480],
  power: ["Beacon circuit · %", 0, 100, 12],
  lod: ["Geometry LOD", 0, 2, 0],
} as const;
const fields: GalleryField[] = Object.entries(inputs).map(([key, [label, min, max]]) => ({
  key,
  label,
  min,
  max,
  kind: "range",
  step: 1,
  group: "Urban terrain",
}));
fields.push(
  { key: "cuts", label: "Open arterial trenches", kind: "toggle" },
  { key: "bridges", label: "Connect matching banks", kind: "toggle" },
  { key: "bearings", label: "Show example foundations", kind: "toggle" },
);
const defaults = {
  ...Object.fromEntries(Object.entries(inputs).map(([key, v]) => [key, v[3]])),
  cuts: true,
  bridges: true,
  bearings: true,
};

/** Standalone Models projection. Presets use the same compilers as a
 * skyline; sample foundations are unoccupied and deliberately reversible. */
export const cityTerrainGallery: GalleryBuilder = {
  id: "coruscant-terrain",
  name: "Coruscant · urban strata",
  category: "City / Terrain",
  description:
    "Cross-cut retaining terraces, elevated crossings, machine decks and reserved tower plazas. The building layer is intentionally absent.",
  tags: [
    "Star Wars",
    "Coruscant",
    "City",
    "Undercity",
    "Infrastructure",
    "Skybridge",
    "Корусант",
    "город",
  ],
  heavy: true,
  previewImage: new URL("./plazas.jpg", import.meta.url).href,
  fields,
  presets: [
    {
      name: "Senate District · foundations",
      description: "Open mounting plazas over stepped service levels.",
      values: defaults,
    },
    {
      name: "Industrial canyon",
      description: "Deeper cuttings, tight seams, frequent bridges and bright roof signals.",
      values: {
        ...defaults,
        bearings: false,
        seed: 341,
        baseY: -320,
        slope: 16,
        seam: 7,
        coverage: 802,
        equipment: 88,
        power: 94,
        panelPitch: 83,
        spanInterval: 315,
      },
    },
    {
      name: "Unbroken plate",
      description: "No through trenches or mounted structures, fewer raised roof enclosures.",
      values: {
        ...defaults,
        cuts: false,
        bearings: false,
        seed: 3127,
        baseY: -153,
        seam: 19,
        coverage: 453,
        equipment: 15,
        panelPitch: 186,
      },
    },
  ],
  build(values) {
    const v = checkedGalleryValues({ fields }, values);
    const radiusX = Number(v.radiusX),
      radiusZ = Number(v.radiusZ);
    const terrain = buildCityTerrain({
      lod: v.lod === 0 ? 0 : v.lod === 1 ? 1 : 2,
      seed: Number(v.seed),
      bounds: [radiusX, radiusZ],
      coverage: Number(v.coverage),
      concentration: Number(v.concentration) / 100,
      baseY: Number(v.baseY),
      seam: Number(v.seam),
      slope: Number(v.slope) / 100,
      equipment: Number(v.equipment) / 100,
      panelPitch: Number(v.panelPitch),
      power: Number(v.power) / 100,
      spanInterval: v.bridges ? Number(v.spanInterval) : 0,
      ...(v.cuts ? {} : { avenues: [] }),
      pads: v.bearings
        ? [
            { id: "forum", x: -395, z: 315, width: 520, depth: 470, y: 10 },
            { id: "exchange", x: 320, z: -427, width: 386, depth: 298, y: 27 },
            { id: "terminal", x: 575, z: 259, width: 287, depth: 276, y: 8 },
          ]
        : [],
    });
    return {
      meshes: terrain.meshes,
      facts: {
        "Mounting plazas": terrain.pads.length,
        "Terrace plates": terrain.terraces.length,
        "Matched crossings": terrain.spans.length,
      },
      stage: {
        profile: "landscape",
        floor: "none",
        sky: "day",
        camera: [-528, 805, -1125, 0, -90, 70, 0.91],
      },
    };
  },
};
