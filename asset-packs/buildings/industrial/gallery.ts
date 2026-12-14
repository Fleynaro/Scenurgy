import type { GalleryBuilder, GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import { industrialFields } from "./parameters";
import { examples } from "./examples";

/** The prompt translator and inspector receive identical scalar domains. Camera
 * sections are presentation controls, so a cut never edits the World recipe. */
export default [
  {
    id: "industrial",
    name: "Industrial",
    category: "Buildings",
    featured: true,
    heavy: true,
    description:
      "Build a factory, hangar, power station, depot, warehouse, workshop or mill. Mix architectural weights, shape the roof and loading yard and edit the service rooms. Use Near with Interior on and Cutaway storey above zero to inspect the plan.",
    tags: [
      "Factory",
      "Mill",
      "Power station",
      "Hangar",
      "Warehouse",
      "Depot",
      "Workshop",
      "Industrial",
      "Refinery",
      "Logistics",
      "Завод",
      "Фабрика",
      "Цех",
      "Промышленное здание",
      "Депо",
      "Ангар",
      "Склад",
      "Мельница",
      "Электростанция",
      "Мастерская",
    ],
    presets: examples,
    presetSheet: {
      url: new URL("./thumbnails.jpg", import.meta.url).href,
      columns: 6,
      aspect: 1.25,
    },
    fields: [
      {
        key: "lod",
        kind: "select",
        group: "Representation",
        label: "Geometry detail",
        options: [
          { value: "near", label: "Near" },
          { value: "mid", label: "Mid" },
          { value: "far", label: "Far" },
        ],
      },
      {
        key: "cutaway",
        kind: "range",
        group: "Representation",
        label: "Cutaway storey",
        min: 0,
        max: 10,
        step: 1,
        help: "0 shows the exterior. With rooms enabled at Near, lift everything above the chosen floor.",
      },
      {
        key: "seed",
        kind: "range",
        group: "Representation",
        label: "Variation seed",
        min: 1,
        max: 99999,
        step: 1,
      },
      ...industrialFields,
    ],
    /** @param values - Isolated complete gallery draft. @param destructible - Attach optional inspection damage.
     * @param quality - Optional inspection geometry independent of distance and materials. @returns The selected worker projection. */
    async build(values, destructible = false, quality?: GalleryGeometryQuality) {
      return (await import("./preview")).preview(values, destructible, quality);
    },
  },
] satisfies readonly GalleryBuilder[];
