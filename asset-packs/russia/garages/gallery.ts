import {
  withGalleryFracture,
  type GalleryBuilder,
  type GalleryPreset,
  type GalleryGeometryQuality,
  type GalleryValues,
} from "@scenurgy/asset-sdk";
import { previousExterior } from "../interiors/controls";
import { decodeGarage, fields, type Garage } from "./parameters";

/** @param name - Editable point in the design space.
 * @param description - Construction story. @param seed - Variation.
 * @param pins - Sparse edits. The survey receives no preset name. */
function preset(
  name: string,
  description: string,
  seed: number,
  pins: Partial<Garage>,
): GalleryPreset {
  return {
    name,
    description,
    values: { interior: false, ...decodeGarage(pins), lod: "near", seed },
  };
}
const presets = [
  preset(
    "Courtyard · Во дворе",
    "Separate gables, weathered red steel and mismatched repaints.",
    8307,
    { bays: 6, gate: "plate", rust: 0.77, number: 0, scatter: 0.71, flues: 0.11, drift: 0.65 },
  ),
  preset(
    "Silicate brick · ГСК",
    "Continuous pale brick party walls, rolled rear fall and streaked sheet steel.",
    831,
    {
      bays: 7,
      shell: "brick",
      wallColour: 0xd0c8ac,
      gauge: 0.21,
      seam: 0,
      width: 3.85,
      clearWidth: 2.83,
      roof: "shed",
      rise: 0.27,
      height: 2.61,
      number: 41,
      gate: "plate",
      rust: 0.85,
      flues: 0.25,
      gateColour: 0x67382d,
      accentColour: 0x33302a,
      scatter: 0.53,
    },
  ),
  preset(
    "Blue enamel · Стальной ряд",
    "Repeated blue-grey pressed steel leaves with folded corners.",
    101,
    {
      bays: 9,
      scatter: 0.1,
      gateColour: 0x657986,
      repairColour: 0x657486,
      accentColour: 0x506679,
      wallColour: 0x546b7a,
      roofColour: 0x545e66,
      verge: 0.09,
      wickets: 0,
      flues: 0,
      number: 0,
      rust: 0.13,
      repairs: 0.05,
      rise: 0.39,
      drift: 0.09,
    },
  ),
  preset(
    "Painted block · Пристройка",
    "Shared rendered enclosure with replacement gates and a narrow service panel.",
    8133,
    {
      bays: 4,
      shell: "plaster",
      wallColour: 0xc8b79d,
      gauge: 0.2,
      seam: 0,
      width: 3.69,
      gate: "plate",
      wickets: 0.86,
      gateColour: 0x874347,
      repairColour: 0x9b9988,
      accentColour: 0xa3adad,
      roof: "flat",
      verge: 0.28,
      vents: 1,
      number: 63,
      height: 2.55,
      rust: 0.26,
      grime: 0.47,
    },
  ),
  preset("Outbuilding · У дома", "A detached single garage with painted corrugated gates.", 621, {
    bays: 1,
    shell: "brick",
    wallColour: 0x985e49,
    width: 4.14,
    gauge: 0.24,
    clearWidth: 3.05,
    gate: "corrugated",
    gateColour: 0x456557,
    scatter: 0,
    rise: 0.76,
    number: 0,
    flues: 1,
    wickets: 0,
    rust: 0.15,
    grime: 0.12,
    repairs: 0,
  }),
  preset(
    "Service row · Боксы",
    "High precast bays with broad ribbed gates and louvred headers.",
    9821,
    {
      bays: 3,
      shell: "concrete",
      wallColour: 0x9a988f,
      gauge: 0.18,
      width: 4.78,
      depth: 7.45,
      seam: 0,
      roof: "shed",
      rise: 0.34,
      gate: "corrugated",
      wickets: 0,
      ribPitch: 0.17,
      number: 77,
      vents: 1,
      height: 3.5,
      clearHeight: 3.03,
      clearWidth: 4.06,
      gateColour: 0x465665,
      rust: 0.25,
    },
  ),
  preset(
    "Patina · Старый бокс",
    "A single oxide-red welded cell, repairs and a protruding flue.",
    43,
    {
      bays: 1,
      scatter: 0,
      gate: "plate",
      wickets: 1,
      gateColour: 0x86442f,
      flues: 1,
      rust: 1,
      grime: 0.68,
      fading: 0.34,
      number: 5,
      repairs: 0.96,
      sidePitch: 0.44,
      roofColour: 0x684331,
    },
  ),
];

/** @param values - Card controls without the editor-only damage toggle.
 * @param damage - Materialise breakable stock only on demand.
 * @param quality - Geometry budget, independent of LOD and material maps.
 * @returns A single-tier native model, not a sealed World instance. */
async function build(
  values: GalleryValues,
  damage = false,
  quality: GalleryGeometryQuality = "standard",
) {
  const { seed, lod, ...pins } = values,
    level = ["near", "mid", "far"].indexOf(String(lod));
  if (
    level < 0 ||
    typeof seed !== "number" ||
    !Number.isSafeInteger(seed) ||
    seed < 1 ||
    seed > 99999
  )
    throw RangeError("Invalid garage seed or level");
  const p = decodeGarage(pins);
  const [{ surveyGarages }, { garagePalette, garageTint, garageSubstances }, { project }] =
    await Promise.all([import("./survey"), import("./finishes"), import("../architecture")]);
  const { d, area } = surveyGarages(p, seed, level, true, undefined, quality);
  const model = project(
    d,
    garageSubstances(p),
    garagePalette(p),
    p.height,
    damage,
    "service",
    {
      Provider: "russia:garages",
      Bays: p.bays,
      Stock: p.shell,
      Roof: p.roof,
      LOD: level,
      "Footprint (m²)": Number(area.toFixed(2)),
    },
    garageTint(d, p),
    undefined,
    undefined,
    p.interior,
  );
  if (!p.interior) return model;
  const x = ((1 - p.bays) * p.width) / 2,
    z = p.depth / 2 - p.gauge - 0.42,
    y = p.slab + 1.52;
  return {
    ...model,
    cameraLocations: [
      {
        id: "bay",
        label: "Workshop",
        description: "Concrete pad and edge protection",
        eye: [x - 0.27, y, z],
        target: [x + 0.37, y - 0.62, -z],
        fov: 1.35,
        owners: ["bay1.rear"],
      },
      {
        id: "gate",
        label: "Open leaves",
        description: "Clear portal and steel frame",
        eye: [x + 0.48, y, -z],
        target: [x, y - 0.45, z],
        fov: 1.32,
        owners: ["bay1.lintel"],
      },
    ],
  } as const;
}

const card: GalleryBuilder = {
  id: "garages",
  name: "Garages · Гаражи",
  category: "Utility buildings",
  description:
    "One private garage or a cooperative row with separate gate mechanisms. Welded steel, shared brick, plaster or concrete shells and independent repainting.",
  tags: ["Garage", "Гараж", "Гаражи", "ГСК", "Кооператив", "Бокс", "Двор", "Russia", "Outbuilding"],
  fields: [
    {
      key: "lod",
      label: "Geometry detail",
      group: "Representation",
      kind: "select",
      options: [
        { value: "near", label: "Near" },
        { value: "mid", label: "Mid" },
        { value: "far", label: "Far" },
      ],
    },
    {
      key: "seed",
      label: "Variation seed",
      group: "Representation",
      kind: "range",
      min: 1,
      max: 99999,
      step: 1,
    },
    ...fields,
  ],
  presets,
  build,
};
// As in Historic, build the damage projection on the very same tessellation.
const at = (quality: GalleryGeometryQuality) =>
  withGalleryFracture(
    { ...previousExterior(card), geometryQuality: true, build: (v) => build(v, false, quality) },
    { buildEnabled: (v) => build(v, true, quality) },
  );
const base = at("standard");
export default [
  {
    ...base,
    buildGeometry(v, { geometryQuality }) {
      return (geometryQuality === "standard" ? base : at(geometryQuality)).build(v);
    },
  },
] satisfies GalleryBuilder[];
