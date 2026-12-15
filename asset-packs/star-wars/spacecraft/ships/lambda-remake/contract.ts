import type { GalleryField, GalleryValues } from "@scenurgy/asset-sdk";
import { ContractFault } from "@scenurgy/contracts";
import { starKey } from "../cruiser/identity";
import type { Finish, Role } from "../lambda/identity";
import { lambdaDefaults, lambdaFields } from "../lambda/parameters";

/** Indexed authored parts. Only parked poses and reference counts are inspected offline. */
export type Partition = readonly [
  part: string,
  role: Role,
  finish: Finish,
  through: 0 | 1 | 2,
  group: number,
  vertices: number,
  indices: number,
];

export const design = starKey("lambda-remake-v1");
export const provider = starKey("lambdaRemake");
export const title = "Lambda-class T-4a · Mesh remake";
export const defaults = {
  fold: 0, gearTravel: 0, ramp: 0, scale: 100, span: 100, fin: 100, panelContrast: 55,
  exhaust: lambdaDefaults.exhaust, wear: 24, polish: 39, opacity: 83,
  ivory: 0xdadcd9, grey: 0x9da4aa, primer: 0x81878d, sand: 0x737982,
  seatColor: 0x323843, glassColor: 0x132031, glowColor: 0x76d8ff,
};
export type Controls = Readonly<typeof defaults>;
export type Parameters = Controls & { readonly design: typeof design };
/** @param key - Parameter identity. @param label - Inspector title.
 * @param min - Lower percentage. @param max - Upper percentage.
 * @returns A physically bounded, editable dimension or mechanism. */
function percent(key: keyof Controls, label: string, min = 0, max = 100): GalleryField {
  return {
    key, label, min, max, step: 1, unit: "%", kind: "range",
    group: min > 0 ? "Airframe" : key === "panelContrast" ? "Paint and finish" : "Deployment",
  };
}
export const controls: readonly GalleryField[] = [
  percent("scale", "Overall scale", 88, 115),
  percent("fin", "Dorsal fin height", 80, 125),
  percent("span", "Outer foil length", 80, 125),
  percent("gearTravel", "Landing feet and doors"),
  percent("panelContrast", "Panel relief"),
  ...lambdaFields.filter(({key}) => Object.hasOwn(defaults, key)),
];

/** @param source - Builder or replay data. @returns Strict assignments for this edition only.
 * Do not expose the old builder's cabin layout or substitute it for absent source geometry. */
export function decode(source: unknown): Parameters {
  if (typeof source !== "object" || !source || Array.isArray(source)) return invalid("");
  const result = { ...defaults };
  for (const key of Object.keys(source)) {
    const value: unknown = Reflect.get(source, key);
    if (key === "design" && value === design) continue;
    const field = controls.find((f) => f.key === key);
    if (!field || field.kind !== "range" || typeof value !== "number" ||
      !Number.isFinite(value) || value < field.min || value > field.max ||
      (field.display === "color" && !Number.isInteger(value))) return invalid(key);
    Object.assign(result, { [key]: value });
  }
  return { ...result, design };
}
/** @param key - Fault location. @returns Nothing; malformed controls are never coerced. */
function invalid(key: string): never {
  throw new ContractFault("InvalidRequirement", "/lambda-remake/" + key, "Invalid remake control");
}
/** @param values - Gallery input including its representation request.
 * @returns Parameters independent of the viewer's distance choice. */
export function recipe(values: GalleryValues) {
  const { lod = "near", ...patch } = values;
  return { lod, p: decode(patch) };
}
