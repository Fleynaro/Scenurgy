import type { GalleryField, GalleryValues } from "@scenurgy/asset-sdk";
import type { GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import { parseLocalId, parseSymbol } from "@scenurgy/contracts";

/** One SDK catalog, separate from human-facing preset or folder names. */
export const namespace = "transit-fixtures";
/** @param id - Catalog suffix. @returns A checked, qualified capability or role. */
export const key = (id: string) => parseSymbol(namespace + ":" + id, "/transit/symbol");
/** @param id - Stable part, port or batch occurrence, independent of LOD. */
export const local = (id: string) => parseLocalId(id, "/transit/id");

/** Key-independent editor field. Its initial primitive also determines the
 * compile-time domain; the public SDK enforces bounds and steps at runtime. */
interface Setting<T extends string | number | boolean> {
  /** Initial value for sparse submissions. */ readonly initial: T;
  /** @param key - Stable property name. @returns SDK editor description. */
  readonly field: (key: string) => GalleryField;
}
export type Schema = Readonly<Record<string, Setting<string | number | boolean>>>;
export type Assignment<S extends Schema> = { readonly [K in keyof S]: S[K]["initial"] };
/** @param label - Meaning. @param initial - Reference.
 * @param min - Inclusive. @param max - Inclusive. @param step - Distance between
 * adjacent admitted values. @param unit - Display suffix. @param group - Editor tab. */
export function dial(
  label: string,
  initial: number,
  min = 0,
  max = 1,
  step = 0.01,
  unit = "",
  group = "Shape",
): Setting<number> {
  return { initial, field: (key) => ({ kind: "range", key, label, min, max, step, unit, group }) };
}
/** @param label - Measured dimension. @param value - Reference metres.
 * @param min - Lower bound. @param max - Upper bound. @param step - Editor pitch, m. */
export const m = (label: string, value: number, min: number, max: number, step = 0.01) =>
  dial(label, value, min, max, step, "m");
/** @param label - Repeated member. @param value - Reference count.
 * @param min - Smallest count. @param max - Bounded maximum. */
export const count = (label: string, value: number, min: number, max: number) =>
  dial(label, value, min, max, 1, "", "Fittings");
/** @param label - Optional component. @param initial - Default presence. */
export const flag = (label: string, initial = true): Setting<boolean> => ({
  initial,
  field: (key) => ({ label, key, kind: "toggle", group: "Fittings" }),
});
/** @param label - Finish region. @param initial - Packed sRGB8. */
export const paint = (label: string, initial: number): Setting<number> => ({
  initial,
  field: (key) => ({
    label,
    key,
    kind: "range",
    min: 0,
    max: 0xffffff,
    step: 1,
    display: "color",
    group: "Finishes",
  }),
});
/** @param label - Substrate or single construction choice. @param initial - Default.
 * @param alternatives - Other permitted component values, never whole styles. */
export function choice<const T extends string>(
  label: string,
  initial: T,
  ...alternatives: readonly T[]
): Setting<T> {
  return {
    initial,
    field: (key) => ({
      label,
      key,
      kind: "select",
      group: "Fittings",
      options: [initial, ...alternatives].map((value) => ({ label: value, value })),
    }),
  };
}
/** Reuse colours by physical role, not by visual similarity. */
export const finish = {
  heading: dial("Facing about vertical", 0, -180, 180, 1, "°", "Orientation"),
  steel: paint("Frame coating", 0x35505e),
  alloy: paint("Exposed hardware", 0xa6b6bd),
  wear: dial("Surface weathering", 0.12, 0, 1, 0.01, "", "Finishes"),
  polish: dial("Metal polish", 0.48, 0, 1, 0.01, "", "Finishes"),
};
export const markings = { stripe: paint("Contrast markings", 0xffb32a) };
export const lighting = {
  lamp: paint("Signal lens", 0x53efd4),
  emission: dial("Lens self-light", 0.62, 0, 3, 0.01, "×", "Finishes"),
};
export const glazing = {
  glass: paint("Glass tint", 0x85bec9),
  transmission: dial("Visible transmission", 0.66, 0.2, 0.9, 0.01, "", "Finishes"),
};
export const rubber = paint("Elastomer", 0x262e35);
export const cement = paint("Concrete", 0xa5a29e);

/** Pigments never override substance. A screen's opaque pixels are not glazing. */
export const substances = {
  steel: "steel",
  alloy: "alloy",
  rubber: "elastomer",
  stripe: "coating",
  glass: "glass",
  concrete: "concrete",
  lamp: "diffuser",
  display: "enamel",
  timber: "timber",
} as const;
export type Finish = keyof typeof substances;
/** @param p - Complete admitted controls. @returns Gallery PBR swatches keyed by
 * prepared appearance. Require an actual colour for every used slot, so a
 * missing live control cannot silently produce a black surface. */
export function palette(p: GalleryValues) {
  const q = Number(p.polish),
    weathering = Number(p.wear);
  const paint = { roughness: 0.78 - 0.56 * q, weathering, clearFinish: q * 0.35 };
  const factors: Record<Finish, Omit<GalleryFinish, "rgb">> = {
    steel: { stock: "enamel", ...paint, metallic: 0.51 },
    alloy: { stock: "metal", ...paint, metallic: 0.79 },
    stripe: { stock: "enamel", roughness: 0.45, weathering },
    display: { roughness: 0.23 },
    rubber: { stock: "rubber", roughness: 0.87, weathering },
    concrete: { stock: "concrete", roughness: 0.94, weathering },
    lamp: { roughness: 0.19, emission: Number(p.emission) },
    glass: { stock: "glass", roughness: 0.09, opacity: 1 - Number(p.transmission) },
    timber: { stock: "timber", roughness: 0.68, weathering },
  };
  return Object.fromEntries(
    Object.entries(factors)
      .filter(([k]) => typeof p[k] === "number")
      .map(([k, v]) => [key("finish." + k), { ...v, rgb: Number(p[k]) }]),
  );
}
