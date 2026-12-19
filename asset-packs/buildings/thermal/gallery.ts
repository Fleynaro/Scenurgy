import type { GalleryBuilder, GalleryGeometryQuality, GalleryPreset } from "@scenurgy/asset-sdk";
import {
  chimneyFields,
  decodeChimney,
  type ChimneyParameters,
} from "../industrial/chimneys/parameters";
import { decodeThermal, thermalFields, type Thermal } from "./parameters";

/** @param name - Menu title. @param description - Architectural intention.
 * @param pins - Sparse choices. @returns A full, editable brief. */
function station(name: string, description: string, pins: Partial<Thermal>): GalleryPreset {
  return { name, description, values: { ...decodeThermal(pins), lod: "near" } };
}
function stack(name: string, description: string, pins: Partial<ChimneyParameters>): GalleryPreset {
  return { name, description, values: { ...decodeChimney(pins), lod: "near" } };
}
/** @param lod - Distance selector. @returns Exact native survey level. */
function level(lod: unknown) {
  if (lod === "near") return 0;
  if (lod === "mid") return 1;
  if (lod === "far") return 2;
  throw Error("Invalid industrial distance");
}

export default [
  {
    id: "thermal",
    name: "Thermal station · ТЭЦ",
    category: "Buildings",
    featured: true,
    heavy: true,
    description:
      "Compose a heating and power station from independent workshops, stacks, cooling towers and service lanes. The rear bank can stagger into a second row.",
    tags: [
      "Power plant",
      "Heating",
      "Chimney",
      "Cooling tower",
      "Industrial",
      "ТЭЦ",
      "Градирня",
      "Котельная",
      "Электростанция",
    ],
    fields: thermalFields,
    presets: [
      station(
        "River bank · Набережная",
        "Striped stacks behind a concrete window hall and four open towers.",
        {},
      ),
      station("District heat · Котельная", "One weathered brick stack and a modest boiler shed.", {
        seed: 3176,
        hallSpan: 24,
        hallDepth: 21,
        floors: 1,
        roof: "gable",
        wings: 0,
        racks: 1,
        stacks: 1,
        towers: 0,
        stackPattern: "brick",
        stackRadius: 2.1,
        stackHeight: 37,
        platforms: 1,
        cladding: "brick",
        abandonment: 0.52,
        victorian: 0.36,
      }),
      station(
        "Outer belt · Промзона",
        "Seven towers on staggered centres; individual striped shafts and an office wing.",
        {
          seed: 61354,
          hallSpan: 76,
          floors: 3,
          pitch: 8.5,
          roof: "sawtooth",
          stacks: 3,
          stackHeight: 132,
          stackRadius: 5.2,
          platforms: 3,
          towers: 7,
          doubleRow: true,
          diameter: 35,
          height: 62,
          stackStart: 0.14,
          stackBands: 5,
          variation: 0.41,
          cladding: "concrete",
          soviet: 0.94,
        },
      ),
      station("Glassworks", "Slim steel stacks and a deep, flat-roofed service wing.", {
        seed: 3621,
        stacks: 4,
        stackPattern: "metal",
        stackHeight: 54,
        stackRadius: 1.8,
        stackTaper: 0.06,
        platforms: 1,
        cladding: "metal",
        soviet: 0,
        modern: 0.94,
        roof: "flat",
        towers: 2,
        diameter: 19,
        height: 32,
        wings: 1,
        firstWing: "west",
        fence: false,
        abandonment: 0.06,
      }),
      station(
        "Mill district",
        "Brick and sawtooth glass; broad-shouldered towers against an older industrial skyline.",
        {
          seed: 8132,
          stacks: 2,
          stackPattern: "brick",
          stackHeight: 67,
          stackRadius: 3.3,
          towers: 3,
          neck: 0.58,
          waist: 0.72,
          flare: 0.24,
          height: 39,
          cladding: "brick",
          soviet: 0.02,
          victorian: 0.85,
          modern: 0.09,
          roof: "sawtooth",
          abandonment: 0.34,
          wings: 1,
        },
      ),
      station("Silent yard", "Dormant unlit stacks on an empty apron with no active emitters.", {
        seed: 28453,
        stacks: 2,
        towers: 1,
        stackPattern: "concrete",
        smoke: 0,
        steam: 0,
        beacons: 0,
        abandonment: 0.88,
        racks: 2,
        roof: "barrel",
        wings: 0,
        variation: 0.73,
      }),
    ],
    /** The parent gallery wrapper binds quality and damage before this lazy call. */
    async build(values, damage = false, quality?: GalleryGeometryQuality) {
      const { lod, ...pins } = values;
      return (await import("./index")).buildThermal(
        decodeThermal(pins),
        level(lod),
        damage,
        quality,
      );
    },
  },
  {
    id: "chimneys",
    name: "Industrial chimney",
    category: "Buildings",
    heavy: true,
    description:
      "A single editable flue with an open lip, ladder, walkways and its own local plume source. Disable Service building for just the stack.",
    tags: ["Smokestack", "Chimney", "Stack", "Труба", "Дымовая труба", "Завод", "ТЭЦ"],
    fields: chimneyFields,
    presets: [
      stack("Red and white", "Cast plinth, striped flue and a small service hall.", {
        stackHeight: 68,
        stackBands: 3,
      }),
      stack("Brick chimney", "Tapered masonry shaft with a narrow crown.", {
        seed: 831,
        stackHeight: 41,
        stackRadius: 2.4,
        stackTaper: 0.75,
        stackPattern: "brick",
        stackRim: 0.8,
        platforms: 1,
        annex: false,
        abandonment: 0.42,
      }),
      stack("Mill stack", "A dark sleeve beside a brick workshop.", {
        seed: 407,
        stackHeight: 33,
        stackRadius: 2,
        stackPattern: "dark",
        stackTaper: 0.12,
        cladding: "brick",
        victorian: 0.73,
        soviet: 0.03,
        platforms: 1,
        shade: 0.48,
      }),
      stack("Tall mineral flue", "A slender pale stack on its own with four service rings.", {
        seed: 1183,
        stackPattern: "concrete",
        stackHeight: 143,
        stackRadius: 5.4,
        platforms: 4,
        annex: false,
        smoke: 0.91,
      }),
      stack("Unlit steel", "Bare metal on an inactive site.", {
        seed: 53,
        stackPattern: "metal",
        stackHeight: 23,
        stackRadius: 1.4,
        stackTaper: 0,
        beacons: 0,
        ladder: false,
        platforms: 0,
        annex: false,
        smoke: 0,
      }),
    ],
    async build(values, damage = false, quality?: GalleryGeometryQuality) {
      const { lod, ...pins } = values;
      return (await import("../industrial/chimneys")).buildChimney(
        decodeChimney(pins),
        level(lod),
        damage,
        quality,
      );
    },
  },
] satisfies readonly GalleryBuilder[];
