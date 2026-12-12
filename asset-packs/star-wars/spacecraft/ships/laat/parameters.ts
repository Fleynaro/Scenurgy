import { ContractFault } from "@scenurgy/contracts";
import { starKey } from "../cruiser/identity";

/** The LAAT/i is a repeatable Republic transport design within the Star Wars setting. */
export const laatDesign = starKey("laat-v1");
/** The worker links this operation to the pack edition that admitted the design. */
export const laatProvider = starKey("laatGunship");

/** Physical admission bounds and editor increments. Direct assignments may fall between slider stops. */
export const ranges = {
  length: { min: 14, max: 22, step: 0.01 },
  wingspan: { min: 85, max: 115, step: 1 },
  doorOpening: { min: 0, max: 100, step: 1 },
  weathering: { min: 0, max: 100, step: 1 },
} as const;
/** Identification enamels for the canopy surrounds, wings and dorsal housings. */
export const liveries = ["crimson", "cobalt", "ochre", "graphite"] as const;

/** Complete exterior assignment stored with the seed in a LAAT/i recipe. */
export interface LaatParameters {
  /** The class edition shared by every instance of the gunship. */
  readonly design: typeof laatDesign;
  /** Overall length along the bow-to-stern axis, in metres. */
  readonly length: number;
  /** Wingtip span as a percentage of the standard span at this length. */
  readonly wingspan: number;
  /** Side door travel, from closed (0 percent) to a fully exposed troop bay (100 percent). */
  readonly doorOpening: number;
  /** Fit the paired spherical flank pods to their side mounts. */
  readonly sidePods: boolean;
  /** Exterior recognition colour over the light armoured hull. */
  readonly livery: (typeof liveries)[number];
  /** Strength of wear on the exterior finish, in percent. */
  readonly weathering: number;
  /** Illuminate the navigation lights. */
  readonly runningLights: boolean;
}

/** Omitted controls reproduce the cream and crimson transport with its troop bay opened. */
export const defaults = {
  length: 17.69,
  wingspan: 100,
  doorOpening: 100,
  sidePods: true,
  livery: "crimson",
  weathering: 55,
  runningLights: true,
} as const satisfies Omit<LaatParameters, "design">;

/** @param key - Invalid input field, or an empty string for the whole assignment. @returns Never. */
function reject(key: string): never {
  throw new ContractFault("InvalidRequirement", "/laat/" + key, "Unsupported LAAT/i assignment");
}

/** @param input - Sparse director assignments or saved recipe parameters.
 * @returns The complete, bounded transport specification. Only absent fields receive defaults.
 */
export function decodeLaatParameters(input: unknown): LaatParameters {
  if (typeof input !== "object" || input === null || Array.isArray(input)) reject("");
  const fields = input as Readonly<Record<string, unknown>>;
  for (const key of Object.keys(fields))
    if (key !== "design" && !Object.hasOwn(defaults, key)) reject(key);
  if (Object.hasOwn(fields, "design") && fields.design !== laatDesign) reject("design");

  /** @param key - Declared control. @returns Its explicit value or its omission default. */
  const read = (key: keyof typeof defaults): unknown =>
    Object.hasOwn(fields, key) ? fields[key] : defaults[key];
  /** @param key - Continuous control. @returns Its finite, unrounded assignment. */
  function measurement(key: keyof typeof ranges): number {
    const value = read(key);
    const { min, max } = ranges[key];
    if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max)
      reject(key);
    return value;
  }
  /** @param key - Equipment switch. @returns Its boolean state, including an explicit false. */
  function toggle(key: "sidePods" | "runningLights"): boolean {
    const value = read(key);
    if (typeof value !== "boolean") reject(key);
    return value;
  }
  const selected = read("livery");
  const livery = liveries.find((value) => value === selected);
  if (livery === undefined) reject("livery");
  return {
    design: laatDesign,
    length: measurement("length"),
    wingspan: measurement("wingspan"),
    doorOpening: measurement("doorOpening"),
    sidePods: toggle("sidePods"),
    livery,
    weathering: measurement("weathering"),
    runningLights: toggle("runningLights"),
  };
}
