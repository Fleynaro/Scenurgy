import type { GalleryField } from "@scenurgy/asset-sdk";
import type { GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import type { Human } from "../parameters";

/** Normalized adult proportions and independent garment choices. The middle
 * of a proportion range means the reference shape at the chosen stature,
 * build and frame. A garment can always be omitted regardless of the others. */
export const bodyDefaults = {
  shoulderWidth: 0.5,
  chestSize: 0.5,
  waistWidth: 0.5,
  hipWidth: 0.5,
  armLength: 0.5,
  armSize: 0.5,
  handSize: 0.5,
  legLength: 0.5,
  thighSize: 0.5,
  calfSize: 0.5,
  footSize: 0.5,
  /** Single fitted outer shell. A suit exposes a shirt inside its lapels. */
  top: "tee" as
    | "none"
    | "tank"
    | "tee"
    | "longSleeve"
    | "jacket"
    | "dressShirt"
    | "suit"
    | "bomber",
  /** The pressed and denim cuts share the articulated leg seam. */
  bottom: "trousers" as "none" | "briefs" | "shorts" | "trousers" | "slacks" | "jeans",
  /** Shaft height determines where the shoe takes over the shin. */
  shoes: "sneakers" as "none" | "sneakers" | "boots" | "oxfords" | "highTops",
  /** The hand skeleton survives every degree of coverage. */
  gloves: "none" as "none" | "fingerless" | "full",
  /** Retained when the top has no shirt collar, like an inactive dye. */
  neckwear: "none" as "none" | "tie",
  fit: 0.4,
  topColor: 0x427071,
  bottomColor: 0x354055,
  shoeColor: 0x352f33,
  trimColor: 0xe3ded2,
  /** Packed sRGB for the suit's inset shirt, necktie and glove leather. */
  shirtColor: 0xf2f3ef,
  tieColor: 0x79313e,
  gloveColor: 0x392c27,
};

/** @param key - Public recipe field.
 * @param label - Inspector text.
 * @param group - Inspector section.
 * @returns A dimensionless blend. Intermediate inputs vary continuously. */
const blend = (key: string, label: string, group = "Proportions"): GalleryField => ({
  key,
  label,
  group,
  kind: "range",
  min: 0,
  max: 1,
  step: 0.01,
});

/** @param key - Palette field. @param label - Inspector text.
 * @returns A packed sRGB8 field with a colour picker. */
const swatch = (key: string, label: string): GalleryField => ({
  key,
  label,
  group: "Wardrobe",
  kind: "range",
  display: "color",
  min: 0,
  max: 0xffffff,
  step: 1,
});

/** @param key - One independently removable layer. @param label - Inspector text.
 * @param labels - Labels by wire value including the explicit omission.
 * @returns A finite selector. Type checking requires every supported cut. */
function select<K extends "top" | "bottom" | "shoes" | "gloves" | "neckwear">(
  key: K,
  label: string,
  labels: Record<(typeof bodyDefaults)[K], string>,
): GalleryField {
  return {
    key,
    label,
    group: "Wardrobe",
    kind: "select",
    options: Object.keys(labels).map((value) => ({
      value,
      label: labels[value as (typeof bodyDefaults)[K]],
    })),
  };
}

/** Shared codec and inspector domains. The rig never depends on cloth ease or colour. */
export const bodyFields: readonly GalleryField[] = [
  blend("shoulderWidth", "Shoulder span"),
  blend("chestSize", "Chest volume"),
  blend("waistWidth", "Waist width"),
  blend("hipWidth", "Hip width"),
  blend("armLength", "Arm length"),
  blend("armSize", "Arm thickness"),
  blend("handSize", "Hand size"),
  blend("legLength", "Leg length"),
  blend("thighSize", "Thigh volume"),
  blend("calfSize", "Calf volume"),
  blend("footSize", "Foot size"),
  select("top", "Top", {
    none: "None",
    tank: "Cropped tank",
    tee: "T-shirt",
    longSleeve: "Sweatshirt",
    jacket: "Zip jacket",
    bomber: "Bomber jacket",
    dressShirt: "Dress shirt",
    suit: "Suit jacket and shirt",
  }),
  select("bottom", "Bottom", {
    none: "None",
    briefs: "Briefs",
    shorts: "Shorts",
    trousers: "Trousers",
    slacks: "Pressed trousers",
    jeans: "Jeans",
  }),
  select("shoes", "Footwear", {
    none: "Bare feet",
    sneakers: "Trainers",
    highTops: "High-tops",
    boots: "Boots",
    oxfords: "Oxford shoes",
  }),
  select("gloves", "Gloves", { none: "None", fingerless: "Fingerless", full: "Full gloves" }),
  select("neckwear", "Neckwear", { none: "None", tie: "Necktie" }),
  blend("fit", "Clothing ease", "Wardrobe"),
  swatch("topColor", "Top colour"),
  swatch("shirtColor", "Shirt under jacket"),
  swatch("tieColor", "Tie colour"),
  swatch("gloveColor", "Glove colour"),
  swatch("bottomColor", "Bottom colour"),
  swatch("shoeColor", "Footwear colour"),
  swatch("trimColor", "Laces and sole"),
];

/** @param p - Decoded garment. @returns Seam class independently of the
 * fabric. A tank tops the shoulder but has no sleeve segment. */
export function sleeveCut(p: Human) {
  return p.top === "none" || p.top === "tank" ? p.top : p.top === "tee" ? "short" : "long";
}

/** @param p - Decoded garment. @returns The shared hem placement family.
 * Long trousers end at the actual shoe opening even on a short shin. */
export function bottomCut(p: Human) {
  return p.bottom === "slacks" || p.bottom === "jeans" || p.bottom === "trousers"
    ? "long"
    : p.bottom;
}

/** @param rgb - Main sRGB dye. @returns The same dye darkened by about a
 * sixth for the denser weave of edge binding, cuffs and waistband.
 * @param multiplier - Factor per sRGB channel, clipped at white for satin.
 * @param roughness - Unit microfacet roughness, largest for dry textiles. */
function binding(rgb: number, multiplier = 0.83, roughness = 0.86): GalleryFinish {
  const shade = (shift: number) => Math.min(255, Math.round(((rgb >> shift) & 255) * multiplier));
  return { rgb: (shade(16) << 16) | (shade(8) << 8) | shade(0), roughness };
}

/** @param p - Validated appearance and cut choices.
 * @returns Per-instance finishes. Broad cloth highlights, smoother leather
 * and a small metal zipper are artistic approximations for studio lighting. */
export function bodyPaints(p: Human): Record<string, GalleryFinish> {
  // Oxford finishing follows the leather dye. The heel and outsole
  // remain dark rubber even when the vamp is a light colour. The satin
  // lapel has a small value shift and a tighter lobe than the suit wool.
  const oxford = p.shoes === "oxfords";
  return {
    shirt: { rgb: p.topColor, roughness: p.top === "bomber" ? 0.55 : 0.86 },
    dressShirt: { rgb: p.shirtColor, roughness: 0.81 },
    lapel: binding(p.topColor, 1.14, 0.59),
    necktie: { rgb: p.tieColor, roughness: 0.48 },
    button: { rgb: 0x312824, roughness: 0.37 },
    glove: { rgb: p.gloveColor, roughness: 0.58 },
    gloveTrim: binding(p.gloveColor, 0.73, 0.48),
    shirtTrim: binding(p.topColor),
    pants: { rgb: p.bottomColor, roughness: 0.88 },
    pantsTrim: binding(p.bottomColor),
    footwear: { rgb: p.shoeColor, roughness: oxford ? 0.36 : p.shoes === "boots" ? 0.58 : 0.77 },
    welt: binding(p.shoeColor, 0.74, 0.48),
    sole: { rgb: oxford ? 0x242223 : p.trimColor, roughness: 0.72 },
    lace: { rgb: oxford ? 0x241f1e : p.trimColor, roughness: 0.84 },
    zip: { rgb: 0xb3b4b6, roughness: 0.38, metallic: 0.8 },
  };
}

/** Pack-local semantic vocabulary. Left/right and digit identity are encoded
 * by stable part IDs. Hidden anatomy has no fabricated optical surface. */
export const bodyTypes: readonly string[] = [
  "Body",
  "Torso",
  "Pelvis",
  "Abdomen",
  "Chest",
  "Neck",
  "UpperArm",
  "Forearm",
  "Hand",
  "Finger",
  "Thumb",
  "Thigh",
  "Shin",
  "Foot",
  "Instep",
  "Toe",
  "Glove",
  "GloveFinger",
  "GloveThumb",
  "Shirt",
  "Lapel",
  "Necktie",
  "Knot",
  "Button",
  "Placket",
  "PocketFlap",
  "Jacket",
  "Collar",
  "Sleeve",
  "Cuff",
  "Hem",
  "Zipper",
  "PullTab",
  "Briefs",
  "Shorts",
  "Trousers",
  "Jeans",
  "Waistband",
  "TrouserLeg",
  "Pocket",
  "Trainer",
  "Oxford",
  "Welt",
  "ToeCap",
  "ShoeCollar",
  "HeelCounter",
  "Boot",
  "Outsole",
  "Lace",
];
