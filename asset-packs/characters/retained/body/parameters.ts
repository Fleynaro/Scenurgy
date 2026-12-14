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
  top: "tee" as "none" | "tank" | "tee" | "longSleeve" | "jacket",
  bottom: "trousers" as "none" | "briefs" | "shorts" | "trousers",
  shoes: "sneakers" as "none" | "sneakers" | "boots",
  fit: 0.4,
  topColor: 0x427071,
  bottomColor: 0x354055,
  shoeColor: 0x352f33,
  trimColor: 0xe3ded2,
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
function select<K extends "top" | "bottom" | "shoes">(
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
  }),
  select("bottom", "Bottom", {
    none: "None",
    briefs: "Briefs",
    shorts: "Shorts",
    trousers: "Trousers",
  }),
  select("shoes", "Footwear", { none: "Bare feet", sneakers: "Trainers", boots: "Boots" }),
  blend("fit", "Clothing ease", "Wardrobe"),
  swatch("topColor", "Top colour"),
  swatch("bottomColor", "Bottom colour"),
  swatch("shoeColor", "Footwear colour"),
  swatch("trimColor", "Laces and sole"),
];

/** @param rgb - Main sRGB dye. @returns The same dye darkened by about a
 * sixth for the denser weave of edge binding, cuffs and waistband. */
function binding(rgb: number): GalleryFinish {
  const shade = (shift: number) => Math.round(((rgb >> shift) & 255) * 0.83);
  return { rgb: (shade(16) << 16) | (shade(8) << 8) | shade(0), roughness: 0.86 };
}

/** @param p - Validated appearance and cut choices.
 * @returns Per-instance finishes. Broad cloth highlights, smoother leather
 * and a small metal zipper are artistic approximations for studio lighting. */
export function bodyPaints(p: Human): Record<string, GalleryFinish> {
  return {
    shirt: { rgb: p.topColor, roughness: 0.86 },
    shirtTrim: binding(p.topColor),
    pants: { rgb: p.bottomColor, roughness: 0.88 },
    pantsTrim: binding(p.bottomColor),
    footwear: { rgb: p.shoeColor, roughness: p.shoes === "boots" ? 0.58 : 0.77 },
    sole: { rgb: p.trimColor, roughness: 0.72 },
    lace: { rgb: p.trimColor, roughness: 0.84 },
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
  "Shirt",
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
  "Waistband",
  "TrouserLeg",
  "Pocket",
  "Trainer",
  "Boot",
  "Outsole",
  "Lace",
];
