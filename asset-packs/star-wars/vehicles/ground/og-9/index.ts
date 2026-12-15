import {
  checkedGalleryValues,
  type GalleryBuilder,
  type GalleryBuildContext,
  type GalleryTextureQuality,
  type GalleryValues,
} from "@scenurgy/asset-sdk";
import { decode, defaults, fields, type Controls } from "./parameters";
export {
  decode as decodeOg9,
  defaults as og9Defaults,
  type Controls as Og9Controls,
} from "./parameters";

const levels = ["near", "mid", "far"] as const;
const schema = [
  ...fields,
  {
    key: "lod",
    label: "Geometry detail",
    group: "Representation",
    kind: "select" as const,
    options: levels.map((value) => ({ value, label: value })),
  },
];
/** @param lod - Distance 0..2. @param patch - Sparse parameter overrides.
 * @param quality - Paint only. @param context - Independent device geometry
 * ceiling. @returns A fresh four-legged walker, ready for native Animate. */
export async function buildOg9(
  lod = 0,
  patch: Partial<Controls> = {},
  quality: GalleryTextureQuality = "standard",
  context?: GalleryBuildContext,
) {
  if (lod !== 0 && lod !== 1 && lod !== 2) throw RangeError("Unknown OG-9 LOD");
  const p = decode(patch);
  const { build } = await import("./builder");
  return build(p, context?.geometryQuality === "eco" && lod === 0 ? 1 : lod, quality);
}
/** @param patch - Same profile as buildOg9.
 * @returns Neutral construction, palette and the original node IDs without
 * expanding any of the compressed surface layers. */
export async function describeOg9(patch: Partial<Controls> = {}) {
  const p = decode(patch);
  const [{ construction }, { bind }, { layout }] = await Promise.all([
    import("./construction"),
    import("./stock"),
    import("./layout"),
  ]);
  return {
    construction: construction(p),
    joints: layout(p).joints,
    sourceNodes: bind.map((r) => r[3]),
  };
}
/** @param patch - Instance proportions and movement settings.
 * @returns A separate walk for the matching 55-joint bind skeleton. */
export async function og9Walk(patch: Partial<Controls> = {}) {
  const { cycle } = await import("./rig");
  return cycle(decode(patch), true);
}
/** @param values - Full gallery edit. @param quality - Surface tier.
 * @param context - Independent geometry ceiling. @returns Validated worker build. */
function inspect(
  values: GalleryValues,
  quality: GalleryTextureQuality,
  context?: GalleryBuildContext,
) {
  const { lod, ...rest } = checkedGalleryValues({ fields: schema }, values);
  return buildOg9(
    levels.findIndex((k) => k === lod),
    rest as Partial<Controls>,
    quality,
    context,
  );
}
const preset = (name: string, description: string, patch: Partial<Controls> = {}) => ({
  name,
  description,
  values: { ...defaults, ...patch, lod: "near" },
});
export const og9Gallery: GalleryBuilder = {
  id: "og-9",
  name: "OG-9 · Homing Spider Droid",
  category: "Vehicles",
  rigged: true,
  geometryQuality: true,
  description:
    "Four articulated legs on a shared 55-joint skin. Animate for a measured four-beat walk. Adapted from Mind Mulch for The Masses, CC BY 4.0.",
  tags: ["OG-9", "OG9", "walker", "Homing Spider Droid", "quadruped", "паук", "скелет", "ходьба"],
  fields: schema,
  presets: [
    preset("Graphite", "Steel struts, weathered red collars and an even four-beat gait."),
    preset("Ochre flats", "Warm primer, dust-scoured pads and a longer stride.", {
      seed: 820,
      width: 1.05,
      height: 7.6,
      steel: 0xa9927e,
      enamel: 0xa67456,
      hinge: 0x594639,
      band: 0x673f32,
      period: 3.75,
      stride: 0.33,
      lift: 0.078,
      wear: 0.72,
      dust: 0.86,
      rain: 0.1,
    }),
    preset("Depot", "Short steps, new pale enamel and cobalt bands.", {
      seed: 36,
      period: 5.4,
      stride: 0.14,
      lift: 0.031,
      swing: 0.18,
      enamel: 0xc2c8bd,
      steel: 0xb5b7bc,
      band: 0x384966,
      gloss: 0.68,
      dust: 0.13,
      rain: 0.05,
      wear: 0.09,
    }),
    preset("High clearance", "Long base, steep lift and heavy weather streaks.", {
      height: 8.1,
      length: 1.12,
      seed: 561,
      enamel: 0x69695a,
      band: 0xaf843a,
      wear: 0.79,
      rain: 0.94,
      period: 5.65,
      lift: 0.08,
      sway: 0.018,
    }),
  ],
  build: (values) => inspect(values, "standard"),
  buildGeometry: (values, ctx) => inspect(values, "standard", ctx),
  buildInspection: inspect,
};
