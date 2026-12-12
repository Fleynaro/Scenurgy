import { ContractFault } from "@scenurgy/contracts";
import type { GalleryField } from "@scenurgy/asset-sdk";
import type { GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import { nabooN1Design } from "./identity";
import type { Finish } from "./identity";

/** @param label - Inspector caption. @param min - Inclusive low end.
 * @param max - Inclusive high end. @param value - Default assignment.
 * @param group - Section in the inspector. @param unit - Shown beside the control.
 * @param step - Editor increment; fractional director inputs remain exact except for RGB.
 * @returns A range shared by the admission codec and inspector to prevent drift.
 */
function range(
  label: string,
  min: number,
  max: number,
  value: number,
  group: string,
  unit = "%",
  step = 1,
) {
  return { label, min, max, value, group, unit, step };
}
/** @param label - Paint name. @param value - Packed sRGB8. @returns Native color picker domain. */
const color = (label: string, value: number) => ({
  ...range(label, 0, 0xffffff, value, "Finishes", ""),
  display: "color" as const,
});

/** The 11 m overall length is the published dimension. All subordinate dimensions
 * are an art-directed fit to the supplied hangar view, not additional canon claims.
 * Percentages multiply the reference proportions *after* uniform scaling. */
const controls = {
  length: range("Overall length", 8, 14, 11, "Airframe", "m", 0.01),
  span: range("Wingspan", 84, 115, 100, "Airframe"),
  bodyWidth: range("Hull beam", 83, 117, 100, "Airframe"),
  waist: range("Aft waist", 74, 118, 100, "Airframe"),
  noseWidth: range("Nose fullness", 83, 118, 100, "Airframe"),
  sweep: range("Wing sweep", -36, 48, 0, "Airframe", "cm"),
  wingThickness: range("Wing thickness", 68, 132, 100, "Airframe"),
  chromeEdge: range("Wing chrome extent", 18, 75, 57, "Airframe"),
  tailGauge: range("Centre tail gauge", 60, 166, 100, "Airframe"),
  nacelleDiameter: range("Nacelle diameter", 78, 116, 100, "Nacelles"),
  capLength: range("Spindle cap length", 70, 128, 100, "Nacelles"),
  bandWidth: range("Ring width", 40, 160, 100, "Nacelles"),
  cowlLength: range("Chrome cowling length", 75, 118, 100, "Nacelles"),
  sideTailLength: range("Side tail length", 58, 118, 100, "Nacelles"),
  canopyHeight: range("Canopy rise", 76, 122, 100, "Cockpit"),
  canopyWidth: range("Canopy width", 79, 115, 100, "Cockpit"),
  canopyLength: range("Canopy length", 78, 115, 100, "Cockpit"),
  domeSize: range("Astromech dome size", 75, 117, 100, "Cockpit"),
  hullColor: color("Hull lacquer", 0xffbc0a),
  chromeColor: color("Chrome tint", 0xe5ebef),
  bandColor: color("Ring alloy", 0xbd8235),
  glassColor: color("Canopy tint", 0x395065),
  domeColor: color("Dome inlays", 0x17356b),
  gloss: range("Hull gloss", 0, 100, 80, "Finishes"),
  brushing: range("Longitudinal fluting", 0, 100, 47, "Finishes"),
  polish: range("Chrome polish", 0, 100, 91, "Finishes"),
  wear: range("Surface wear", 0, 100, 8, "Finishes"),
};
/** Each editor control is a separate recipe assignment. Neither shape nor colour
 * is selected via a hidden theme enum. */
export type NabooN1Controls = { readonly [K in keyof typeof controls]: number } & {
  /** Retain the collar when the optional cosmetic dome is absent. */ readonly dome: boolean;
  /** Highlight the canopy arch on close inspection. */ readonly pinstripes: boolean;
};
export type NabooN1Parameters = NabooN1Controls & { readonly design: typeof nabooN1Design };
type Numeric = keyof typeof controls;
const keys = Object.keys(controls) as Numeric[];
export const fields: readonly GalleryField[] = [
  ...keys.map((key): GalleryField => {
    const spec = controls[key],
      { label, min, max, group, unit, step } = spec;
    return {
      kind: "range",
      key,
      label,
      min,
      max,
      group,
      unit,
      step,
      ...("display" in spec ? { display: spec.display } : {}),
    };
  }),
  { key: "dome", label: "Astromech dome", kind: "toggle", group: "Cockpit" },
  { key: "pinstripes", label: "Close-up pinstripes", kind: "toggle", group: "Finishes" },
];

/** The muted scene match is a sparse finish patch. The underlying berth footprint
 * stays exactly the same as the brighter gold-and-chrome reference design. */
export const N1_HANGAR_FINISH = {
  hullColor: 0x62462b,
  chromeColor: 0xe2dfdc,
  bandColor: 0x96602a,
  glassColor: 0x89919d,
  domeColor: 0x1f232c,
  gloss: 70,
  brushing: 90,
  polish: 94,
  wear: 27,
} as const satisfies Partial<NabooN1Controls>;

/** @param key - Name of the offending assignment. @returns Never, including for invalid colours. */
function reject(key: string): never {
  throw new ContractFault(
    "InvalidRequirement",
    "/nabooN1/" + key,
    "Invalid N-1 exterior assignment",
  );
}
/** @param source - Sparse new assignments or a complete saved recipe.
 * @returns Fully admitted design, rejecting unsupported fields and invalid numbers before any allocation.
 */
export function decodeNabooN1Parameters(source: unknown): NabooN1Parameters {
  if (!source || typeof source !== "object" || Array.isArray(source)) reject("");
  const input = source as Record<string, unknown>;
  for (const key of Object.keys(input))
    if (key !== "design" && key !== "dome" && key !== "pinstripes" && !Object.hasOwn(controls, key))
      reject(key);
  if (Object.hasOwn(input, "design") && input.design !== nabooN1Design) reject("design");
  const numeric = {} as Record<Numeric, number>;
  for (const key of keys) {
    const spec = controls[key],
      value = Object.hasOwn(input, key) ? input[key] : spec.value;
    if (
      typeof value !== "number" ||
      !Number.isFinite(value) ||
      value < spec.min ||
      value > spec.max ||
      ("display" in spec && !Number.isInteger(value))
    )
      reject(key);
    numeric[key] = value;
  }
  /** @param key - Independent switch. @returns Its explicit setting, defaulting to true. */
  function toggle(key: "dome" | "pinstripes") {
    const value = Object.hasOwn(input, key) ? input[key] : true;
    if (typeof value !== "boolean") reject(key);
    return value;
  }
  return {
    ...numeric,
    dome: toggle("dome"),
    pinstripes: toggle("pinstripes"),
    design: nabooN1Design,
  };
}
const admitted = Object.fromEntries(keys.map((key) => [key, controls[key].value])) as Record<
  Numeric,
  number
>;
export const defaults: NabooN1Controls = { ...admitted, dome: true, pinstripes: true };

/** @param p - Fully admitted finish controls. @returns Per-material PBR properties.
 * Preserve some diffuse response in the studio without an environment map.
 * Clear finish models reflected light; none of the spacecraft emits light. */
export function finishes(p: NabooN1Controls): Record<Finish, GalleryFinish> {
  const weathering = p.wear / 100,
    polish = p.polish / 100,
    gloss = p.gloss / 100;
  return {
    paint: {
      rgb: p.hullColor,
      roughness: 0.57 - 0.4 * gloss,
      metallic: 0.26,
      clearFinish: 0.64 * gloss,
      weathering,
    },
    silver: {
      rgb: p.chromeColor,
      roughness: 0.44 - 0.35 * polish,
      metallic: 0.35 + 0.13 * polish,
      clearFinish: polish,
      weathering: weathering * 0.45,
    },
    band: {
      rgb: p.bandColor,
      roughness: 0.36 - 0.15 * polish,
      metallic: 0.56,
      clearFinish: polish * 0.7,
      weathering,
    },
    glass: { rgb: p.glassColor, roughness: 0.1, metallic: 0.38, clearFinish: 0.96 },
    tile: { rgb: p.domeColor, roughness: 0.24, metallic: 0.32, clearFinish: 0.55 },
    inset: { rgb: 0x171b22, roughness: 0.48, metallic: 0.2 },
  };
}
