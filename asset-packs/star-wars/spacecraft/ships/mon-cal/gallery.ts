import type {
  GalleryBuilder,
  GalleryMesh,
  GalleryValues,
  GalleryGeometryQuality,
  GalleryTextureQuality,
} from "@scenurgy/asset-sdk";
import { parseSymbol } from "@scenurgy/contracts";
import { MonCalMetal } from "./drawing";
import { cruises } from "./profiles";
import { monCalBay, type Detail } from "./surface";
import { ceramicMapping, enamelTile } from "./stock";

const stock = {
  length: 1200,
  breadth: 100,
  tint: 0xd3d3dd,
  wear: 73,
  finishSeed: 1983,
  field: true,
  lod: "near",
  relief: 100,
  occupancy: 75,
  rake: 0,
  reach: 54,
  glow: 100,
};
const levels = [
  { value: "near", label: "Near" },
  { value: "mid", label: "Medium" },
  { value: "far", label: "Far" },
] as const;
const range = (key: string, label: string, min: number, max: number, step = 1) =>
  ({ key, label, kind: "range", min, max, step }) as const;
const rgb = (packed: number): GalleryMesh["color"] => [
  ((packed >> 16) & 255) / 255,
  ((packed >> 8) & 255) / 255,
  (packed & 255) / 255,
];

/** Use a single path for the default card and interactive material/mesh
 * comparisons. @param values - Preset or independent inspector overrides.
 * @param geometryQuality - Near geometry density. @param quality - Pigment tier. */
function assemble(
  values: GalleryValues,
  geometryQuality: GalleryGeometryQuality,
  quality: GalleryTextureQuality,
): ReturnType<GalleryBuilder["build"]> {
  const level = levels.findIndex((x) => x.value === (values.lod ?? stock.lod));
  const field = values.field ?? stock.field;
  if (level < 0 || typeof field !== "boolean") throw new RangeError("Invalid MC80 representation");
  const number = (key: keyof typeof stock, lo: number, hi: number) => {
    const v = values[key] ?? stock[key];
    if (typeof v !== "number" || !Number.isInteger(v) || v < lo || v > hi)
      throw new RangeError("Invalid MC80 " + key);
    return v;
  };
  const lengthMetres = number("length", 800, 1800);
  const width = number("breadth", 80, 130) / 100;
  const seed = number("finishSeed", 0, 65535);
  const tint = number("tint", 0, 0xffffff);
  const wear = number("wear", 0, 100) / 100;
  const glow = number("glow", 0, 140) / 100;
  const style = "mc80-liberty";
  const bay = monCalBay(cruises[style]);
  const tile = quality !== "eco" ? enamelTile(seed, wear, quality, level as Detail) : null;
  const model = new MonCalMetal(
    {
      style,
      field,
      lengthMetres,
      width,
      geometryQuality,
      seed,
      relief: number("relief", 70, 130) / 100,
      occupancy: number("occupancy", 0, 100) / 100,
      rake: number("rake", -2, 4),
      reach: number("reach", 0, 100) / 100,
    },
    level as Detail,
  );
  const meshes = model.skin().map((batch): GalleryMesh => {
    const f = batch.id.split(".").at(-1);
    const optical = f === "hangar-field",
      bayStock = f === "bay-floor",
      rim = f === "bay-rim",
      engine = f === "engine-glow",
      core = f === "core",
      pane = f === "window";
    const inset = f === "inset",
      plate = f === "plate",
      alloy = f === "rim-metal",
      ceramic = f === "ceramic";
    const material = optical
      ? "field"
      : bayStock
        ? "hangar"
        : rim
          ? "rim"
          : engine
            ? "engine"
            : core
              ? "drive-rings"
              : pane
                ? "pane"
                : inset
                  ? "inset"
                  : plate
                    ? "repair"
                    : alloy
                      ? "alloy"
                      : ceramic
                        ? "ceramic"
                        : "paint";
    const shade = optical
      ? 0x346dc7
      : bayStock
        ? 0x727479
        : rim
          ? 0x86ccff
          : engine
            ? 0x98dbfc
            : core
              ? 0xebffff
              : pane
                ? 0xb9deee
                : inset
                  ? 0x41434b
                  : alloy
                    ? 0x939598
                    : tint;
    const color = rgb(shade),
      factor = plate ? 0.95 : ceramic ? 0.888 : 1;
    return {
      part: optical ? "bay-field" : bayStock ? "bay" : rim ? "bay-rim" : "main",
      material: parseSymbol("star-wars:mc80." + material, "/mc80/material"),
      positions: batch.positions,
      normals: batch.normals,
      indices: batch.indices,
      surfaces: batch.surfaces.map((s) => ({ ...s, part: s.slot.slice(0, s.slot.indexOf(".")) })),
      color: [color[0] * factor, color[1] * factor, color[2] * factor],
      ...(tile && !optical && !rim && !core && !pane && !engine && !bayStock && !alloy && !inset
        ? { surfaceMap: ceramicMapping(tile, batch.positions, lengthMetres) }
        : {}),
      ...(optical
        ? { opacity: 0.39, emission: 1.13, metallic: 0, roughness: 0.39 }
        : rim || engine || core || pane
          ? {
              emission: rim ? 1.95 : pane ? 2.25 : glow * (core ? 2.87 : 1.67),
              metallic: 0,
              roughness: 0.37,
            }
          : {
              stock: "enamel",
              metallic: alloy ? 0.7 : inset ? 0.49 : 0.28,
              roughness: alloy ? 0.47 : 0.65,
              weathering: wear,
            }),
    };
  });
  return {
    presentation: "space",
    stage: { profile: "orbit" },
    meshes,
    facts: {
      "Bay width (m)": bay.mouth.width * lengthMetres * 0.01,
      "Bay minimum height (m)": bay.mouth.height * lengthMetres * 0.01,
    },
  };
}

export const mc80Gallery: GalleryBuilder = {
  id: "mc80",
  name: "MC80 � Liberty",
  category: "Vehicles",
  featured: true,
  description:
    "Mon Calamari cruiser with a recessed engine gallery, curved wing shoulders and a visible side hangar.",
  tags: ["Star Wars", "Spacecraft", "Rebel Alliance", "Mon Calamari"],
  fields: [
    range("length", "Length (m)", 800, 1800, 5),
    range("breadth", "Beam (%)", 80, 130),
    range("relief", "Dome profile (%)", 70, 130),
    range("rake", "Tip sweep (% length)", -2, 4),
    range("reach", "Drive exposure (%)", 0, 100),
    range("glow", "Drive luminance (%)", 0, 140),
    range("occupancy", "Lit windows (%)", 0, 100),
    { ...range("tint", "Hull enamel", 0, 0xffffff), display: "color" },
    range("wear", "Paint wear (%)", 0, 100),
    range("finishSeed", "Surface seed", 0, 65535),
    { key: "field", label: "Visual hangar field", kind: "toggle" },
    { key: "lod", label: "Geometry detail", kind: "select", options: levels },
  ],
  presets: [
    {
      name: "Fleet standard",
      description: "Swept fins, cool windows, open passage behind the visual field.",
      values: stock,
    },
    {
      name: "Hangar inspection",
      description: "Only the entrance film and luminous rim are disabled.",
      values: { ...stock, field: false },
    },
    {
      name: "Pearl",
      description: "Pale streamlined survey silhouette.",
      values: {
        ...stock,
        tint: 0xd8d7d1,
        wear: 12,
        breadth: 89,
        reach: 46,
        rake: 3,
        relief: 81,
        occupancy: 92,
        finishSeed: 396,
      },
    },
    {
      name: "Slate",
      description: "Deep shoulders, sheltered drive bank and subdued illumination.",
      values: {
        ...stock,
        tint: 0x9896a0,
        wear: 89,
        breadth: 113,
        reach: 19,
        glow: 42,
        rake: -1,
        relief: 124,
        occupancy: 32,
        finishSeed: 824,
      },
    },
  ],
  geometryQuality: true,
  build(values) {
    return assemble(values, "standard", "standard");
  },
  buildGeometry(values, context) {
    return assemble(values, context.geometryQuality, "standard");
  },
  buildInspection(values, quality, context) {
    return assemble(values, context?.geometryQuality ?? "standard", quality);
  },
};
