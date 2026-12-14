import { ContractFault } from "@scenurgy/contracts";
import { starKey } from "../cruiser/identity";

/** Repeatable class edition. Different fleet members share the design without sharing a World ID. */
export const imperialDesign = starKey("imperial-v1");
/** Operation admitted only by pack editions that include this cruiser design. */
export const imperialProvider = starKey("imperialCruiser");

/** Integer domains shared by direct assignments, restored recipes and the editor.
 * The supported scale interval is one half to one and a half times the 1,600 m reference hull.
 */
export const ranges = {
  length: { min: 800, max: 2400, step: 1 },
  hangarOpen: { min: 0, max: 100, step: 1 },
  panelDensity: { min: 0, max: 100, step: 1 },
} as const;

/** Complete exterior assignment. The recipe stores the seeded variation separately. */
export interface ImperialParameters {
  /** Exact setting-local class edition, including on a cold rebuild. */
  readonly design: typeof imperialDesign;
  /** Overall bow-to-stern length in whole metres, from 800 to 2,400. */
  readonly length: number;
  /** Ventral hangar door travel in whole percent, from sealed (0) to fully open (100). */
  readonly hangarOpen: number;
  /** Density of optional, seeded hull plating in whole percent, from 0 to 100. */
  readonly panelDensity: number;
  /** Illuminate the drive outlets independently of the ship's running lights. */
  readonly engineGlow: boolean;
  /** Enable exterior running lights, including when the engines are dark. */
  readonly runningLights: boolean;
}

/** A standard fleet hull with an open bay. Leaving some panel sites empty makes
 * seed variation visible on the default hull while preserving its main structure.
 */
export const defaults = {
  length: 1600,
  hangarOpen: 100,
  panelDensity: 85,
  engineGlow: true,
  runningLights: true,
} as const satisfies Omit<ImperialParameters, "design">;

/** @param key - Invalid native field, or the empty string for a malformed assignment.
 * @returns Never. The caller receives a classified fault with the offending path.
 */
function reject(key: string): never {
  throw new ContractFault(
    "InvalidRequirement",
    "/star-destroyer/" + key.replaceAll("~", "~0").replaceAll("/", "~1"),
    "Unsupported Imperial Star Destroyer assignment",
  );
}

/** @param input - Sparse assignments from the registry or the full parameters of a saved recipe.
 * @returns The exact class and all five controls. Only absent fields receive defaults.
 * @throws ContractFault for a foreign design, extra field or value outside its discrete domain.
 */
export function decodeImperialParameters(input: unknown): ImperialParameters {
  if (typeof input !== "object" || input === null || Array.isArray(input)) reject("");
  // Direct previews must reject class instances just as the serialized worker does.
  // An object with an exotic prototype can otherwise look like an empty assignment.
  const prototype: unknown = Object.getPrototypeOf(input);
  if (prototype !== null && prototype !== Object.prototype) reject("");
  for (const key of Object.keys(input))
    if (key !== "design" && !Object.hasOwn(defaults, key)) reject(key);
  if (Object.hasOwn(input, "design") && Reflect.get(input, "design") !== imperialDesign)
    reject("design");

  /** @param key - Declared exterior control. @returns Its pin, including explicit false or zero. */
  const read = (key: keyof typeof defaults): unknown =>
    Object.hasOwn(input, key) ? Reflect.get(input, key) : defaults[key];
  /** @param key - Whole metres or percentage points. @returns The original value without rounding. */
  function measurement(key: keyof typeof ranges): number {
    const value = read(key);
    const { min, max } = ranges[key];
    if (typeof value !== "number" || !Number.isInteger(value) || value < min || value > max)
      reject(key);
    return value;
  }
  /** @param key - Independent lighting circuit. @returns Its exact boolean state. */
  function toggle(key: "engineGlow" | "runningLights"): boolean {
    const value = read(key);
    if (typeof value !== "boolean") reject(key);
    return value;
  }
  return {
    design: imperialDesign,
    length: measurement("length"),
    hangarOpen: measurement("hangarOpen"),
    panelDensity: measurement("panelDensity"),
    engineGlow: toggle("engineGlow"),
    runningLights: toggle("runningLights"),
  };
}
