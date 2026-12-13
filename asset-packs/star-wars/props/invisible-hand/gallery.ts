import type { GalleryBuilder, GalleryField } from "@scenurgy/asset-sdk";
import { handKinds } from "./identity";
import { models } from "./models";
import { linkHandProp } from "./provider";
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
export function handGallery(manifest: {
  readonly namespace: string;
  readonly version: string;
}): GalleryBuilder[] {
  return handKinds.map((kind): GalleryBuilder => {
    const model = models[kind];
    return {
      id: "hand-" + kind,
      name: model.name,
      description: model.description,
      category: "Props",
      tags: ["Star Wars", "Invisible Hand", "Observation deck", "General’s Quarters", kind],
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
      async build({ lod, ...raw }) {
        const level = modes.findIndex((v) => v === lod);
        if (level < 0) throw RangeError("Invalid hand prop detail");
        const p = model.settings(raw);
        const { buildGalleryProvider } = await import("@scenurgy/asset-sdk/gallery-provider");
        return buildGalleryProvider(
          manifest,
          (pin) => linkHandProp(pin, kind),
          p,
          level,
          1,
          model.finishes(p),
        );
      },
    };
  });
}
