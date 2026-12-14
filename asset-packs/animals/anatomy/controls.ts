import { checkedGalleryValues, type GalleryField } from "@scenurgy/asset-sdk";
import { ContractFault } from "@scenurgy/contracts";

/** Field and initial value travel together: the editor and the worker cannot
 * interpret the same saved recipe using different parameter domains. */
type Field<T> = { initial: T; describe: (key: string) => GalleryField };
export type Schema = Readonly<Record<string, Field<string | number | boolean>>>;
/** Preserve literal selector IDs, instead of reducing each to 'string'. */
export type Values<S extends Schema> = { readonly [K in keyof S]: S[K]["initial"] };
/** @param group - Editor section. @param label - Caption and units.
 * @param initial - Neutral value. @param min - Lower end. @param max - Upper
 * end. @param step - Increment shared by admission and the controls. */
export function slider(
  group: string,
  label: string,
  initial = 0.5,
  min = 0,
  max = 1,
  step = 0.01,
): Field<number> {
  return { initial, describe: (key) => ({ key, group, label, kind: "range", min, max, step }) };
}
/** @param label - Pigment role. @param initial - 24-bit sRGB. */
export function dye(label: string, initial: number): Field<number> {
  return {
    initial,
    describe: (key) => ({
      key,
      group: "Pigments",
      label,
      kind: "range",
      min: 0,
      max: 0xffffff,
      step: 1,
      display: "color",
    }),
  };
}
/** @param group - Editor section. @param label - Caption. @param options -
 * Stable wire IDs; the first is the default, labels are presentation only. */
export function select<const T extends readonly [string, ...string[]]>(
  group: string,
  label: string,
  ...options: T
): Field<T[number]> {
  return {
    initial: options[0],
    describe: (key) => ({
      key,
      group,
      label,
      kind: "select",
      options: options.map((value) => ({
        value,
        label: value.replace(/^./u, (c) => c.toUpperCase()),
      })),
    }),
  };
}
/** @param label - An optional integrated layer, not a separate equip slot. */
export function wear(label: string): Field<boolean> {
  return {
    initial: false,
    describe: (key) => ({ key, group: "Integrated clothing", label, kind: "toggle" }),
  };
}
/** @param schema - Typed morphology. @returns Shared editor and recipe codec.
 * Only a first request may be sparse. Replays must carry the full state. */
export function form<S extends Schema>(schema: S) {
  const entries = Object.entries(schema),
    fields = entries.map(([name, f]) => f.describe(name));
  const defaults = Object.fromEntries(entries.map(([name, f]) => [name, f.initial]));
  function parse(input: unknown, complete = false): Values<S> {
    if (
      !input ||
      typeof input !== "object" ||
      Array.isArray(input) ||
      Object.keys(input).some((key) => !Object.hasOwn(schema, key))
    )
      throw new ContractFault("InvalidAsset", "/animals", "Unknown animal control");
    try {
      // Checked fields enforce every domain including the selector ID and step.
      return checkedGalleryValues(
        { fields },
        complete ? input : { ...defaults, ...input },
      ) as Values<S>;
    } catch {
      throw new ContractFault("InvalidAsset", "/animals", "Incomplete or out-of-range morphology");
    }
  }
  return { fields, parse };
}
/** A preset contributes ordinary parameter overrides, never dispatch. */
export function variant<P>(name: string, description: string, values: Partial<P> = {}) {
  return { name, description, values };
}
export const pigment = {
  seed: slider("Pigments", "Pattern seed", 413, 0, 65535, 1),
  base: dye("Base", 0xc98c4b),
  dark: dye("Markings", 0x241e20),
  light: dye("Highlights", 0xf8d8a2),
  iris: dye("Iris", 0x8f4c21),
  tongue: dye("Tongue", 0xd87585),
  variation: slider("Pigments", "Surface variation", 0.36),
  eyeSize: slider("Head", "Eye size", 1, 0.65, 1.38),
  eyeSpacing: slider("Head", "Eye spacing", 1, 0.88, 1.1),
};
