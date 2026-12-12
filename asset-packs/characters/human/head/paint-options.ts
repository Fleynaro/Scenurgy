import type { GalleryField } from "@scenurgy/asset-sdk";

/** Independent cosmetic layer. Placement uses anatomical left and right.
 * Dyes are opaque sRGB8 pigments. Scale and lift are normalized design
 * coordinates, so the same motif follows narrow and wide faces. */
export const paintDefaults = {
  facePaint: "none" as
    | "none"
    | "stripes"
    | "chevrons"
    | "stars"
    | "festival"
    | "lightning"
    | "diamonds",
  paintSide: "both" as "both" | "left" | "right",
  paintColor: 0x254861,
  accentColor: 0xeac887,
  paintScale: 0.76,
  paintHeight: 0.5,
};

/** Standalone group so the cosmetics can be edited without exposing all
 * anatomical dimensions. Keep both swatches even when the layer is removed. */
export const paintFields: readonly GalleryField[] = [
  {
    key: "facePaint",
    group: "Face paint",
    label: "Pattern",
    kind: "select",
    options: [
      { value: "none", label: "None" },
      { value: "stripes", label: "Racing stripes" },
      { value: "chevrons", label: "Chevrons" },
      { value: "stars", label: "Constellation" },
      { value: "festival", label: "Festival rays" },
      { value: "lightning", label: "Lightning" },
      { value: "diamonds", label: "Harlequin diamonds" },
    ],
  },
  {
    key: "paintSide",
    group: "Face paint",
    label: "Paint placement",
    kind: "select",
    options: [
      { value: "both", label: "Both sides" },
      { value: "left", label: "Character’s left" },
      { value: "right", label: "Character’s right" },
    ],
  },
  ...(["paintColor", "accentColor"] as const).map(
    (key): GalleryField => ({
      key,
      group: "Face paint",
      kind: "range",
      display: "color",
      step: 1,
      min: 0,
      max: 0xffffff,
      label: key === "paintColor" ? "Main pigment" : "Accent pigment",
    }),
  ),
  ...(["paintScale", "paintHeight"] as const).map(
    (key): GalleryField => ({
      key,
      group: "Face paint",
      kind: "range",
      min: 0,
      max: 1,
      step: 0.01,
      label: key === "paintScale" ? "Pattern size" : "Pattern height",
    }),
  ),
];
