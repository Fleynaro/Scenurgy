import { levelView } from "../../shared/view";
import { interiorStage } from "../../shared/interior-stage";
import { mainHangarDefaults } from "../main-hangar";
import { checkedGalleryValues, type GalleryBuilder } from "@scenurgy/asset-sdk";
import { buildInvisibleHandLayout } from "./builder";
import { shipLayoutFields, shipLayoutPresets } from "./controls";

export { buildInvisibleHandLayout } from "./builder";
export { shipLayoutBudget } from "./assembly";
export { auditShipLayout } from "./audit";
export {
  shipLayoutFields,
  shipLayoutDefaults,
  shipLayoutPresets,
  type ShipLayoutControls,
} from "./controls";
export { shipLayoutSymbols } from "./identity";

/** Editable Models preview; no unregistered actor or implicit hull load. */
export const shipLayoutGallery: GalleryBuilder = {
  id: "invisible-hand-ship-layout",
  name: "Invisible Hand · Ship Layout",
  category: "Levels",
  heavy: true,
  previewImage: new URL("./overview.jpg", import.meta.url).href,
  description:
    "Forward command bridge, capsule gallery and paired hangar loops to an express shaft and the General’s Quarters.",
  tags: [
    "Star Wars",
    "Invisible Hand",
    "Interior",
    "Bridge",
    "Main Hangar",
    "Turbolifts",
    "General’s Quarters",
  ],
  fields: shipLayoutFields,
  presets: shipLayoutPresets,
  async build(values, project = levelView) {
    const { lod, ...edits } = checkedGalleryValues({ fields: shipLayoutFields }, values);
    if (lod !== 0 && lod !== 1 && lod !== 2) throw RangeError("Unknown ship detail");
    const source = await buildInvisibleHandLayout(lod, edits, true);
    const { meshes, facts } = source;
    const { width, height, depth, lamp, gain } = mainHangarDefaults;
    return project(
      {
        meshes,
        facts,
        ...(source.mechanisms && { mechanisms: source.mechanisms }),
        ...(source.motionParents && { motionParents: source.motionParents }),
        stage: interiorStage({
          width,
          height,
          depth,
          heading: Math.PI / 2,
          cutaway: edits.cutaway === true,
          sky: "stars",
          tint: lamp,
          glow: gain,
        }),
      },
      source,
    );
  },
};
