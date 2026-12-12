import kettle from "../kitchen/kettle";
import saucepan from "../kitchen/saucepan";
import fryingPan from "../kitchen/frying-pan";
import stockpot from "../kitchen/stockpot";
import colander from "../kitchen/colander";
import cuttingBoard from "../kitchen/cutting-board";
import rollingPin from "../kitchen/rolling-pin";
import whisk from "../kitchen/whisk";
import ladle from "../kitchen/ladle";
import grater from "../kitchen/grater";
import type { GalleryBuilder, GalleryValues } from "@scenurgy/asset-sdk";
import type { Level } from "./forge";
import { construct } from "./construct";
const catalogue = [
  kettle,
  saucepan,
  fryingPan,
  stockpot,
  colander,
  cuttingBoard,
  rollingPin,
  whisk,
  ladle,
  grater,
] as const satisfies readonly GalleryBuilder[];
export default catalogue;
const byId = new Map(catalogue.map((item) => [item.id, item]));
function get(id: string) {
  const item = byId.get(id);
  if (!item) throw Error("Unrecognised homeware: " + id);
  return item;
}
/** Prepared bounds and addresses for an editor or an independently admitted host. */
export function prepareHomeware(id: string, values: GalleryValues) {
  return construct(get(id), values);
}
/** Only tessellate the requested level; no previews, other LODs or saved-state writes. */
export function buildHomeware(id: string, values: GalleryValues, level: Level) {
  return get(id).render(values, level);
}
