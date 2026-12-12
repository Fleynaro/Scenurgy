import { parseSymbol, parseLocalId, type Vec3 } from "@scenurgy/contracts";
import type { GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import type { GalleryField } from "@scenurgy/asset-sdk";

/** XYZ in a right-handed workshop. Metres, +Y up and +Z toward the user. */
export type V = Vec3;
/** Only these three profiles may be prepared or materialised. */
export type Lod = 0 | 1 | 2;
/** @param name - Unqualified pack vocabulary. @returns A checked pack symbol. */
export const key = (name: string) => parseSymbol("furniture:" + name, "/furniture");
/** @param id - Dotted role and occurrence. @returns A stable recipe-local address. */
export const local = (id: string) => parseLocalId(id, "/furniture/part");

/** Editor domain and physical baseline are one record, including on replay. */
interface Dial {
  readonly initial: number;
  readonly field: (key: string) => GalleryField;
}
/** Each builder owns a closed set of numeric controls. */
export type Dials = Readonly<Record<string, Dial>>;
/** Physical members remain statically named inside item recipes. */
export type Inputs<S extends Dials> = { readonly [K in keyof S]: number };
/** @param label - Physical meaning, including units when not a fraction.
 * @param initial - Default. @param min - Inclusive minimum. @param max - Inclusive maximum.
 * @param step - Quantisation for both editing and restore. @param group - Inspector foldout. */
export function dial(
  label: string,
  initial: number,
  min = 0,
  max = 1,
  step = 0.01,
  group = "Construction",
): Dial {
  return { initial, field: (key) => ({ key, label, kind: "range", min, max, step, group }) };
}
/** @param label - Component repeated. @param n - Initial count.
 * @param lo - Minimum repetitions. @param hi - Bounded maximum. */
export const count = (label: string, n: number, lo: number, hi: number) =>
  dial(label, n, lo, hi, 1);
/** @param label - Surface role. @param initial - Packed 24-bit sRGB. */
export function tint(label: string, initial: number): Dial {
  return {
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
  };
}
/** @param label - Axis in metres. @param reference - Proportional datum of that model.
 * A 70–140% working interval keeps extreme independent dimensions buildable.
 * Snap the endpoints out to centimetres so the centre remains on the control grid. */
function measure(label: string, reference: number) {
  return dial(
    label + " (m)",
    reference,
    Math.floor(reference * 70) / 100,
    Math.ceil(reference * 140) / 100,
    0.01,
    "Size",
  );
}
/** @param dimensions - Primary body width, height and depth; hardware may overhang.
 * @returns Independent envelope, colour, ageing and machining parameters. */
export function studio([width, height, depth]: V) {
  return {
    width: measure("Width", width),
    height: measure("Height", height),
    depth: measure("Depth", depth),
    rounding: dial("Edge easing", 0.48),
    wood: tint("Frame stain", 0x884a2d),
    inset: tint("Secondary stock", 0xbc7950),
    polish: dial("Varnish gloss", 0.43, 0, 1, 0.01, "Finish"),
    wear: dial("Surface wear", 0.1, 0, 1, 0.01, "Finish"),
    texture: dial("Grain / weave contrast", 0.5, 0, 1, 0.01, "Finish"),
  };
}
/** Shared machining and finish controls, with optional role-specific colours. */
export type Studio = Inputs<ReturnType<typeof studio>> &
  Partial<Record<"fabric" | "trim" | "metal" | "glass", number>>;
/** An appearance changes independently of a physical substrate. */
export const substrates = {
  wood: "timber",
  inset: "timber",
  fabric: "textile",
  trim: "textile",
  metal: "metal",
  glass: "glass",
  mirror: "glass",
} as const;
/** Surface batches share this key, never part IDs. */
export type Stock = keyof typeof substrates;
/** @param p - Complete recipe. @param level - Drop microtexture at distance.
 * @returns Gallery microfacet swatches, indexed by the permanent appearance symbol.
 * Panel glass transmits, silver-backed mirrors are opaque. Mirrors use a static
 * studio highlight here; they do not allocate a planar reflection pass. */
export function palette(p: Studio, level: Lod): Record<string, GalleryFinish> {
  const grain = { kind: "grain", strength: level === 2 ? 0 : p.texture } as const;
  const weave = { kind: "weave", strength: level === 2 ? 0 : p.texture } as const;
  const coating = {
    roughness: 0.81 - 0.59 * p.polish,
    clearFinish: 0.55 * p.polish,
    detail: grain,
    weathering: p.wear,
  };
  return {
    [key("finish.wood")]: { ...coating, rgb: p.wood },
    [key("finish.inset")]: { ...coating, rgb: p.inset },
    [key("finish.fabric")]: {
      rgb: p.fabric ?? 0x38555d,
      roughness: 0.86,
      detail: weave,
      weathering: p.wear,
    },
    [key("finish.trim")]: {
      rgb: p.trim ?? 0xe8d4ae,
      roughness: 0.8,
      detail: weave,
      weathering: p.wear,
    },
    [key("finish.metal")]: {
      rgb: p.metal ?? 0xb48844,
      metallic: 0.84,
      roughness: 0.22 + 0.39 * p.wear,
      weathering: p.wear,
    },
    [key("finish.glass")]: { rgb: p.glass ?? 0xa2d8dd, roughness: 0.12, opacity: 0.22 },
    [key("finish.mirror")]: {
      rgb: p.glass ?? 0xaac4dc,
      roughness: 0.18,
      metallic: 0.68,
      clearFinish: 0.9,
    },
  };
}
/** A pair of dyes, not a style switch. */
export const textile = {
  fabric: tint("Upholstery", 0x396165),
  trim: tint("Contrasting textile", 0xe4cdaa),
};
/** Fittings are independently finishable even on richly dyed timber. */
export const hardware = { metal: tint("Fittings", 0xad8549) };
/** Turned stock can be cylindrical, fluted or tapered independently of its tint. */
export const turning = {
  turn: dial("Lathe bead relief", 0.48),
  taper: dial("Foot taper", 0.38),
  gauge: dial("Support gauge", 1, 0.65, 1.35),
};
/** Named stock samples: geometry still comes entirely from physical controls. */
export const walnut = { wood: 0x60342a, inset: 0x91503b, polish: 0.78, wear: 0.05 };
export const ash = { wood: 0xd1ac7c, inset: 0xf6deb3, polish: 0.18, wear: 0.04 };
export const ebony = { wood: 0x28262b, inset: 0x4f4241, polish: 0.64, wear: 0.07 };
export const oak = { wood: 0x976640, inset: 0xae804c, polish: 0.14, wear: 0.58 };
