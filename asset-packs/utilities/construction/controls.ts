import type { GalleryField, GalleryValues } from "@scenurgy/asset-sdk";
import type { GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import { parseLocalId, parseSymbol } from "@scenurgy/contracts";

/** @param name - Occurrence in this asset, never an array address. */
export const local = (name: string) => parseLocalId(name, "/utilities/part");
/** @param name - Registered term scoped to this edition of the pack. */
export const symbol = (name: string) => parseSymbol("utilities:" + name, "/utilities/term");

/** Defaults drive sparse SDK input; editor and saved values use the same domain. */
interface Setting<T extends GalleryValues[string]> {
  /** Valid default, not a discriminator for any example. */ readonly value: T;
  /** @param key - Stable assignment name. @returns Data-only editor descriptor. */
  readonly render: (key: string) => GalleryField;
}
export type Fields = Readonly<Record<string, Setting<GalleryValues[string]>>>;
/** Control type preserving narrow intrinsic choices in the geometry code. */
export type Inputs<T extends Fields> = { readonly [K in keyof T]: T[K]["value"] };
/** @param label - Quantity. @param value - Baseline. @param min - Lower inclusive.
 * @param max - Upper inclusive. @param step - Quantum from the lower bound.
 * @param unit - Empty for a ratio. @param group - Section in Models. */
export function dial(
  label: string,
  value: number,
  min = 0,
  max = 1,
  step = 0.01,
  unit = "",
  group = "Profile",
): Setting<number> {
  return { value, render: (key) => ({ key, label, kind: "range", min, max, step, unit, group }) };
}
/** @param label - Full dimension. @param value - Default metres. @param min - Shortest.
 * @param max - Longest. @param step - Metres per tick. */
export const metres = (label: string, value: number, min: number, max: number, step = 0.01) =>
  dial(label, value, min, max, step, "m", "Dimensions");
/** @param label - What is counted. @param value - Default. @param min - Minimum.
 * @param max - Hard repetition ceiling independent of the viewer. */
export const count = (label: string, value: number, min: number, max: number) =>
  dial(label, value, min, max, 1, "", "Fittings");
/** @param label - Optional element. @param value - Whether fitted by default. */
export const option = (label: string, value = true): Setting<boolean> => ({
  value,
  render: (key) => ({ key, label, kind: "toggle", group: "Fittings" }),
});
/** @param label - One property of a part, never a design theme.
 * @param value - Default. @param rest - Alternatives for this property. */
export function choice<const T extends string>(
  label: string,
  value: T,
  ...rest: readonly T[]
): Setting<T> {
  return {
    value,
    render: (key) => ({
      key,
      label,
      kind: "select",
      group: "Profile",
      options: [value, ...rest].map((v) => ({ label: v, value: v })),
    }),
  };
}
/** @param label - Material region. @param value - sRGB8 packed as RRGGBB. */
export const colour = (label: string, value: number): Setting<number> => ({
  value,
  render: (key) => ({
    key,
    label,
    kind: "range",
    display: "color",
    min: 0,
    max: 0xffffff,
    step: 1,
    group: "Finish",
  }),
});
/** @param body - Coating. @param trim - Secondary hardware. @param inset - Dark metal.
 * Colour, roughness and weathering alter inspection materials, never owner IDs. */
export const finishes = (body: number, trim: number, inset = 0x262d32) => ({
  body: colour("Body coating", body),
  trim: colour("Edge hardware", trim),
  inset: colour("Recess finish", inset),
  wear: dial("Weathering", 0.2, 0, 1, 0.01, "", "Finish"),
  gloss: dial("Polish", 0.42, 0, 1, 0.01, "", "Finish"),
});
/** Substance and appearance are separate. A painted steel plate is not rubber. */
export const stock = {
  body: "steel",
  trim: "alloy",
  inset: "steel",
  rubber: "elastomer",
  ceramic: "porcelain",
  stone: "concrete",
  wood: "timber",
  signal: "diffuser",
} as const;
export type Stock = keyof typeof stock;
/** @param p - Complete checked settings. @param level - Only wood grain fades at far.
 * @returns PBR inspection descriptors indexed by registered appearance. Roughness
 * stays positive under polished finishes to limit high-frequency highlights. */
export function palette(p: GalleryValues, level: number) {
  const gloss = Number(p.gloss),
    weathering = Number(p.wear);
  const enamel = { roughness: 0.84 - 0.59 * gloss, clearFinish: 0.39 * gloss, weathering };
  const materials: Record<Stock, GalleryFinish> = {
    body: { ...enamel, rgb: Number(p.body), metallic: 0.44 },
    trim: { ...enamel, rgb: Number(p.trim), metallic: 0.69 },
    inset: { ...enamel, rgb: Number(p.inset), metallic: 0.32 },
    rubber: { rgb: 0x191c20, roughness: 0.92, weathering },
    ceramic: { ...enamel, rgb: Number(p.ceramic ?? 0xe7e8d8) },
    stone: { rgb: Number(p.stone ?? 0x999688), roughness: 0.9, weathering },
    wood: {
      ...enamel,
      rgb: Number(p.wood ?? 0x8f623d),
      detail: { kind: "grain", strength: level === 2 ? 0 : 0.7 },
    },
    signal: {
      rgb: Number(p.signal ?? 0xd5cc92),
      roughness: 0.33,
      emission: Number(p.emission ?? 0),
    },
  };
  return Object.fromEntries(
    Object.entries(materials).map(([id, v]) => [symbol("finish." + id), v]),
  );
}
