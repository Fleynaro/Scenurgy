import {
  checkedGalleryValues,
  type GalleryBuilder,
  type GalleryBuildContext,
  type GalleryTextureQuality,
  type GalleryValues,
} from "@scenurgy/asset-sdk";
import { decode, defaults, fields, type Controls } from "./parameters";
export {
  decode as decodeAtTe,
  defaults as atTeDefaults,
  type Controls as AtTeControls,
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

/** @param level - Near (0), Mid (1) or Far (2).
 * @param patch - Sparse independent dimension and paint controls.
 * @param quality - Optical chart resolution, unrelated to tessellation.
 * @param context - Optional system budget. Eco caps only Near at Mid.
 * @returns New transferable mesh buffers, six feet and a seekable Action. */
export async function buildAtTe(
  level = 0,
  patch: Partial<Controls> = {},
  quality: GalleryTextureQuality = "standard",
  context?: GalleryBuildContext,
) {
  if (level !== 0 && level !== 1 && level !== 2) throw RangeError("Invalid AT-TE representation");
  const recipe = decode(patch);
  const { build } = await import("./builder");
  return build(recipe, level === 0 && context?.geometryQuality === "eco" ? 1 : level, quality);
}

/** @param patch - Physical design and colour controls.
 * @returns Immutable bind, slot ownership, support and distance declarations
 * without expanding vertex payloads or the movement archive. */
export async function describeAtTe(patch: Partial<Controls> = {}) {
  const { construction } = await import("./construction");
  return construction(decode(patch));
}

/** @returns The unadapted, image-free Action sampler inventory. */
export async function originalAtTeAction() {
  const { original } = await import("./rig");
  return original();
}

/** @param patch - Use the target model's uniform scale.
 * @returns Source-authored native clip separately from the skinned shell. */
export async function atTeWalk(patch: Partial<Controls> = {}) {
  const { walk } = await import("./rig");
  return walk(decode(patch).scale);
}

/** @param input - Full settings from the Models library.
 * @param quality - Display-only pigment tier. @param context - Geometry tier.
 * @returns Fully validated gallery asset for the selected representation. */
async function inspect(
  input: GalleryValues,
  quality: GalleryTextureQuality,
  context?: GalleryBuildContext,
) {
  const { lod, ...recipe } = checkedGalleryValues({ fields: schema }, input);
  return buildAtTe(
    levels.findIndex((value) => value === lod),
    recipe as Partial<Controls>,
    quality,
    context,
  );
}

/** @param name - Gallery label. @param description - Purpose of this colourway.
 * @param patch - Edits to the same reference. @returns An editable preset. */
function example(name: string, description: string, patch: Partial<Controls> = {}) {
  return { name, description, values: { ...defaults, ...patch, lod: "near" } };
}

/** Discovery stays small: heavy mesh, animation and maps are all lazy. */
export const atTeGallery: GalleryBuilder = {
  id: "at-te",
  name: "AT-TE · Republic walker",
  category: "Vehicles",
  description:
    "Six-legged walker. AT-TE Walker (Animated) by R3negadeAidan, CC BY 4.0. Adapted shell, skin and original Action; procedural paint.",
  tags: ["AT-TE", "ATTE", "Star Wars", "Republic", "walker", "шагаход", "R3negadeAidan"],
  rigged: true,
  heavy: true,
  geometryQuality: true,
  fields: schema,
  presets: [
    example("Republic", "Warm ceramic panels, oxblood identification and charcoal joints."),
    example("Cold weather", "Blue trim, pale plates and clean articulated feet.", {
      seed: 182,
      armor: 0xd5dbdf,
      stripe: 0x305880,
      repeat: 2,
      bandWidth: 0.46,
      dust: 0.15,
      rain: 0.28,
      accent: 0.9,
      marker: 0x82e8ff,
    }),
    example("Ochre basin", "Wide ochre markings, sand, exposed edges and worn lacquer.", {
      seed: 5304,
      armor: 0xc6ad83,
      stripe: 0xa25722,
      frame: 0x68554a,
      bandWidth: 0.85,
      offset: 0.15,
      gloss: 0.12,
      dust: 0.94,
      jointWear: 0.92,
      pitch: 0.79,
    }),
    example("Naval yard", "Bare overhaul, steel blue, lights off.", {
      seed: 501,
      armor: 0x889199,
      bandWidth: 0,
      accent: 0,
      frame: 0x53555c,
      contrast: 0.23,
      gloss: 0.7,
      jointWear: 0.1,
      dust: 0.05,
      rain: 0.08,
      glow: 0,
    }),
  ],
  build: (input) => inspect(input, "standard"),
  buildGeometry: (input, context) => inspect(input, "standard", context),
  buildInspection: inspect,
};
