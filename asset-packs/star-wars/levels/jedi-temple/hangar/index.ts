import { hangarStudy, hangarFitting } from "../study";
import {
  checkedGalleryValues,
  type GalleryValues,
  type GalleryGeometryQuality,
  type GalleryBuilder,
  type GalleryModel,
} from "@scenurgy/asset-sdk";
import { buildTempleHangar } from "./build";
import { buildTempleFlightAperture, buildTempleFlightApertureInspection } from "./flight-aperture";
import { buildTemplePendant } from "./pendant";
import { buildTempleCargoCase, buildTempleCargoCaseInspection } from "./cargo-case";
import { controls, fields, type Edits, type Detail } from "./controls";

export { buildTempleHangar, templeHangarBudget } from "./build";
export { buildTempleFlightAperture, buildTemplePendant, buildTempleCargoCase };
export {
  controls as templeHangarControls,
  fields as templeHangarFields,
  type Controls as TempleHangarControls,
  type Edits as TempleHangarEdits,
} from "./controls";
export { templeHangarSymbols } from "./identity";

/** Only expose the fields each cartridge consumes. A standalone LED should
 * never advertise switches for the aircraft, neighbouring walls or cargo. */
type Operation = (
  lod: Detail,
  edits: Edits,
  geometry?: GalleryGeometryQuality,
) => Promise<GalleryModel>;
type Example = readonly [string, string, Edits];
function card(
  id: string,
  name: string,
  description: string,
  build: Operation,
  sheet: string,
  examples: readonly Example[],
  keys?: readonly string[],
  adjustable = false,
): GalleryBuilder {
  const selected = keys ? fields.filter((f) => keys.includes(f.key)) : fields;
  async function create(raw: GalleryValues, geometry?: GalleryGeometryQuality) {
    const edits = checkedGalleryValues({ fields: selected }, raw);
    const result = await build(edits.lod as Detail, edits, geometry);
    // Only the enclosed assembly has a walking aisle; individual
    // cartridges use the common loose-object deck inspection profile.
    const stage =
      result.stage ?? ("plan" in result ? hangarStudy(controls(edits)) : hangarFitting(edits));
    return {
      meshes: result.meshes,
      ...(result.facts && { facts: result.facts }),
      ...(result.mechanisms && { mechanisms: result.mechanisms }),
      ...(result.lightControls && { lightControls: result.lightControls }),
      stage,
    };
  }
  return {
    id: "jedi-temple-" + id,
    name: "Jedi Temple · " + name,
    description,
    category: "Levels",
    tags: [
      "Star Wars",
      "Coruscant",
      "Jedi Temple",
      "hangar",
      ...(id === "hangar" ? ["Republic Attack Gunship", "LAAT/i"] : []),
    ],
    heavy: id === "hangar",
    fields: selected,
    presets: examples.map(([name, description, edits]) => {
      const all = controls(edits);
      const values = Object.fromEntries(
        selected.map((f) => [f.key, all[f.key as keyof typeof all]]),
      );
      return { name, description, values: checkedGalleryValues({ fields: selected }, values) };
    }),
    presetSheet: { url: sheet, columns: 2, aspect: 16 / 9 },
    build: (values) => create(values, adjustable ? "standard" : undefined),
    ...(adjustable
      ? {
          geometryQuality: true as const,
          buildGeometry: (
            values: GalleryValues,
            { geometryQuality }: { geometryQuality: GalleryGeometryQuality },
          ) => create(values, geometryQuality),
        }
      : {}),
  };
}
const common = ["lod", "trim", "panels", "ribTint", "wear"];
/** Template numbers are authoring examples, not branch names evaluated
 * in the shape code. All initial values remain editable in Models. */
export const templeHangarCards = [
  card(
    "hangar",
    "Hangar",
    "Twin Republic Attack Gunship (LAAT/i) berths, a through oval flight opening and a separate crew passage.",
    buildTempleHangar,
    new URL("./presets.jpg", import.meta.url).href,
    [
      ["Republic flight deck", "A pair of parked LAAT/i with a clear axial crew entrance.", {}],
      [
        "Copper service bay",
        "One cobalt craft, a second open crew connection and amber lighting.",
        {
          east: false,
          width: 68,
          depth: 48,
          height: 15,
          opening: 0.48,
          crewOffset: -3.5,
          doorClosed: false,
          berthShift: -1.5,
          pairs: 3,
          crates: 5,
          stack: 3,
          brass: 12292461,
          panels: 7033931,
          lamp: 16764557,
          livery: "cobalt",
          mist: 0.04,
          doorOpening: 20,
        },
      ],
    ],
  ),
  card(
    "flight-aperture",
    "Flight aperture",
    "Chamfered landing tongue, oval frame, warning lights and rim.",
    buildTempleFlightApertureInspection,
    new URL("./flight-aperture/presets.jpg", import.meta.url).href,
    [
      ["Apron gate", "Low, wide opening with a deep landing sill.", {}],
      [
        "High reveal",
        "Tall copper gate with a longer tongue and high arc.",
        {
          width: 54,
          height: 23,
          rise: 0.85,
          opening: 0.47,
          flattening: 0.11,
          catwalk: 10,
          tongueWidth: 5,
          apronDrop: 3,
          brass: 11629907,
          panels: 6640457,
          lamp: 16755791,
        },
      ],
    ],
    [
      ...common,
      "width",
      "height",
      "opening",
      "rise",
      "flattening",
      "rim",
      "apronDrop",
      "catwalk",
      "tongueWidth",
      "deck",
      "brass",
      "lamp",
      "gain",
    ],
  ),
  card(
    "downlight",
    "Hangar downlight",
    "Suspended task luminaire with pilot lenses and optional static light scatter.",
    buildTemplePendant,
    new URL("./pendant/presets.jpg", import.meta.url).href,
    [
      ["Cool shaft", "A long blue-white suspended light.", {}],
      [
        "Compact amber",
        "Wide dry fitting with eight pilot lamps.",
        {
          radius: 1.6,
          drop: 2.8,
          studs: 8,
          panels: 7559743,
          brass: 12080705,
          lamp: 16756839,
          mist: 0,
        },
      ],
    ],
    [...common, "height", "radius", "drop", "studs", "spread", "mist", "gain", "lamp", "pilot"],
    true,
  ),
  card(
    "cargo-case",
    "Hangar cargo case",
    "Stackable lidded stores with recessed grips and individually marked latches.",
    buildTempleCargoCaseInspection,
    new URL("./cargo-case/presets.jpg", import.meta.url).href,
    [
      ["Slate transit case", "Two retaining clasps per face.", {}],
      [
        "Shallow case",
        "A warm, broad instrument chest with four latches.",
        {
          caseWidth: 1.9,
          caseDepth: 1.2,
          caseHeight: 0.78,
          cap: 0.26,
          clasps: 4,
          panels: 11892034,
          ribTint: 7620392,
          brass: 14145196,
        },
      ],
    ],
    [...common, "brass", "caseWidth", "caseDepth", "caseHeight", "cap", "clasps", "inset"],
    true,
  ),
];
/** Inspection helpers for independent room compilers: check physical seats
 * without treating cosmetic alignment or a boarding entrance as support. */
export { mate as checkTempleHangarSeat, position as hangarPosition } from "./plan";
export {
  verifyParking as verifyTempleParking,
  parkedLaat as requestTempleAircraft,
} from "./parking";
