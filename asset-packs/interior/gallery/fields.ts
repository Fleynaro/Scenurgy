import type { GalleryField } from "@scenurgy/asset-sdk";

/** @param limits - The construction codec's canonical metre/radian limits and defaults.
 * @param styles - Pack-owned construction families available for this builder.
 * @returns The common joinery finish and LOD controls plus the exact physical dimension domains.
 */
export function joineryFields(
  limits: Readonly<
    Record<string, { readonly min: number; readonly max: number; readonly unit: string }>
  >,
  styles: readonly { readonly value: string; readonly label: string }[],
): readonly GalleryField[] {
  return [
    { kind: "select", key: "style", label: "Construction", group: "Design", options: styles },
    {
      kind: "select",
      key: "wood",
      label: "Wood finish",
      group: "Design",
      options: [
        { value: "oak", label: "Oiled oak" },
        { value: "walnut", label: "Oiled walnut" },
      ],
    },
    {
      kind: "range",
      key: "seed",
      label: "Variation seed",
      group: "Design",
      min: 1,
      max: 9999,
      step: 1,
      help: "Changes the small bevel on the refined timber members.",
    },
    {
      kind: "select",
      key: "lod",
      label: "Geometry detail",
      group: "Representation",
      options: [
        { value: "near", label: "Refined" },
        { value: "far", label: "Coarse" },
      ],
    },
    ...Object.entries(limits).map(
      ([key, range]): GalleryField => ({
        key,
        kind: "range",
        group: "Dimensions",
        label:
          key.charAt(0).toUpperCase() +
          key.slice(1).replace(/[A-Z]/gu, (letter) => " " + letter.toLowerCase()),
        min: range.min,
        max: range.max,
        unit: range.unit,
        step: 0.001,
      }),
    ),
  ];
}
