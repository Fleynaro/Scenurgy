import type { GalleryField, GalleryValues } from "@scenurgy/asset-sdk";
import type { GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import { parseSymbol, parseLocalId } from "@scenurgy/contracts";

/** Only catalogued words cross the public provider boundary.
 * @param s - Stable suffix independent of a gallery name. */
export const key = (s: string) => parseSymbol("rural-stock:" + s, "/rural-stock");
/** @param name - Owner-relative occurrence, never a vertex or mesh index. */
export const local = (name: string) => parseLocalId(name, "/rural-stock/part");

/** One declaration owns editor schema, typed geometry and the sparse-input default. */
interface Knob<T extends string | number | boolean> {
  /** Pinned v1 default. */ readonly initial: T;
  /** @param key - Stable control name. @returns Its public gallery field. */
  field(key: string): GalleryField;
}
export type Schema = Readonly<Record<string, Knob<string | number | boolean>>>;
/** Literal material choices survive inference; ranges widen to numbers. */
export type Settings<D extends Schema> = { readonly [K in keyof D]: D[K]["initial"] };
/** @param label - Property. @param initial - Default. @param min - Lower
 * endpoint. @param max - Upper endpoint. @param step - Increment relative to min.
 * @param unit - Editor suffix. @param group - Presentation group only. */
export function dial(
  label: string,
  initial: number,
  min = 0,
  max = 1,
  step = 0.01,
  unit = "",
  group = "Proportions",
): Knob<number> {
  return { initial, field: (key) => ({ kind: "range", key, label, min, max, step, group, unit }) };
}
/** @param name - Dimension. @param v - Default. @param min - Lower bound.
 * @param max - Upper bound. @param step - Edit quantum, all in metres. */
export const m = (name: string, v: number, min: number, max: number, step = 0.01) =>
  dial(name, v, min, max, step, "m");
/** @param name - Repetition. @param v - Default. @param min - Minimum.
 * @param max - Maximum number admitted into the analytic assembly. */
export const count = (name: string, v: number, min: number, max: number) =>
  dial(name, v, min, max, 1, "", "Construction");
/** @param label - Presence/absence choice. @param initial - Default state. */
export const flag = (label: string, initial: boolean): Knob<boolean> => ({
  initial,
  field: (key) => ({ kind: "toggle", key, label, group: "Construction" }),
});
/** @param label - One part, not a whole design. @param initial - Default stock.
 * @param options - Additional intrinsic choices. */
export function choice<const T extends string>(
  label: string,
  initial: T,
  ...options: T[]
): Knob<T> {
  return {
    initial,
    field: (key) => ({
      kind: "select",
      key,
      label,
      group: "Construction",
      options: [initial, ...options].map((value) => ({ value, label: value })),
    }),
  };
}
/** @param label - Finish. @param initial - Packed sRGB8. */
export const pigment = (label: string, initial: number): Knob<number> => ({
  initial,
  field: (key) => ({
    kind: "range",
    key,
    label,
    min: 0,
    max: 0xffffff,
    step: 1,
    display: "color",
    group: "Finish",
  }),
});
/** Film and structure are intentionally independent: painting a board silver
 * does not change it into a steel member in the construction record. */
export const surface = {
  wear: dial("Weathering", 0.24, 0, 1, 0.01, "", "Finish"),
  gloss: dial("Coating gloss", 0.32, 0, 1, 0.01, "", "Finish"),
};
export const joinery = {
  ...surface,
  wood: pigment("Timber stain", 0x915531),
  metal: pigment("Frame coating", 0x395e59),
  trim: pigment("Hardware", 0xc2914a),
};
export const seed = count("Detail seed", 411, 0, 65535);
/** @param seed - Independent texturing input. @param id - Physical occurrence.
 * FNV mixing and a final avalanche decorrelate consecutive numerical labels;
 * disabling one fitting does not consume a sample intended for another. */
export function variation(seed: number, id: string) {
  let n = seed ^ 0x811c9dc5;
  for (let i = 0; i < id.length; i++) n = Math.imul(n ^ id.charCodeAt(i), 16777619);
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
export const substances = {
  wood: "timber",
  metal: "steel",
  trim: "alloy",
  stripe: "coating",
  glass: "glazing",
  rubber: "rubber",
  water: "water",
  stone: "stone",
  ashlar: "stone",
  straw: "straw",
  fibre: "straw",
  rope: "cord",
  tile: "ceramic",
} as const;
export type Stock = keyof typeof substances;
/** @param s - Participating swatch. Optical transmittance is not an alpha-test. */
export const transmission = (s: Stock) => (s === "glass" ? 0.75 : s === "water" ? 0.37 : 0);
/** @param p - Authenticated assignments. @param level - Requested representation.
 * @returns One appearance per stock. High-frequency relief is unnecessary past
 * the near field; the substrate, transmission and principal tint are invariant. */
export function palette(p: GalleryValues, level: number) {
  const coated = {
    roughness: 0.87 - 0.66 * Number(p.gloss),
    weathering: Number(p.wear),
    clearFinish: Number(p.gloss) * 0.45,
  };
  const rgb = (k: Stock, base: number) => Number(p[k] ?? base);
  const grain = { kind: "grain" as const, strength: level === 0 ? 0.82 : 0 };
  const stone = { roughness: 0.92, weathering: Number(p.wear) };
  const straw = { roughness: 0.94, weathering: Number(p.wear), detail: grain };
  const finishes: Record<Stock, GalleryFinish> = {
    wood: { stock: "timber", ...coated, rgb: rgb("wood", 0x91663c) },
    metal: { stock: "enamel", ...coated, rgb: rgb("metal", 0x4e7378), metallic: 0.48 },
    trim: { stock: "metal", ...coated, rgb: rgb("trim", 0xcca36b), metallic: 0.76 },
    stripe: { stock: "enamel", ...coated, rgb: rgb("stripe", 0xf4eacf) },
    glass: {
      stock: "glass",
      rgb: rgb("glass", 0x82d3d8),
      roughness: 0.09,
      opacity: 1 - transmission("glass"),
    },
    water: { rgb: rgb("water", 0x47a1ae), roughness: 0.14, opacity: 1 - transmission("water") },
    rubber: { rgb: rgb("rubber", 0x232626), roughness: 0.86 },
    stone: { stock: "stone", ...stone, rgb: rgb("stone", 0xa8947b) },
    ashlar: { stock: "stone", ...stone, rgb: rgb("ashlar", 0x82684d) },
    straw: { ...straw, rgb: rgb("straw", 0xd1963c) },
    fibre: { ...straw, rgb: rgb("fibre", 0xf1cd7a) },
    rope: {
      ...coated,
      rgb: rgb("rope", 0x674225),
      detail: { kind: "weave", strength: level === 0 ? 0.74 : 0 },
    },
    tile: { stock: "clay", ...coated, rgb: rgb("tile", 0xad4830) },
  };
  return Object.fromEntries(Object.entries(finishes).map(([s, v]) => [key("finish." + s), v]));
}
