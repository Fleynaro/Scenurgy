import {
  checkedGalleryValues,
  type GalleryBuilder,
  type GalleryBuildContext,
  type GalleryTextureQuality,
  type GalleryValues,
} from "@scenurgy/asset-sdk";
import { decode, defaults, fields, type Controls } from "./parameters";
export {
  decode as decodeAtAt,
  defaults as atAtDefaults,
  type Controls as AtAtControls,
} from "./parameters";

const levels = ["near", "mid", "far"] as const;
const schema = [
  ...fields,
  {
    key: "lod",
    label: "Geometry detail",
    kind: "select" as const,
    group: "Representation",
    options: levels.map((value) => ({ value, label: value })),
  },
];

/** @param values - Complete Models settings. @param quality - Pigment detail.
 * @param context - Independent device geometry ceiling.
 * @returns A new skinned model; no palette or still image at discovery time. */
async function inspect(
  values: GalleryValues,
  quality: GalleryTextureQuality,
  context?: GalleryBuildContext,
) {
  const { lod, ...patch } = checkedGalleryValues({ fields: schema }, values);
  const level = levels.findIndex((value) => value === lod);
  if (level < 0) throw RangeError("Invalid AT-AT LOD");
  return buildAtAt(level, patch as Partial<Controls>, quality, context);
}

/** @param lod - Near, Mid or Far. @param patch - Sparse builder recipe.
 * @param quality - Procedural material budget. @param context - Device cap.
 * @returns A fresh transferable model including playable clips, in metres. */
export async function buildAtAt(
  lod = 0,
  patch: Partial<Controls> = {},
  quality: GalleryTextureQuality = "standard",
  context?: GalleryBuildContext,
) {
  if (lod !== 0 && lod !== 1 && lod !== 2) throw RangeError("Invalid AT-AT LOD");
  const p = decode(patch);
  const { build } = await import("./builder");
  return build(p, context?.geometryQuality === "eco" && lod === 0 ? 1 : lod, quality);
}

/** @param name - Editable example. @param description - Visual intent.
 * @param changes - Independent numeric fields, never a mode switch. */
const example = (name: string, description: string, changes: Partial<Controls> = {}) => ({
  name,
  description,
  values: { ...defaults, ...changes, lod: "near" },
});
export const atAtGallery: GalleryBuilder = {
  id: "at-at",
  name: "AT-AT · Imperial walker",
  category: "Vehicles",
  description:
    "Articulated four-legged walker. Don Flexxeo (Viralis), ATAT Elite (free), CC BY-NC-SA 4.0. Adapted mesh; new rig, motion and procedural finishes.",
  tags: ["AT-AT", "ATAT", "Star Wars", "walker", "шагаход", "Imperial", "Viralis"],
  rigged: true,
  geometryQuality: true,
  heavy: true,
  fields: schema,
  presets: [
    example("Polar column", "Cool grey plate, dark bellows and scuffed foot drums."),
    example("Interior section", "Open cockpit and passenger decks on the left side.", {
      inspection: 2,
    }),
    example("Factory grey", "New painted steel; measured, short steps.", {
      seed: 45,
      wear: 0.04,
      dust: 0.03,
      runs: 0.08,
      gloss: 0.57,
      contrast: 0.22,
      period: 6.3,
      stride: 0.18,
    }),
    example("Salt flats", "Wide frame, ochre dust and deep drainage trails.", {
      seed: 271,
      width: 1.13,
      length: 1.05,
      legs: 0.94,
      enamel: 0xb7b1a2,
      trim: 0x857d6d,
      dust: 0.92,
      wear: 0.85,
      runs: 0.8,
      gloss: 0.13,
    }),
    example("Slate patrol", "Longer legs, slate trim and a slow high step.", {
      seed: 907,
      height: 24,
      width: 0.93,
      legs: 1.11,
      enamel: 0x88949e,
      trim: 0x485765,
      recess: 0x292c32,
      lift: 0.051,
      stride: 0.32,
      period: 6.8,
      contrast: 0.65,
    }),
  ],
  build: (values) => inspect(values, "standard"),
  buildGeometry: (values, context) => inspect(values, "standard", context),
  buildInspection: inspect,
};

/** @param patch - Controls for the neutral reference.
 * @returns Independent construction, pivots and optical shell inventory,
 * without materializing the surface buffers or compiling motion keys. */
export async function describeAtAt(patch: Partial<Controls> = {}) {
  const [{ construction }, { createDraft }, { directory }] = await Promise.all([
    import("./construction"),
    import("./rig"),
    import("./stock"),
  ]);
  const p = decode(patch),
    draft = createDraft(p);
  return {
    construction: construction(p, draft.joints),
    joints: draft.joints,
    shell: directory.map(([part, owner, paint, last, , indices]) => ({
      part,
      owner,
      paint,
      last,
      triangles: indices / 3,
    })),
  };
}
