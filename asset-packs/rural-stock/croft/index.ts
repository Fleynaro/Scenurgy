import type { Detail } from "../workshop/stock";
import type { RuralProfile } from "./profile";
import { Frame } from "./frame";
import { hall } from "./hall";
import { yard } from "./strips";
export {
  ruralProfile,
  ruralAccess,
  toft,
  RuralFault,
  type RuralProfile,
  type RuralKind,
} from "./profile";

/** @param p - Surveyed commission in metres.
 * @param lod - Distance tier, independent of settlement density or cost.
 * @returns Static exterior leaf. No page ownership or neighbour lookup. */
export function ruralStockMeshes(p: RuralProfile, lod: Detail) {
  const frame = new Frame(p, lod);
  if (p.kind === "croft") yard(frame);
  else hall(frame);
  return frame.finish();
}
