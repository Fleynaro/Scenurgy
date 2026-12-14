import type { GalleryField } from "@scenurgy/asset-sdk";
import type { GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import type { Human } from "../parameters";

/**
 * Every shape slider is a dimensionless interpolation coordinate. Halfway
 * reproduces the sculpt's reference planes, except deliberate default grooming
 * choices. One compact schema feeds both the editor and the provider's decoder.
 */
const proportions = {
  "Head shape": {
    faceWidth: "Face width",
    faceDepth: "Skull depth",
    jawWidth: "Jaw width",
    chinLength: "Chin length",
    chinWidth: "Chin width",
    chinProjection: "Chin projection",
    cheekbones: "Cheekbone prominence",
    cheeks: "Cheek fullness",
    earSize: "Ear size",
    earAngle: "Ear projection",
    maturity: "Maturity",
  },
  "Eyes & brows": {
    eyeSize: "Eye width",
    eyeSpacing: "Eye separation",
    eyeTilt: "Outer corner tilt",
    eyeOpening: "Lid opening",
    irisSize: "Iris diameter",
    browHeight: "Brow height",
    browThickness: "Brow thickness",
    browSpan: "Brow span",
  },
  "Nose & mouth": {
    noseWidth: "Nose width",
    noseLength: "Nose length",
    noseBridge: "Bridge projection",
    noseTip: "Tip projection",
    mouthWidth: "Mouth width",
    mouthHeight: "Mouth position",
    lipVolume: "Lip volume",
  },
  Headwear: { brimWidth: "Brim width" },
  Hair: {
    hairLength: "Hair length",
    hairVolume: "Hair volume",
    hairWave: "Waviness",
    hairPart: "Parting position",
    beardLength: "Facial hair length",
  },
};

/** Initial plain values, with packed sRGB8 colours independent of skin tone.
 * The mouth finish blends the supplied tint with the selected skin swatch.
 */
export const headDefaults = {
  faceWidth: 0.5,
  faceDepth: 0.5,
  jawWidth: 0.5,
  chinLength: 0.5,
  chinWidth: 0.5,
  chinProjection: 0.5,
  cheekbones: 0.5,
  cheeks: 0.5,
  earSize: 0.5,
  earAngle: 0.5,
  maturity: 0.32,
  eyeSize: 0.5,
  eyeSpacing: 0.5,
  eyeTilt: 0.5,
  eyeOpening: 0.5,
  irisSize: 0.5,
  browHeight: 0.5,
  browThickness: 0.5,
  browSpan: 0.5,
  noseWidth: 0.5,
  noseLength: 0.5,
  noseBridge: 0.5,
  noseTip: 0.5,
  mouthWidth: 0.5,
  mouthHeight: 0.5,
  lipVolume: 0.5,
  hair: "swept",
  headwear: "none",
  headwearColor: 0x324657,
  bandColor: 0x202635,
  brimWidth: 0.5,
  hairLength: 0.5,
  hairVolume: 0.5,
  hairWave: 0.28,
  hairPart: 0.32,
  beard: "none",
  // Existing recipes carry their original pairing until deliberately
  // overridden. An explicit "none" always suppresses the upper lip.
  moustache: "auto",
  beardLength: 0.5,
  hairColor: 0x4d3024,
  browColor: 0x402821,
  eyeColor: 0x658477,
  lipColor: 0xa44848,
};

/**
 * @param group - Editor section shared by related features.
 * @param key - Name in the durable human recipe.
 * @param label - User-facing name. All 24 bits are editable.
 * @returns A packed RGB8 integer range for the common colour picker.
 */
function colour(group: string, key: keyof typeof headDefaults, label: string): GalleryField {
  return { group, key, label, kind: "range", min: 0, max: 0xffffff, step: 1, display: "color" };
}

/**
 * @param key - Grooming control, independent of any body or face slider.
 * @param label - Editor name.
 * @param values - Stable wire choices, in display order.
 * @returns A select field with the same IDs used in the geometry recipe.
 */
function style(
  key: "hair" | "beard" | "moustache" | "headwear",
  label: string,
  values: readonly string[],
): GalleryField {
  return {
    group: key === "headwear" ? "Headwear" : "Hair",
    key,
    label,
    kind: "select",
    options: values.map((value) => ({
      value,
      label: value.slice(0, 1).toUpperCase() + value.slice(1),
    })),
  };
}

/** Keep the slider quantum small enough for sub-millimetre facial adjustments. */
export const headFields: readonly GalleryField[] = [
  style("hair", "Hairstyle", [
    "bald",
    "buzz",
    "fade",
    "undercut",
    "quiff",
    "fringe",
    "crop",
    "swept",
    "bob",
    "long",
    "waves",
    "braid",
    "ponytail",
    "bun",
    "curly",
    "receding",
  ]),
  style("beard", "Beard", [
    "none",
    "stubble",
    "goatee",
    "boxed",
    "full",
    "pointed",
    "chinstrap",
    "moustache",
  ]),
  style("moustache", "Moustache", [
    "auto",
    "none",
    "pencil",
    "chevron",
    "walrus",
    "handlebar",
    "horseshoe",
  ]),
  colour("Hair", "hairColor", "Hair colour"),
  style("headwear", "Hat", ["none", "cap", "beanie", "fedora", "bucket"]),
  colour("Headwear", "headwearColor", "Hat colour"),
  colour("Headwear", "bandColor", "Band colour"),
  colour("Eyes & brows", "eyeColor", "Iris colour"),
  colour("Eyes & brows", "browColor", "Brow colour"),
  colour("Nose & mouth", "lipColor", "Lip tint"),
  ...Object.entries(proportions).flatMap(([group, items]) =>
    Object.entries(items).map(
      ([key, label]): GalleryField => ({
        group,
        key,
        label,
        kind: "range",
        min: 0,
        max: 1,
        step: 0.01,
      }),
    ),
  ),
];

/**
 * @param a - First packed RGB8 swatch.
 * @param b - Second packed RGB8 swatch.
 * @param t - Relative amount of b in the artistic palette, in [0,1].
 * @returns Quantized channel-wise swatch interpolation. This is a palette
 * operation, independent of the linear vertex multipliers used for shading.
 */
function blend(a: number, b: number, t: number): number {
  let rgb = 0;
  for (const shift of [0, 8, 16]) {
    rgb |= Math.round(((a >> shift) & 255) * (1 - t) + ((b >> shift) & 255) * t) << shift;
  }
  return rgb;
}

/**
 * @param p - Resolved human colours. Selected swatches survive regeneration.
 * @returns Material parameters for occupied slots. The eye is relatively
 * smooth to suggest the tear film, the lips less glossy and the keratin
 * fibres roughest. All are opaque, non-metallic approximations.
 */
export function headPaints(p: Human): Record<string, GalleryFinish> {
  return {
    // A soft, diffuse knit or felt and a slightly smoother woven trim.
    headwear: { rgb: p.headwearColor, roughness: p.headwear === "cap" ? 0.72 : 0.86 },
    hatBand: { rgb: p.bandColor, roughness: p.headwear === "beanie" ? 0.89 : 0.68 },
    hair: { rgb: p.hairColor, roughness: 0.61 },
    stubble: { rgb: blend(p.skinColor, p.hairColor, 0.42), roughness: 0.69 },
    brows: { rgb: p.browColor, roughness: 0.71 },
    eyelashes: { rgb: blend(p.browColor, 0x130c0b, 0.65), roughness: 0.68 },
    sclera: { rgb: 0xe9e4de, roughness: 0.31 },
    iris: { rgb: p.eyeColor, roughness: 0.27 },
    pupil: { rgb: 0x0a0808, roughness: 0.28 },
    lip: { rgb: blend(p.skinColor, p.lipColor, 0.58), roughness: 0.47 },
    recess: { rgb: blend(p.skinColor, 0x190b11, 0.87), roughness: 0.85 },
    enamel: { rgb: 0xf0e6d8, roughness: 0.38 },
    tongue: { rgb: 0xbf6568, roughness: 0.48 },
  };
}

/** Pack vocabulary keys. Laterality and upper/lower occurrences live in IDs. */
export const headTypes: readonly string[] = [
  "head",
  "facePaint",
  "paintStroke",
  "ear",
  "nose",
  "nostril",
  "eye",
  "iris",
  "pupil",
  "eyelid",
  "eyelashes",
  "eyebrow",
  "mouth",
  "lip",
  "teeth",
  "tongue",
  "hair",
  "facialHair",
  "headwear",
  "hatCrown",
  "hatBrim",
  "hatBand",
  "button",
];
