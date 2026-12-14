import { levelView } from "../../shared/view";
import { crewStudy } from "../study";
import { checkedGalleryValues, type GalleryBuilder, type GalleryValues } from "@scenurgy/asset-sdk";
import type { Detail } from "./controls";

/** Presets store ordinary validated controls. No UI component reimplements
 * the shell or silently edits the camera-facing half of a construction. */
export function card<T extends GalleryValues>(
  id: string,
  name: string,
  description: string,
  previewImage: string,
  domain: {
    fields: GalleryBuilder["fields"];
    read: (lod: Detail, edits?: Partial<T>) => GalleryValues;
    defaults: T;
  },
  build: (lod: Detail, edits: Partial<T>) => ReturnType<GalleryBuilder["build"]>,
  recipes: readonly (readonly [string, string, Partial<T>])[],
): GalleryBuilder {
  return {
    id: "venator-" + id,
    name: "Venator · " + name,
    description,
    previewImage,
    category: "Levels",
    heavy: true,
    fields: domain.fields,
    tags: ["Star Wars", "Venator", "Republic", name, "Interior"],
    presets: recipes.map(([name, description, edits]) => ({
      name,
      description,
      values: domain.read(0, edits),
    })),
    async build(values, project = levelView) {
      const { lod, ...edits } = checkedGalleryValues(domain, values);
      if (lod !== 0 && lod !== 1 && lod !== 2) throw RangeError("Unknown deck detail");
      const source = await build(lod, edits as Partial<T>);
      const { meshes, facts, mechanisms } = source;
      return project(
        {
          stage: crewStudy(edits),
          meshes,
          ...(facts && { facts }),
          ...(mechanisms && { mechanisms }),
        },
        source,
      );
    },
  };
}
