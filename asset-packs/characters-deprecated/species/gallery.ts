import { equipmentDefaults, equipmentOmitFields, withHeadControl } from "../equipment/controls";
import type { GalleryBuilder, GalleryField, GalleryPreset } from "@scenurgy/asset-sdk";
import type { Human } from "../human/parameters";
import { mixFields, speciesDefaults, type Species } from "./parameters";
import { profiles, speciesIds, type SpeciesId } from "./profiles";

/** The wardrobe is staging for the contact sheet only. The worker never
 * selects clothes or sex based on an ancestry. Pair opposite profiles with
 * related cuts to expose differences in fit at the shoulders and waist. */
const styling: Record<SpeciesId, Partial<Human>> = {
  saurian: {
    top: "tank",
    topColor: 0x533a29,
    bottom: "shorts",
    bottomColor: 0x423b34,
    shoes: "none",
    muscle: 0.67,
  },
  lynx: {
    femininity: 0.94,
    top: "bomber",
    topColor: 0x265365,
    bottom: "jeans",
    gloves: "fingerless",
    shoes: "highTops",
  },
  highElf: {
    femininity: 0.97,
    hair: "braid",
    hairColor: 0xedcf8f,
    top: "dressShirt",
    topColor: 0x376456,
    bottom: "slacks",
    shoes: "oxfords",
  },
  ashElf: {
    hair: "undercut",
    hairColor: 0xe1ded4,
    top: "jacket",
    topColor: 0x392834,
    bottom: "jeans",
    shoes: "boots",
    gloves: "full",
  },
  woodElf: {
    femininity: 0.84,
    hair: "fringe",
    hairColor: 0x603622,
    top: "tank",
    topColor: 0x354830,
    bottom: "shorts",
    shoes: "highTops",
  },
  orc: {
    hair: "ponytail",
    hairColor: 0x201b1d,
    top: "tee",
    topColor: 0x553034,
    bottom: "jeans",
    shoes: "boots",
    gloves: "fingerless",
  },
  tideborn: {
    femininity: 1,
    top: "jacket",
    topColor: 0xe1c8a4,
    bottom: "slacks",
    shoes: "boots",
    eyeTilt: 0.72,
  },
  suncrest: {
    femininity: 0.95,
    top: "tank",
    topColor: 0x385064,
    bottom: "trousers",
    shoes: "boots",
    gloves: "fingerless",
  },
  nightborne: {
    hair: "swept",
    hairColor: 0x191826,
    top: "suit",
    topColor: 0x232737,
    shirtColor: 0xbfcada,
    neckwear: "tie",
    bottom: "slacks",
    shoes: "oxfords",
  },
  ironCrown: {
    top: "bomber",
    topColor: 0x2c2528,
    bottom: "trousers",
    shoes: "boots",
    gloves: "full",
  },
  emberkin: {
    femininity: 0.79,
    hair: "waves",
    hairColor: 0x2a1818,
    top: "dressShirt",
    topColor: 0x272335,
    neckwear: "tie",
    bottom: "jeans",
    shoes: "boots",
  },
  reef: { femininity: 0.57, top: "tank", topColor: 0x76402a, bottom: "shorts", shoes: "none" },
  abyssal: {
    top: "suit",
    topColor: 0x2d3b47,
    shirtColor: 0xa9c9c7,
    neckwear: "tie",
    bottom: "slacks",
    shoes: "oxfords",
  },
  grey: {
    femininity: 0.58,
    top: "longSleeve",
    topColor: 0x67587c,
    bottom: "trousers",
    shoes: "highTops",
  },
  mantid: { top: "tee", topColor: 0x473743, bottom: "shorts", shoes: "none" },
  frostGiant: {
    hair: "crop",
    beard: "boxed",
    hairColor: 0xc2c7d3,
    top: "tank",
    topColor: 0x243d5b,
    bottom: "jeans",
    shoes: "boots",
  },
  stonekin: {
    hair: "fade",
    beard: "full",
    beardLength: 0.8,
    hairColor: 0xa4562c,
    top: "dressShirt",
    topColor: 0x8a4c31,
    bottom: "trousers",
    shoes: "boots",
  },
  mossling: {
    femininity: 0.5,
    maturity: 0.83,
    top: "longSleeve",
    topColor: 0x957449,
    bottom: "slacks",
    shoes: "none",
  },
  tundra: {
    hair: "waves",
    hairColor: 0x6b4129,
    beard: "full",
    top: "tank",
    topColor: 0x322d28,
    bottom: "shorts",
    shoes: "none",
  },
  duneHound: {
    top: "jacket",
    topColor: 0x934d2e,
    bottom: "jeans",
    shoes: "boots",
    gloves: "fingerless",
  },
  drake: { top: "tee", topColor: 0x91432a, bottom: "shorts", shoes: "none" },
  viper: { femininity: 0.91, top: "tank", topColor: 0x49452a, bottom: "slacks", shoes: "oxfords" },
  orchid: { femininity: 1, top: "bomber", topColor: 0x4e3156, bottom: "jeans", shoes: "highTops" },
  copperfin: { top: "longSleeve", topColor: 0x26485e, bottom: "trousers", shoes: "boots" },
  pearl: {
    femininity: 0.8,
    top: "dressShirt",
    topColor: 0x6b668a,
    bottom: "slacks",
    shoes: "oxfords",
  },
  boar: { hair: "buzz", top: "tee", topColor: 0x9a6c39, bottom: "shorts", shoes: "boots" },
  snowcat: { femininity: 0.72, top: "tank", topColor: 0x406890, bottom: "shorts", shoes: "none" },
  cobalt: { top: "jacket", topColor: 0xa2642c, bottom: "jeans", shoes: "highTops" },
  nightwing: {
    femininity: 0.48,
    top: "suit",
    neckwear: "tie",
    topColor: 0x40354b,
    bottom: "slacks",
    shoes: "oxfords",
  },
  kelp: { femininity: 0.88, top: "tee", topColor: 0xb8ab73, bottom: "shorts", shoes: "none" },
};

/** @param name - Visible preset label. @param description - What to inspect.
 * @param patch - Independent raw fields. @returns A complete reset point.
 * Bald is a styling choice for a clear view of the cranial anatomy. */
function example(name: string, description: string, patch: Partial<Species>): GalleryPreset {
  return { name, description, values: { lod: "near", ...speciesDefaults, hair: "bald", ...patch } };
}

/** @param humanFields - Existing conditional editors, including detail.
 * @returns Another catalog card in the same installed pack. Pure endpoints
 * establish the slider names. The last row illustrates blends and a reset. */
export function speciesCard(humanFields: readonly GalleryField[]): GalleryBuilder {
  return {
    id: "species",
    equipmentOmitFields,
    equipmentDefaults,
    retainEquipmentBody: true,
    /** @param values - Character draft. @returns A lazily built neutral body
     * for independent equipment, without changing standalone presets. */
    async equipmentBody(values) {
      return (await import("../equipment")).buildEquipmentBody("species", values);
    },
    name: "Alien & fantasy species",
    category: "Characters",
    heavy: true,
    featured: true,
    presetSheet: { url: new URL("./portraits.jpg", import.meta.url).href, columns: 6, aspect: 1 },
    description:
      "Mix 30 humanoid species. Unused weight stays human. Tune individual features, then dress and animate the result.",
    tags: [
      "Alien",
      "Species",
      "Hybrid",
      "Humanoid",
      "Character",
      "Race",
      "Elf",
      "Orc",
      "Cat",
      "Reptile",
      "Fantasy",
      "Sci-fi",
      "Расы",
      "Инопланетяне",
      "Гибрид",
      "Персонаж",
      "Эльф",
      "Орк",
      "Рептилия",
      "Кошачьи",
      ...speciesIds.map((id) => profiles[id].label),
    ],
    fields: [
      ...humanFields.filter((f) => f.key === "lod"),
      ...mixFields,
      ...humanFields.filter((f) => f.key !== "lod"),
    ],
    presets: [
      ...speciesIds.map((id) =>
        example(profiles[id].label, profiles[id].description, { [id]: 1, ...styling[id] }),
      ),
      example(
        "Reef lynx",
        "Half feline and half reef walker. Inspect ear and tail fins in profile.",
        {
          lynx: 0.5,
          reef: 0.5,
          femininity: 0.84,
          top: "tank",
          topColor: 0x386472,
          bottom: "jeans",
          shoes: "boots",
        },
      ),
      example("Ash drake", "A scaled, horned elf with a swept fringe and a tailored jacket.", {
        ashElf: 0.6,
        drake: 0.4,
        hair: "undercut",
        hairColor: 0xd8cdbf,
        top: "suit",
        topColor: 0x3a3848,
        neckwear: "tie",
        bottom: "slacks",
        shoes: "oxfords",
      }),
      example("Marsh giant", "Three ancestries, a short crest and a broad chest under a bomber.", {
        orc: 0.45,
        saurian: 0.35,
        frostGiant: 0.2,
        top: "bomber",
        topColor: 0x613637,
        bottom: "jeans",
        shoes: "boots",
        gloves: "fingerless",
      }),
      example(
        "Orchid courier",
        "Violet fins and long tendrils with cheek paint and a cropped top.",
        {
          orchid: 0.48,
          tideborn: 0.52,
          femininity: 0.93,
          top: "tank",
          topColor: 0x58334c,
          facePaint: "diamonds",
          paintSide: "left",
          bottom: "shorts",
          shoes: "highTops",
        },
      ),
      example("Quarter elf", "Three quarters human. Keep the hat and beard while adjusting ears.", {
        woodElf: 0.25,
        hair: "crop",
        headwear: "fedora",
        beard: "stubble",
        top: "dressShirt",
        topColor: 0x786345,
        bottom: "slacks",
        shoes: "oxfords",
      }),
      example(
        "Human base",
        "All species at zero. Pick any combination or grow one trait directly.",
        { hair: "swept" },
      ),
    ],
    async build(values) {
      const { lod, ...input } = values;
      const level = ["near", "mid", "far"].indexOf(String(lod));
      if (level < 0) throw Error("Unsupported character detail");
      const [
        { buildGalleryProvider },
        { charactersManifest, linkSpecies, speciesParameters, speciesPalette },
      ] = await Promise.all([import("@scenurgy/asset-sdk/gallery-provider"), import("../index")]);
      const p = speciesParameters(input);
      return withHeadControl(
        await buildGalleryProvider(
          charactersManifest,
          linkSpecies,
          p,
          level,
          1,
          speciesPalette(p, level),
          undefined,
          "assembly",
        ),
      );
    },
  };
}
