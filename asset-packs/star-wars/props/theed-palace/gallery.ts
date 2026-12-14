import type {
  GalleryBuilder,
  GalleryField,
  GalleryBuildContext,
  GalleryValues,
} from "@scenurgy/asset-sdk";
import { linkProp } from "../shared/provider";
import { inspectionModel } from "../shared/inspection";
import { palaceKinds, palaceProvider, palaceType } from "./identity";
import { models } from "./models";
import { linkPalaceProp } from "./provider";
const modes = ["near", "mid", "far"] as const;
const detail: GalleryField = {
  key: "lod",
  kind: "select",
  label: "Geometry detail",
  group: "Representation",
  options: modes.map((value) => ({ label: value, value })),
};
/** @param manifest - The same edition passed to the installed provider.
 * @returns Standalone editable cards. A room preset is not needed for any card. */
export function palaceGallery(manifest: {
  readonly namespace: string;
  readonly version: string;
}): GalleryBuilder[] {
  return palaceKinds.map((kind): GalleryBuilder => {
    const model = models[kind];
    return {
      id: "theed-" + kind,
      name: model.name,
      description: model.description,
      category: "Props",
      tags: ["Star Wars", "Theed", "Naboo", "palace", "furniture", kind],
      fields: [detail, ...model.fields],
      presetSheet: {
        url: new URL(`./${kind}/examples.jpg`, import.meta.url).href,
        columns: 3,
        aspect: 492 / 371,
      },
      presets: model.examples.map(([name, description, overrides]) => ({
        name,
        description,
        values: { ...model.settings(overrides, true), lod: "near" },
      })),
      build: (values) => render(values),
      buildGeometry: render,
    };
    async function render({ lod, ...raw }: GalleryValues, context?: GalleryBuildContext) {
      const level = modes.findIndex((v) => v === lod);
      if (level < 0) throw RangeError("Invalid palace prop detail");
      const p = model.settings(raw);
      const { buildGalleryProvider } = await import("@scenurgy/asset-sdk/gallery-provider");
      const subject = await buildGalleryProvider(
        manifest,
        (pin) =>
          context && level === 0
            ? linkProp(
                pin,
                inspectionModel(model),
                palaceProvider(kind),
                palaceType(kind),
                "palace",
              )
            : linkPalaceProp(pin, kind),
        p,
        level,
        1,
        model.finishes(p, level === 0),
        undefined,
        "standard",
        undefined,
        level === 0 ? context?.geometryQuality : undefined,
      );
      // A quiet receiver preserves stone and fabric contrast without putting
      // a spacecraft parking stripe through the palace furnishings.
      return {
        ...subject,
        ...(context && {
          facts: {
            ...subject.facts,
            "Geometry (effective)": level === 0 ? context.geometryQuality : "Distance LOD",
          },
        }),
        stage: { profile: "deck", floor: "matte" } as const,
      };
    }
  });
}
