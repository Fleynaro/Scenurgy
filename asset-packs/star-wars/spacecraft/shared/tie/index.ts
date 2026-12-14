import type { GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import { starKey } from "../../ships/cruiser/identity";
import type { TieKit } from "./construction";
import { decodeTieParameters, type TieControls, type TieParameters } from "./parameters";
import { renderTie } from "./preview";
export {
  decodeTieParameters,
  tieDefaults,
  tieFields,
  type TieControls,
  type TieParameters,
} from "./parameters";
export { type TieAnchors, construction, anchors } from "./construction";
export { stage, inspection as tieInspectionManifest, type TieModel } from "./preview";
export { layout } from "./drawing";
export { mountTieHatch, tieHatchControlId, type TieHatchMount } from "./hatch-mechanism";
/** Standalone module for a sibling hull. Its origin is the projection of the
 * pod centre onto the deck; it includes no neighbouring wing geometry. */
const design = starKey("tie-pod-v1");
export const podKit: TieKit<TieParameters> = {
  provider: starKey("tiePod"),
  design,
  name: "TIE pilot module",
  decode: (input) => decodeTieParameters(input, design),
  draw: () => {},
  contacts: () => {},
  feet: () => [],
  extent: (p) => [p.radius + 0.1, p.height, p.radius + 0.2],
};
/** @param level - 0 near, 1 intermediate, 2 far. @param patch - Sparse edits.
 * @param quality - Optional fitting detail at the nearest distance cut.
 * @returns Checked, reusable cabin, including attachment and semantic records. */
export const buildTiePod = (
  level = 0,
  patch: Partial<TieControls> = {},
  quality?: GalleryGeometryQuality,
) => renderTie(podKit, level, podKit.decode(patch), quality);
