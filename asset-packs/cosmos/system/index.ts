import type {
  GalleryBuilder,
  GalleryField,
  GalleryModel,
  GalleryPreset,
  GalleryValues,
} from "@scenurgy/asset-sdk";
import { composeSpaceSystem } from "./compose";
import { examples } from "./examples";
import { indexProviders, validateControls } from "./providers";
import { decodeSpaceLayout, layoutLimits } from "./request";

export { composeSpaceSystem } from "./compose";
export type { SpaceComposition } from "./compose";
export type { SpacePlacement } from "./placement";
export { decodeSpaceLayout } from "./request";
export type {
  SpaceAppearance,
  SpaceAtlas,
  SpaceBody,
  SpaceLayout,
  SpaceOrbit,
  SpaceSystemRequest,
} from "./request";
export { spaceSystemExamples } from "./titles";

/** An injected composition boundary. It owns no global registry, terrain or renderer. */
class SpaceSystemBuilder implements GalleryBuilder {
  readonly id = "space-system";
  readonly name = "Space system";
  readonly category = "Cosmos";
  readonly description =
    "Place stars, planets, moons, debris and deep-sky objects in a terrain-free scene. Edit the complete layout in metres.";
  readonly tags = [
    "solar system",
    "space",
    "cosmos",
    "orbit",
    "galaxy",
    "star",
    "planet",
    "asteroid",
    "composition",
  ];
  readonly heavy = true;
  readonly featured = true;
  readonly fields: readonly GalleryField[] = [
    {
      key: "projection",
      label: "Scale",
      kind: "select",
      options: [
        { value: "atlas", label: "Atlas · separated scales" },
        { value: "physical", label: "Physical · linear" },
      ],
      help: "Atlas compresses distances and radii independently. At physical scale, small bodies can appear subpixel.",
    },
    {
      key: "lod",
      label: "Detail ceiling",
      help: "Near gives full detail to one focal body. Companion detail follows displayed radius × detailWeight. Sky is at most medium.",
      kind: "select",
      options: [
        { value: "near", label: "Near" },
        { value: "mid", label: "Medium" },
        { value: "far", label: "Far" },
      ],
    },
    { key: "starfield", label: "Star background", kind: "toggle" },
    {
      key: "showOrbits",
      label: "Orbital guides",
      kind: "toggle",
      help: "Illustrative paths for bodies using orbital elements; not simulated motion.",
    },
    {
      key: "layout",
      label: "Space layout · JSON",
      kind: "json",
      maxBytes: layoutLimits.maxBytes,
      help: "1–64 bodies. Give each an id, builder, radiusM and atM: [x,y,z] or orbit. Optional parent, rotationDeg, preset (from zero) and child values. Y is up.",
    },
  ];
  readonly presets: readonly GalleryPreset[];
  readonly #sources: readonly GalleryBuilder[];
  constructor(sources: readonly GalleryBuilder[]) {
    this.#sources = [...sources];
    this.presets = examples(indexProviders(this.#sources));
  }
  async build(values: GalleryValues): Promise<GalleryModel> {
    validateControls(this.fields, values, this.id);
    const { layout, projection, lod, starfield, showOrbits } = values;
    if (
      typeof layout !== "string" ||
      (projection !== "physical" && projection !== "atlas") ||
      (lod !== "near" && lod !== "mid" && lod !== "far") ||
      typeof starfield !== "boolean" ||
      typeof showOrbits !== "boolean"
    )
      throw new TypeError("Invalid space system controls");
    return (
      await composeSpaceSystem(this.#sources, {
        ...decodeSpaceLayout(layout),
        projection,
        lod,
        starfield,
        showOrbits,
      })
    ).model;
  }
}

/** @param sources - Installed body and sky builders, excluding this composer.
 * @returns A Gallery builder whose editable examples are complete, portable recipes. */
export function makeSystemGallery(sources: readonly GalleryBuilder[]): GalleryBuilder {
  return new SpaceSystemBuilder(sources);
}
