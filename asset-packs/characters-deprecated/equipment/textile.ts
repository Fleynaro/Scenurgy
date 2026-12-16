import type { GalleryField, GalleryValues } from "@scenurgy/asset-sdk";

/** @param key - Persistent parameter name. @param label - Short inspector label.
 * @returns A packed sRGB8 swatch. Black is a valid dye, never a default sentinel. */
export function swatch(key: string, label: string): GalleryField {
  return {
    kind: "range",
    key,
    label,
    group: "Fabric",
    display: "color",
    min: 0,
    max: 0xffffff,
    step: 1,
  };
}

/** @param key - Persistent parameter name. @param label - Inspector text.
 * @returns A normalized textile response in hundredths, matching the editor. */
export function response(key: string, label: string): GalleryField {
  return { kind: "range", key, label, group: "Fabric", min: 0, max: 1, step: 0.01 };
}

/** @param values - Validated provider fields. @param key - Numeric control.
 * @returns The actual number; do not silently coerce a selector or toggle. */
export function scalar(values: GalleryValues, key: string): number {
  const v = values[key];
  if (typeof v !== "number" || !Number.isFinite(v)) throw Error("Missing textile control " + key);
  return v;
}
