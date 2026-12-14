import type { GalleryBuilder, GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import { houseFields } from "./parameters";
import { examples } from "./examples";

/** Gallery-only metadata. No geometry code, renderer or World is required to browse this card. */
export default [
  {
    id: "houses",
    previousKeys: ["houses/residential"],
    name: "Houses",
    category: "Buildings",
    featured: true,
    heavy: true,
    description:
      "Mix architectural influences, roof profiles and wings. Lift the roof with Cutaway storey to inspect empty rooms and stairs at Near.",
    tags: [
      "House",
      "Dwelling",
      "Residential house",
      "Architecture",
      "Cottage",
      "Home",
      "Procedural",
      "Interior",
      "Cabin",
      "Sci-fi",
      "Изба",
      "Дом",
    ],
    presets: examples,
    // The row-major atlas follows the editable recipes. Vite fingerprints it for both entry points.
    presetSheet: {
      url: new URL("./thumbnails.jpg", import.meta.url).href,
      columns: 4,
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
        max: 8,
        step: 1,
        help: "0 shows the whole house. At Near, lift the ceiling of the selected storey and everything above it. Choose Top for a floor plan.",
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
      ...houseFields,
    ],
    /** @param values - Complete editor state. @param destructible - Attach optional inspection damage.
     * @param quality - Optional inspection geometry independent of distance and materials. @returns One isolated worker representation. */
    async build(values, destructible = false, quality?: GalleryGeometryQuality) {
      return (await import("./preview")).preview(values, destructible, quality);
    },
  },
] satisfies readonly GalleryBuilder[];
