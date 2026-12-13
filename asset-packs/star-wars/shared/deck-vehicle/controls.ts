import {
  checkedGalleryValues,
  type GalleryBuilder,
  type GalleryField,
  type GalleryModel,
} from "@scenurgy/asset-sdk";
export type Level = 0 | 1 | 2;
/** One tuple supplies both the strict decoder and the editable slider.
 * Length controls are in nominal metres unless a ratio is specified. */
export type Range = readonly [
  min: number,
  max: number,
  step: number,
  initial: number,
  label: string,
  group: string,
];
type Ranges = Readonly<Record<string, Range>>;
export type Numeric<T extends Ranges> = { readonly [K in keyof T]: number };
export const color = (label: string, value: number): Range => [
  0,
  0xffffff,
  1,
  value,
  label,
  "Coatings",
];
export const common = {
  scale: [0.2, 2, 0.01, 1, "Display scale ×", "Size"],
  standHeight: [0, 3, 0.01, 0, "Raise on supports (m)", "Support"],
  padWidth: [0.65, 1.35, 0.01, 1, "Pad width ×", "Support"],
  padLength: [0.6, 1.4, 0.01, 1, "Pad length ×", "Support"],
  shellTint: color("Main shell", 0x906732),
  trimTint: color("Contrasting trim", 0x433525),
  jointTint: color("Dark recess", 0x241f1c),
  strutTint: color("Support metal", 0x71675b),
  lightTint: color("Indicator glass", 0xfc301e),
  gloss: [0, 1, 0.01, 0.33, "Clear finish", "Coatings"],
  wear: [0, 1, 0.01, 0.54, "Scuffing", "Coatings"],
  variation: [0, 1, 0.01, 0.46, "Plate tonal range", "Coatings"],
  glow: [0, 3, 0.05, 1, "Lens brightness", "Coatings"],
  lod: [0, 2, 1, 0, "Geometry detail", "Inspection"],
} as const satisfies Ranges;
export type Stock = Numeric<typeof common>;
/** @param ranges - Legal numeric fields. @returns Preset-independent
 * admission and editor controls. Unknown keys are not silently discarded. */
export function controls<T extends Ranges>(ranges: T) {
  const fields = Object.entries(ranges).map<GalleryField>(
    ([key, [min, max, step, , label, group]]) => ({
      kind: "range",
      key,
      min,
      max,
      step,
      label,
      group,
      ...(max === 0xffffff ? { display: "color" } : {}),
    }),
  );
  const defaults = Object.fromEntries(
    Object.entries(ranges).map(([key, r]) => [key, r[3]]),
  ) as Numeric<T>;
  const decode = (patch: Partial<Numeric<T>> = {}) =>
    checkedGalleryValues({ fields }, { ...defaults, ...patch }) as Numeric<T>;
  return { fields, decode, defaults };
}
/** @param spec - Public name and search terms.
 * @param domain - A single editable recipe, used also for all presets.
 * @param examples - Independent assignments, never style selectors.
 * @param build - Geometry side of the public vehicle provider. */
export function card<P extends Stock>(
  spec: Pick<GalleryBuilder, "id" | "name" | "description" | "tags">,
  domain: { fields: GalleryField[]; decode: (values: Partial<P>) => P },
  examples: readonly (readonly [string, string, Partial<P>])[],
  build: (lod: Level, patch: Partial<P>) => Promise<GalleryModel>,
): GalleryBuilder {
  const { fields, decode } = domain;
  return {
    ...spec,
    category: "Vehicles",
    fields,
    presets: examples.map(([name, description, patch]) => ({
      name,
      description,
      values: { ...decode(patch) },
    })),
    build(input) {
      const p = decode(input as Partial<P>);
      return build(p.lod as Level, p);
    },
  };
}
