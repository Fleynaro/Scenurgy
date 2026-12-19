import { checkedGalleryValues, type GalleryField, type GalleryValues } from "@scenurgy/asset-sdk";
import { controls, metals, type Finish } from "../bridge/controls";
import type { Lod, TowerStock } from "../bridge/stock";

/** World-space metres in the transformed GLTF frame (not the raw FBX centimetres).
 * No child builder is allowed to recenter or stretch a module around its own bounds. */
export const referenceFrame = {
  sourceTriangles: 229052,
  sourceTitle: "Star Destroyer Bridge (Star Wars)",
  forwardGlassZ: -4.75,
  centreWalkwayTop: 0,
  centreWalkwayHalfWidth: 0.99,
  pitTop: -1.68,
  forwardBulkheadZ: 6.3,
  tableZ: 9.9,
  aftBulkheadZ: 13.44,
  aftEndZ: 18.91,
} as const;

/** An installation can end its forward overhead services under the ship's
 * own roof. This is a physical closed endpoint, not a cutaway or renderer mask. */
export interface BridgeInstallationFit {
  readonly serviceLeadZ: number;
  /** Seal the floor against the fixed Venator pod side-wall aperture. */
  readonly sealFlankFloor?: boolean;
}

/** @param yard - A single sizing/write pass, not an engine or Babylon scene.
 * @param seed - Deterministic surface or dressing variation, never a spatial offset.
 * @param fit - Optional forward-clearance constraint from an actual host envelope. */
export type BridgeModule = (yard: TowerStock, seed: number, fit?: BridgeInstallationFit) => void;

const finishControls = controls({
  ...metals,
  deckReflection: [0, 1, 0.01, 0.52, "Polished deck reflection", "Surface"],
  glassTint: [0, 0xffffff, 1, 0x7d8c99, "Glazing tint", "Palette"],
  opacity: [0.05, 0.7, 0.01, 0.14, "Glazing opacity", "Surface"],
  lod: [0, 2, 1, 0, "Detail level", "Inspection"],
} as const);
export const replacementFields: readonly GalleryField[] = [
  ...finishControls.fields,
  { key: "cutaway", kind: "toggle", label: "Remove overhead for inspection", group: "Inspection" },
  { key: "stars", kind: "toggle", label: "Stars beyond glass", group: "Inspection" },
];
export const replacementDefaults = {
  ...finishControls.defaults,
  shellTint: 0x50545c,
  deckTint: 0x1b1b20,
  ribTint: 0x383c43,
  panelTint: 0x34383e,
  trimTint: 0x93999f,
  lampTint: 0xf5ebd7,
  screenTint: 0x73c2ef,
  signalTint: 0xd95144,
  roughness: 0.52,
  polish: 0.82,
  wear: 0.06,
  glow: 0.95,
  cutaway: false,
  stars: true,
} as const;
export type ReplacementSettings = Finish & {
  readonly deckReflection: number;
  readonly lod: Lod;
  readonly cutaway: boolean;
  readonly stars: boolean;
};

/** @param edits - Sparse gallery/input settings; a caller must not smuggle a new extent,
 * a foreign field or a fractional LOD into this surveyed design.
 * @returns Complete settings validated with the same schema the editor displays. */
export function readReplacementSettings(edits: GalleryValues = {}): ReplacementSettings {
  return checkedGalleryValues(
    { fields: replacementFields },
    { ...replacementDefaults, ...edits },
  ) as ReplacementSettings;
}
