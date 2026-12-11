import type { GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
/** Inspection swatches keyed by the actual slot appearance of each joinery member. */
export const joineryFinishes = {
  "interior:oakOil": { rgb: 0xac7344, roughness: 0.44 },
  "interior:walnutOil": { rgb: 0x70452e, roughness: 0.46 },
  "interior:saddleLeather": { rgb: 0x944426, roughness: 0.61 },
} satisfies Readonly<Record<string, GalleryFinish>>;
