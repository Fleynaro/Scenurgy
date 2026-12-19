import type { GalleryField, GalleryValues } from "@scenurgy/asset-sdk";
import type { GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import { parseLocalId, parseSymbol } from "@scenurgy/contracts";
/** @param term - Pack vocabulary entry, not an occurrence index. */
export const symbol = (term: string) => parseSymbol("public-space:" + term, "/public-space/symbol");
/** @param address - Local feature path, independent of tessellation. */
export const local = (address: string) => parseLocalId(address, "/public-space/part");

/** Same source of truth for the editor, defaults, presets and typed builder. */
interface Control<T extends number | string | boolean> {
  /** Scalar or chosen component substrate. */ readonly value: T;
  /** @param key - Name in the durable assignment. */ field(key: string): GalleryField;
}
export type Schema = Readonly<Record<string, Control<number | string | boolean>>>;
/** Preserve the finite stock choices, not just an untyped string map. */
export type Spec<D extends Schema> = { readonly [K in keyof D]: D[K]["value"] };
/** @param label - Editor meaning. @param value - Default. @param min - Inclusive minimum.
 * @param max - Inclusive maximum. @param step - Increment from minimum.
 * @param unit - Displayed units; ratios are unitless. @param group - Inspector section. */
export function scalar(
  label: string,
  value: number,
  min = 0,
  max = 1,
  step = 0.01,
  unit = "",
  group = "Shape",
): Control<number> {
  return { value, field: (key) => ({ key, label, kind: "range", min, max, step, unit, group }) };
}
/** @param name - Feature name. @param value - Default distance.
 * @param lo - Lower limit. @param hi - Upper limit. @param step - Metre resolution. */
export const metres = (name: string, value: number, lo: number, hi: number, step = 0.01) =>
  scalar(name, value, lo, hi, step, "m", "Dimensions");
/** @param name - Counted features. @param value - Default count.
 * @param lo - Minimum. @param hi - Bounded maximum. */
export const count = (name: string, value: number, lo: number, hi: number) =>
  scalar(name, value, lo, hi, 1, "", "Assembly");
/** @param label - Optional component. @param value - Present by default. */
export const toggle = (label: string, value = true): Control<boolean> => ({
  value,
  field: (key) => ({ key, label, kind: "toggle", group: "Assembly" }),
});
/** @param label - Finish family. @param value - Packed sRGB8, not a substrate. */
export const tint = (label: string, value: number): Control<number> => ({
  value,
  field: (key) => ({
    key,
    label,
    kind: "range",
    min: 0,
    max: 0xffffff,
    step: 1,
    group: "Surfaces",
    display: "color",
  }),
});
/** @param label - Selected member's material. @param value - Default material.
 * @param other - Permitted alternatives for this physical feature. */
export function stock<const T extends Finish>(
  label: string,
  value: T,
  ...other: readonly T[]
): Control<T> {
  return {
    value,
    field: (key) => ({
      key,
      label,
      kind: "select",
      group: "Surfaces",
      options: [value, ...other].map((value) => ({ value, label: value })),
    }),
  };
}
export const surface = {
  wear: scalar("Weathering", 0.11, 0, 1, 0.01, "", "Surfaces"),
  polish: scalar("Polish", 0.41, 0, 1, 0.01, "", "Surfaces"),
  metal: tint("Frame enamel", 0x29494c),
  trim: tint("Anodized fittings", 0xce9849),
};
export const timber = tint("Timber stain", 0x9a6036);
export const stone = tint("Stone", 0xd5bd9a);
export const cord = tint("Braided fibre", 0xeee9d5);
export const lighting = {
  light: tint("Luminescent inlays", 0x80dfed),
  emission: scalar("Inlay emission", 0.75, 0, 3, 0.05, "×", "Surfaces"),
};
/** Material identity is not inferred from the editor colour. */
export const substances = {
  metal: "steel",
  trim: "aluminium",
  timber: "timber",
  stone: "stone",
  cord: "fibre",
  pad: "rubber",
  glass: "glass",
  water: "water",
  light: "diffuser",
  paint: "coating",
} as const;
// Only the new 1.4 edition declares granular sand. Retained manifests
// continue to hash precisely their original substance/finish symbols.
export const playSubstances = { ...substances, sand: "sand" } as const;
export type Finish = keyof typeof playSubstances;
/** @param finish - Appearance. Fractions deliberately consistent with the preview. */
export const transmission = (finish: Finish) =>
  finish === "water" ? 0.34 : finish === "glass" ? 0.67 : 0;
/** @param values - Checked settings.
 * @returns Only populated swatches. No scene lights, effects or world material slots are installed. */
export function finishes(values: GalleryValues) {
  const result: Record<string, GalleryFinish> = {};
  const shine = Number(values.polish),
    wear = Number(values.wear);
  for (const name of Object.keys(playSubstances) as Finish[]) {
    const rgb = values[name];
    if (typeof rgb !== "number") continue;
    const clear = transmission(name);
    const hard = {
      rgb,
      roughness: 0.85 - 0.65 * shine,
      weathering: wear,
      clearFinish: 0.35 * shine,
    };
    // One fixture can combine painted iron, bare fittings and sawn timber;
    // appearance is per finish, never a single treatment on the whole bench.
    let f: GalleryFinish =
      name === "metal" || name === "paint" ? { ...hard, stock: "enamel" } : hard;
    if (clear)
      f = {
        rgb,
        roughness: 0.09,
        opacity: 1 - clear,
        ...(name === "glass" ? { stock: "glass" as const } : {}),
      };
    else if (name === "trim") f = { ...hard, stock: "metal", metallic: 0.74 };
    else if (name === "timber") f = { ...hard, stock: "timber" };
    else if (name === "sand") f = { rgb, roughness: .97, stock: "gravel", stockStrength: .26 };
    else if (name === "light") f = { rgb, emission: Number(values.emission), roughness: 0.32 };
    else if (name === "stone" || name === "cord" || name === "pad")
      f = {
        rgb,
        roughness: 0.93 - 0.25 * shine,
        weathering: wear,
        ...(name === "stone"
          ? { stock: "stone" as const }
          : name === "pad"
            ? { stock: "rubber" as const }
            : {}),
      };
    result[symbol("finish." + name)] = f;
  }
  return result;
}
