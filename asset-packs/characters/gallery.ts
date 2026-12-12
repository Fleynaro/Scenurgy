import type { GalleryBuilder, GalleryField, GalleryPreset } from "@scenurgy/asset-sdk";
import { defaults, fields, type Human } from "./human/parameters";
import { defaults as defaultsV1, fields as fieldsV1 } from "./retained/parameters";

/** @param name - Gallery title. @param description - Focus for comparison.
 * @param patch - Editable appearance pins. @returns Complete data, with no
 * dependency on a previous selection or the live pose of a different model. */
function example(name: string, description: string, patch: Partial<Human>): GalleryPreset {
  return { name, description, values: { lod: "near", ...defaults, ...patch } };
}

/** Return a selector's existing options without the explicit omission.
 * @param key - Independent selector driving a garment or grooming choice.
 * @param exclude - IDs whose surfaces do not consume this particular control.
 * @returns A serializable visibility clause, also valid for future cuts.
 */
function present(key: keyof Human, ...exclude: string[]) {
  const selector = fields.find((f) => f.key === key);
  if (selector?.kind !== "select") throw Error("Expected a style selector");
  return {
    [key]: selector.options.map((o) => o.value).filter((value) => !exclude.includes(value)),
  };
}

const hair = present("hair", "bald");
const footwear = present("shoes", "none");
const top = present("top", "none");
const bottom = present("bottom", "none");
/** Visibility is a view of the current draft. Retain inactive values so a user
 * can try a shaved head or take off a jacket without losing a carefully set
 * dye. A beard consumes hair pigment even when no scalp hair is present. */
const visibility: Readonly<Record<string, GalleryField["visibleWhen"]>> = {
  hairColor: [hair, present("beard", "none")],
  hairLength: [hair],
  hairVolume: [present("hair", "bald", "buzz")],
  hairWave: [hair],
  hairPart: [{ hair: ["swept", "bob", "long"] }],
  beardLength: [present("beard", "none", "stubble")],
  fit: [top, bottom],
  topColor: [top],
  bottomColor: [bottom],
  shoeColor: [footwear],
  trimColor: [footwear],
};

/** Every example exercises the same worker provider. No geometry code is
 * needed for catalog discovery, filtering, settings or model prompts. */
export default [
  {
    id: "human",
    // A 1.0 gallery file includes the editor's LOD alongside the retained
    // provider controls. Preserve every choice, including inactive colours.
    previousSettings: [
      {
        fields: [
          {
            key: "lod",
            kind: "select",
            label: "Geometry detail",
            options: ["near", "mid", "far"].map((value) => ({ value, label: value })),
          },
          ...fieldsV1,
        ],
        additions: Object.fromEntries(
          Object.entries(defaults).filter(([key]) => !Object.hasOwn(defaultsV1, key)),
        ),
      },
    ],
    name: "Human",
    category: "Characters",
    heavy: true,
    featured: true,
    presetSheet: {
      url: new URL("./portraits.jpg", import.meta.url).href,
      columns: 5,
      aspect: 1,
    },
    description:
      "Build an adult figure, face, hair and outfit. Open Animate for skeletal motion and ARKit 52 expressions. Choose None for both garments and Bare feet for footwear for an unclothed mannequin.",
    tags: [
      "Human",
      "Character",
      "People",
      "Person",
      "Avatar",
      "NPC",
      "Face",
      "Hair",
      "Clothes",
      "Skeleton",
      "ARKit",
      "Человек",
      "Персонаж",
    ],
    fields: [
      {
        key: "lod",
        group: "Representation",
        kind: "select",
        label: "Geometry detail",
        options: [
          { value: "near", label: "Near" },
          { value: "mid", label: "Mid" },
          { value: "far", label: "Far" },
        ],
      },
      ...fields.map((field) => {
        const visibleWhen = visibility[field.key];
        return visibleWhen ? { ...field, visibleWhen } : field;
      }),
    ],
    presets: [
      example("Rowan", "Short swept hair, stubble, terracotta jacket and dark trousers.", {
        hair: "swept",
        beard: "stubble",
        top: "jacket",
        topColor: 0xa44d31,
        bottomColor: 0x293444,
        shoes: "boots",
        shoeColor: 0x49332a,
        shoulderWidth: 0.64,
        eyeOpening: 0.38,
        jawWidth: 0.59,
        femininity: 0.09,
        lipVolume: 0.36,
      }),
      example("Mira", "Loose dark hair and a fitted ocean blue top.", {
        height: 1.66,
        femininity: 0.96,
        fat: 0.26,
        muscle: 0.23,
        waistWidth: 0.34,
        hipWidth: 0.57,
        armSize: 0.35,
        shoulderWidth: 0.35,
        hair: "long",
        hairPart: 0.54,
        hairLength: 0.84,
        hairWave: 0.26,
        hairColor: 0x362621,
        top: "longSleeve",
        topColor: 0x215367,
        bottomColor: 0x91715b,
        shoeColor: 0xe4d5c3,
        skinColor: 0xe2ae94,
        eyeColor: 0x72989d,
        browThickness: 0.34,
        chinWidth: 0.26,
        jawWidth: 0.27,
        cheeks: 0.6,
        noseWidth: 0.32,
        noseLength: 0.36,
        eyeTilt: 0.62,
        lipVolume: 0.58,
      }),
      example("Ellis", "A tall, lean runner with a close crop, sleeveless top and shorts.", {
        height: 1.94,
        femininity: 0.17,
        fat: 0.08,
        muscle: 0.61,
        legLength: 0.8,
        armLength: 0.75,
        hipWidth: 0.3,
        waistWidth: 0.18,
        skinColor: 0x794835,
        hair: "buzz",
        hairColor: 0x221918,
        browColor: 0x211917,
        eyeColor: 0x492413,
        noseWidth: 0.74,
        noseBridge: 0.29,
        faceWidth: 0.43,
        top: "tank",
        topColor: 0xdeb260,
        bottom: "shorts",
        bottomColor: 0x293b47,
      }),
      example("Jules", "Soft build, curly hair, light trainers and a green tee.", {
        height: 1.59,
        femininity: 0.77,
        fat: 0.82,
        muscle: 0.22,
        cheeks: 0.85,
        faceWidth: 0.68,
        chinLength: 0.34,
        eyeSize: 0.59,
        hair: "curly",
        hairVolume: 0.88,
        hairColor: 0x7b3e25,
        browColor: 0x663a24,
        top: "tee",
        topColor: 0x4d795d,
        bottom: "trousers",
        shoeColor: 0xdae1d2,
        fit: 0.82,
        skinColor: 0xbf8162,
      }),
      example("Viktor", "Broad frame, high muscle and body fat, silver hair and full beard.", {
        height: 1.88,
        fat: 0.76,
        muscle: 0.94,
        shoulderWidth: 0.8,
        chestSize: 0.78,
        armSize: 0.72,
        legLength: 0.42,
        femininity: 0.04,
        hair: "crop",
        hairColor: 0xa89f93,
        browColor: 0x655848,
        beard: "full",
        beardLength: 0.74,
        maturity: 0.88,
        faceWidth: 0.8,
        jawWidth: 0.72,
        browThickness: 0.8,
        top: "longSleeve",
        topColor: 0x513e47,
        shoes: "boots",
      }),
      example("Noor", "High ponytail and running kit, athletic shoulders and defined calves.", {
        height: 1.71,
        femininity: 0.91,
        fat: 0.18,
        muscle: 0.7,
        calfSize: 0.64,
        thighSize: 0.63,
        waistWidth: 0.22,
        legLength: 0.59,
        hair: "ponytail",
        hairVolume: 0.62,
        skinColor: 0x9b5941,
        hairColor: 0x221915,
        browColor: 0x211a19,
        eyeColor: 0x4f3726,
        noseTip: 0.43,
        lipVolume: 0.68,
        eyeSpacing: 0.61,
        jawWidth: 0.39,
        top: "tank",
        topColor: 0x803347,
        bottom: "shorts",
        shoeColor: 0xdfb68a,
      }),
      example("Iris", "A compact frame with a blonde bun, cropped top and bare feet.", {
        height: 1.56,
        femininity: 0.92,
        fat: 0.29,
        muscle: 0.29,
        hair: "bun",
        hairColor: 0xc19c63,
        browColor: 0x836040,
        shoulderWidth: 0.34,
        cheekbones: 0.64,
        jawWidth: 0.3,
        chinLength: 0.48,
        eyeColor: 0x45838e,
        skinColor: 0xe5bda3,
        top: "tank",
        topColor: 0xeee6d1,
        bottomColor: 0xae9379,
        shoes: "none",
      }),
      example("Robin", "A short bob and dark zip jacket with pale trim.", {
        height: 1.73,
        femininity: 0.63,
        fat: 0.37,
        muscle: 0.37,
        hair: "bob",
        hairColor: 0x672b2a,
        hairPart: 0.23,
        faceDepth: 0.65,
        browHeight: 0.47,
        earAngle: 0.32,
        eyeTilt: 0.57,
        eyeColor: 0x59452d,
        top: "jacket",
        topColor: 0x303b5e,
        trimColor: 0xedc599,
        bottomColor: 0x77554a,
        shoes: "boots",
      }),
      example("Oscar", "Bare scalp, moustache and amber eyes for facial inspection.", {
        height: 1.81,
        femininity: 0.1,
        muscle: 0.57,
        fat: 0.45,
        maturity: 0.66,
        beard: "moustache",
        hair: "bald",
        faceDepth: 0.67,
        noseLength: 0.68,
        noseBridge: 0.74,
        browThickness: 0.71,
        skinColor: 0x985d41,
        eyeColor: 0x986523,
        top: "tee",
        topColor: 0x9a763c,
        bottomColor: 0x343437,
      }),
      example(
        "Study figure",
        "Smooth mannequin in briefs. Choose None under Bottom to inspect the bare form.",
        {
          height: 1.76,
          femininity: 0.4,
          hair: "bald",
          beard: "none",
          top: "none",
          bottom: "briefs",
          bottomColor: 0xbebdb4,
          shoes: "none",
        },
      ),
    ],
    /** @param values - Complete draft. @returns The registered provider's
     * validated representation, including its skeleton and local controls. */
    async build(values) {
      const { lod, ...input } = values,
        level = ["near", "mid", "far"].indexOf(String(lod));
      if (level < 0) throw Error("Unsupported human detail");
      const [{ buildGalleryProvider }, { linkHuman, charactersManifest, palette, parameters }] =
        await Promise.all([import("@scenurgy/asset-sdk/gallery-provider"), import("./index")]);
      const p = parameters(input);
      return buildGalleryProvider(charactersManifest, linkHuman, p, level, 1, palette(p, level));
    },
  },
] satisfies readonly GalleryBuilder[];
