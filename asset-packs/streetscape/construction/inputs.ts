import type { GalleryField } from "@scenurgy/asset-sdk";

/** A single checked control supplies the editor, defaults, examples and saved inputs. */
interface Dial<T extends string | boolean | number> {
  /** Admitted default, unrelated to display labels. */ readonly initial: T;
  /** @param key - Stable schema name. @returns Public editor contract. */ readonly field: (
    key: string,
  ) => GalleryField;
}
export type Dials = Readonly<Record<string, Dial<number | string | boolean>>>;
/** Preserve explicit enum domains at compile time. Only primitive part choices
 * such as the substrate may be selects, never the look of an entire model. */
export type Values<D extends Dials> = { readonly [K in keyof D]: D[K]["initial"] };
/** @param label - Physical meaning. @param initial - Default. @param min - Inclusive
 * lower endpoint. @param max - Inclusive upper endpoint. @param step - Quantum.
 * @param unit - Display unit or empty for a fraction. @param group - Editor section. */
export function range(
  label: string,
  initial: number,
  min = 0,
  max = 1,
  step = 0.01,
  unit = "",
  group = "Form",
): Dial<number> {
  return { initial, field: (key) => ({ key, kind: "range", label, min, max, step, unit, group }) };
}
/** @param label - Quantity. @param initial - Repetition default.
 * @param min - Minimum. @param max - Bounded count ceiling. */
export const count = (label: string, initial: number, min: number, max: number) =>
  range(label, initial, min, max, 1, "", "Assembly");
/** @param label - Optional member or connection. @param initial - Enabled at baseline. */
export const toggle = (label: string, initial: boolean): Dial<boolean> => ({
  initial,
  field: (key) => ({ key, kind: "toggle", label, group: "Assembly" }),
});
/** @param label - Packed sRGB8 finish. @param initial - 0xRRGGBB. */
export const tint = (label: string, initial: number): Dial<number> => ({
  initial,
  field: (key) => ({
    key,
    label,
    kind: "range",
    min: 0,
    max: 0xffffff,
    step: 1,
    display: "color",
    group: "Finish",
  }),
});
/** @param label - Part stock. @param initial - Default substrate.
 * @param other - Additional materials with independent finish controls. */
export function stockChoice<const T extends string>(
  label: string,
  initial: T,
  ...other: readonly T[]
): Dial<T> {
  return {
    initial,
    field: (key) => ({
      key,
      kind: "select",
      label,
      group: "Materials",
      options: [initial, ...other].map((value) => ({ value, label: value })),
    }),
  };
}
/** @param label - Meaning of the bounded list. @param help - Domain expected
 * after the strict JSON decoder. An empty list selects the analytical layout. */
export const pathInput = (label: string, help: string): Dial<string> => ({
  initial: "[]",
  field: (key) => ({ key, kind: "json", label, help, maxBytes: 2048, group: "Layout" }),
});
/** Shared physical finish options. Nothing dispatches on prestige, era or preset names. */
export const finish = {
  wear: range("Surface weathering", 0.13, 0, 1, 0.01, "", "Finish"),
  polish: range("Finish gloss", 0.44, 0, 1, 0.01, "", "Finish"),
  metal: tint("Metal coating", 0x31454d),
  trim: tint("Fittings", 0xbf9357),
};
export const lamp = {
  light: tint("Diffuser", 0xffdc92),
  emission: range("Self-light", 0.8, 0, 4, 0.05, "×", "Finish"),
};
export const wood = tint("Timber stain", 0x935c3b);
export const stone = tint("Masonry", 0xc0af97);
export const seed = count("Variation seed", 137, 0, 65535);
