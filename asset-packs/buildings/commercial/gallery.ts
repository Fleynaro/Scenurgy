import type { GalleryBuilder, GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import { commercialFields } from "./parameters";
import { examples } from "./examples";

/** The prompt translator and inspector receive identical scalar domains. Camera
 * sections are presentation controls, so a cut never edits the World recipe. */
export default [
  {
    id: "commercial",
    name: "Commercial",
    category: "Buildings",
    featured: true,
    heavy: true,
    description:
      "Design commercial and public buildings. Mix styles independently. A tower has its own entrance. Towers can share a podium and bridges. Near supports empty interiors. Cutaway storey counts from one at ground level.",
    tags: [
      "Commercial building",
      "Office",
      "Business centre",
      "Mall",
      "Hotel",
      "Retail",
      "Museum",
      "Bank",
      "Exhibition",
      "Architecture",
      "Tower",
      "Skybridge",
      "Station",
      "Skyscraper",
      "Общественное здание",
      "ТЦ",
      "ТРЦ",
      "Офис",
      "Небоскрёб",
      "Гостиница",
      "Торговый центр",
      "Банк",
      "Магазин",
      "Рынок",
      "Спортивный зал",
      "Sports hall",
      "Вокзал",
      "Музей",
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
        max: 120,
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
      ...commercialFields,
    ],
    /** @param values - Isolated complete gallery draft. @param destructible - Attach optional inspection damage.
     * @param quality - Optional inspection geometry independent of distance and materials. @returns The selected worker projection. */
    async build(values, destructible = false, quality?: GalleryGeometryQuality) {
      return (await import("./preview")).preview(values, destructible, quality);
    },
  },
] satisfies readonly GalleryBuilder[];
