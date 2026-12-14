import type { GalleryBuilder, GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import { apartmentFields } from "./parameters";
import { examples } from "./examples";

/** The prompt translator and inspector receive identical scalar domains. Camera
 * sections are presentation controls, so a cut never edits the World recipe. */
export default [
  {
    id: "apartments",
    name: "Apartments",
    category: "Buildings",
    featured: true,
    heavy: true,
    description:
      "Design apartment blocks, tenements, courtyard housing or towers. Style weights mix independently. Each section has its own entrance. Interior rooms appear at Near only. Use Cutaway storey and Top to inspect a plan.",
    tags: [
      "Apartment building",
      "Residential",
      "Architecture",
      "Tenement",
      "Courtyard",
      "Flats",
      "Skyscraper",
      "Housing",
      "Condominium",
      "ЖК",
      "Многоэтажка",
      "Хрущёвка",
      "Многоквартирный дом",
      "Панелька",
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
        max: 100,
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
      ...apartmentFields,
    ],
    /** @param values - Isolated complete gallery draft. @param destructible - Attach optional inspection damage.
     * @param quality - Optional inspection geometry independent of distance and materials. @returns The selected worker projection. */
    async build(values, destructible = false, quality?: GalleryGeometryQuality) {
      return (await import("./preview")).preview(values, destructible, quality);
    },
  },
] satisfies readonly GalleryBuilder[];
