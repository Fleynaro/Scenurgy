import type {
  GalleryBuilder,
  GalleryGeometryQuality,
  GalleryPreset,
  GalleryValues,
} from "@scenurgy/asset-sdk";
import { decodeSaintBasil, stonePins, fields, type SaintBasil } from "./parameters";

/** @param pins - Low-level edits. @returns A fully resolved, reusable recipe. */
const example = (
  name: string,
  description: string,
  seed: number,
  pins: Partial<SaintBasil>,
): GalleryPreset => ({
  name,
  description,
  values: { interior: false, ...decodeSaintBasil(pins), seed, lod: "near", destructible: false },
});
const presets = [
  example(
    "Red Square · Покровский собор",
    "Polychrome enamel, the lower chapel and an open belfry.",
    1561,
    {},
  ),
  example(
    "Nine churches · Девять церквей",
    "Study of the nine main heads alone. A massing variant, not a historical reconstruction.",
    1555,
    { belfry: 0, chapel: 0, red: 0x9d3728, lines: 1.18, spacing: 16 },
  ),
  example(
    "Patina · Состаренная эмаль",
    "Reworked proportions and older, dulled metal and stone.",
    1832,
    {
      spacing: 17.5,
      diagonal: 0.91,
      tent: 22,
      minorRise: 13,
      capRise: 1.18,
      flute: 0.11,
      age: 0.42,
      wear: 0.37,
      rust: 0.58,
      haze: 0.41,
      grime: 0.29,
      broken: 0.08,
      red: 0xad4833,
    },
  ),
];
/** The close inspection budget is resolved before contact/damage. Never
 * attach the standard fracture ranges to a separately tessellated cap. */
async function build(values: GalleryValues, quality: GalleryGeometryQuality = "standard") {
  const { seed, lod, destructible = false, ...pins } = values,
    level = ["near", "mid", "far"].indexOf(String(lod));
  if (
    typeof seed !== "number" ||
    !Number.isSafeInteger(seed) ||
    seed < 1 ||
    seed > 99999 ||
    level < 0 ||
    typeof destructible !== "boolean"
  )
    throw Error("Invalid church inspection settings");
  const p = decodeSaintBasil(pins);
  const [
    { surveySaintBasil },
    { saintBasilPalette, substances },
    { churchTint },
    { project },
    { roundCores, smoothGores },
  ] = await Promise.all([
    import("./survey"),
    import("./finishes"),
    import("../church/finishes"),
    import("../architecture"),
    import("../church/projection"),
  ]);
  const { d, bearings, area } = surveySaintBasil(p, seed, level, true, undefined, quality);
  const result = project(
    d,
    substances(p),
    saintBasilPalette(p),
    4,
    destructible,
    "sacred",
    {
      Provider: "russia:saint-basil",
      LOD: level,
      Geometry: level ? "Distance" : quality,
      "Occupied masonry": new Set(bearings.map((a) => a.id)).size,
      "Main floor (m²)": Math.round(area),
      Windows: d.shapes.filter((a) => a.type === "WindowPane").length,
      Crosses: new Set(d.shapes.filter((a) => a.type === "Cross").map((a) => a.id)).size,
    },
    churchTint(d, stonePins(p)),
    destructible && !p.interior ? new Set(["podium.core"]) : undefined,
    undefined,
    p.interior,
  );
  if (!level && quality !== "eco") smoothGores(result, false);
  const model = destructible ? roundCores(d, result) : result;
  return p.interior ? { ...model, cameraLocations: (await import("./interior")).views(p) } : model;
}
const card: GalleryBuilder = {
  id: "saint-basil",
  name: "Saint Basil’s Cathedral · Собор Василия Блаженного",
  category: "Sacred architecture",
  description:
    "Nine churches over a common gallery on Red Square, with separate lower chapel, bell tower and vaulted approaches. Edit the masonry, skyline, spiral sheets, diamonds and enamels.",
  tags: [
    "Russia",
    "Москва",
    "Храм",
    "Покровский собор",
    "Красная площадь",
    "Покрова на Рву",
    "Moscow",
    "Saint Basil",
    "Intercession Cathedral",
    "Onion dome",
  ],
  featured: true,
  heavy: true,
  previewImage: new URL("./square.jpg", import.meta.url).href,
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
    { key: "destructible", label: "Destructible", kind: "toggle", group: "Simulation" },
  ],
  presets,
  geometryQuality: true,
  build,
  buildGeometry: (v, c) => build(v, c.geometryQuality),
};
export default [
  {
    ...card,
    previousSettings: [
      { fields: card.fields.filter((f) => f.key !== "interior"), additions: { interior: false } },
    ],
  },
] satisfies GalleryBuilder[];
