import { bomberInstruments } from "./instruments";
import type { GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import { anchors, construction, type TieKit } from "../../shared/tie/construction";
import { inspection, renderTie } from "../../shared/tie/preview";
import { linker } from "../../shared/tie/provider";
import { casingContacts, casings } from "./casings";
import { collectorContacts, collectors, feet, exteriorCamera } from "./collectors";
import {
  bomberDesign,
  bomberProvider,
  decodeBomberParameters,
  stations,
  type BomberControls,
  type BomberParameters,
} from "./parameters";

/** One family worker job. The common pressure shell, hinge, viewport, controls,
 * physical anchors and aft collar are not copied or converted to a second mesh
 * format. This edition only inserts the extension between shell and collar. */
export const bomberKit: TieKit<BomberParameters> = {
  name: "Imperial TIE Bomber",
  provider: bomberProvider,
  design: bomberDesign,
  decode: decodeBomberParameters,
  tailExtension: (p) => p.extension,
  instruments: bomberInstruments,
  draw(p, l, put) {
    casings(p, put);
    collectors(p, l, put);
  },
  contacts(p, _l, box) {
    casingContacts(p, box);
    collectorContacts(p, box);
  },
  feet,
  extent(p) {
    const { pitch, hubZ, end } = stations(p);
    // Include the longitudinal sweep at the two ends and the proud hub nuts.
    return [
      pitch + p.span / 2 + 0.34,
      p.height,
      Math.max(-end + 0.25, Math.abs(hubZ) + p.chord / 2 + Math.abs(p.sweep) + 0.12),
    ];
  },
  camera: exteriorCamera,
};
/** Inspect-only symbols; never replace an authenticated World installation. */
export const bomberInspection = () => inspection(bomberKit);
export const linkTieBomber = linker(bomberKit);
/** @param patch - Sparse physical edits. @returns Invariant semantic, contact and port evidence. */
export const bomberConstruction = (patch: Partial<BomberControls> = {}) =>
  construction(bomberKit, decodeBomberParameters(patch));
/** @param patch - Sparse controls. @returns Pilot and optional deck datums in asset space. */
export const bomberAnchors = (patch: Partial<BomberControls> = {}) =>
  anchors(bomberKit, decodeBomberParameters(patch));
/** @param level - One of 0/1/2. @param patch - Editable physical controls.
 * @param quality - Optional near cockpit detailing, independent of materials.
 * @returns Validated provider output, independently of the stage camera. */
export const buildTieBomber = (
  level = 0,
  patch: Partial<BomberControls> = {},
  quality?: GalleryGeometryQuality,
) => renderTie(bomberKit, level, decodeBomberParameters(patch), quality);
