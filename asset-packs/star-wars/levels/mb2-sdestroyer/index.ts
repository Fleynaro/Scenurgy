import { checkedGalleryValues, type GalleryBuilder } from "@scenurgy/asset-sdk";
import { interiorStage } from "../shared/interior-stage";
import { buildDressedLevel } from "./dressing";
import { metresPerUnit, surveyOrigin } from "./layout";
import type { Detail } from "./modules";

const lods = ["near", "mid", "far"] as const;
const fields = [
  {
    kind: "select",
    key: "lod",
    label: "Mesh LOD",
    group: "Level of detail",
    options: lods.map((value) => ({ value, label: value[0]!.toUpperCase() + value.slice(1) })),
  },
] as const satisfies GalleryBuilder["fields"];

// Open inside the central cargo approach, looking into the authored survey
// volume rather than outside the closed walls of the level.
const point = (p: readonly [number, number, number]) =>
  [
    (p[0] - surveyOrigin[0]) * metresPerUnit,
    (p[1] - surveyOrigin[1]) * metresPerUnit,
    (p[2] - surveyOrigin[2]) * metresPerUnit,
  ] as const;
const stage = interiorStage({
  width: 15,
  height: 9,
  depth: 16,
  center: point([2520, 250, -1930]),
  heading: 0,
  camera: [...point([2644, 164, -1592]), ...point([2470, 46, -1940]), 1.2],
  tint: 0xe9e3d6,
  accent: 0xb8ccdf,
  sky: "none",
  intensity: 1.26,
});

/** Public inspection of the existing surveyed layout, not a fully playable
 * World map. The original source archive is not used by the runtime. */
export const mb2StarDestroyerCard: GalleryBuilder = {
  id: "mb2-sdestroyer-level",
  name: "Star Destroyer · MB2 (draft)",
  category: "Levels",
  tags: ["MB2", "Star Destroyer", "Interior", "Draft"],
  heavy: true,
  previewImage: new URL("./models-draft.jpg", import.meta.url).href,
  description:
    "Draft modular reconstruction of the MB2 Star Destroyer interior. Inspect the authored shell, passage hatches and cargo layout; full player traversal is not yet a public mode.",
  fields,
  presets: [
    {
      name: "Surveyed layout",
      description: "The original-position draft at Mid detail.",
      values: { lod: "mid" },
    },
  ],
  build(input) {
    const values = checkedGalleryValues({ fields }, input);
    const detail = lods.findIndex((lod) => lod === values.lod);
    if (detail < 0) throw new RangeError("Invalid MB2 mesh LOD");
    const { meshes, mechanisms } = buildDressedLevel(detail as Detail);
    return { meshes, mechanisms, stage };
  },
};
