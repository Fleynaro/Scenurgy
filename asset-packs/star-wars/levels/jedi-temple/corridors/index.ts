import { windowGallery } from "./window-gallery";
import { processionalStair } from "./processional-stair";
import { gildedArcade } from "./gilded-arcade";
import { lanternPassage } from "./lantern-passage";
export { buildTempleCorridor, templeCorridorBudget } from "./build";
export {
  corridorControls,
  corridorFields,
  type CorridorControls,
  type Edits,
  type Detail,
} from "./controls";
export { planTempleCorridor, type CorridorPlan } from "./plan";
export { templeCorridorSymbols } from "./identity";
export { windowGallery, processionalStair, gildedArcade, lanternPassage };
/** Source folder order, not a layout or a required neighbour order. */
export const templeCorridorBuilders = [
  windowGallery,
  processionalStair,
  gildedArcade,
  lanternPassage,
] as const;
export const templeCorridorCards = templeCorridorBuilders.map((b) => b.card);
