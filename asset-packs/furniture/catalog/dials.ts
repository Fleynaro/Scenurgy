import type { GalleryField } from "@scenurgy/asset-sdk";
import type { Vec3 as V } from "@scenurgy/contracts";

// Data and pure parameter declarations only: World forms need neither the
// workshop nor renderer, authority, installation or asset provider code.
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
/** Fittings are independently finishable even on richly dyed timber. */
export const hardware = { metal: tint("Fittings", 0xad8549) };
/** Turned stock can be cylindrical, fluted or tapered independently of its tint. */
export const turning = {
  turn: dial("Lathe bead relief", 0.48),
  taper: dial("Foot taper", 0.38),
  gauge: dial("Support gauge", 1, 0.65, 1.35),
};
/** A pair of dyes, not a style switch. */
export const textile = {
  fabric: tint("Upholstery", 0x396165),
  trim: tint("Contrasting textile", 0xe4cdaa),
};
