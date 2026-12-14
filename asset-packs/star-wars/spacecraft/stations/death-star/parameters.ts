import { ContractFault } from "@scenurgy/contracts";
import { starKey } from "../../ships/cruiser/identity";

/** Versioned station geometry used by the setting and the recipe codec. */
export const deathStarDesign = starKey("death-star-v1");

/** Station controls in whole metres or percentage points. */
export const ranges = {
  diameter: { min: 80000, max: 240000, step: 1 },
  incompleteness: { min: 0, max: 100, step: 1 },
  dishHeight: { min: 0, max: 100, step: 1 },
} as const;

/** A station exterior can be rebuilt from these four assignments and a seed. */
export interface DeathStarParameters {
  /** Setting-local design edition. */ readonly design: typeof deathStarDesign;
  /** Nominal diameter of the complete spherical shell in metres. */ readonly diameter: number;
  /** Progression from complete hull to the deepest construction cut, in percent. */
  readonly incompleteness: number;
  /** Percent of the dish carriage's travel away from its recessed seat. */
  readonly dishHeight: number;
  /** Power the window and beacon circuits, including those on the carriage. */
  readonly runningLights: boolean;
}

/** Completed station with a recessed dish. */
export const defaults = {
  diameter: 160000,
  incompleteness: 0,
  dishHeight: 0,
  runningLights: true,
} as const satisfies Omit<DeathStarParameters, "design">;

/** @param input - Sparse assignments from a worker or the model library.
 * @returns A fully specified station. Only missing keys may take defaults.
 */
export function decodeDeathStarParameters(input: unknown): DeathStarParameters {
  function reject(key: string): never {
    throw new ContractFault(
      "InvalidRequirement",
      "/death-star/" + key,
      "Unsupported station assignment",
    );
  }
  if (input === null || typeof input !== "object" || Array.isArray(input)) reject("");
  const fields = input as Readonly<Record<string, unknown>>;
  for (const key of Object.keys(fields))
    if (key !== "design" && !Object.hasOwn(defaults, key)) reject(key);
  if (Object.hasOwn(fields, "design") && fields.design !== deathStarDesign) reject("design");
  const read = (key: keyof typeof defaults) =>
    Object.hasOwn(fields, key) ? fields[key] : defaults[key];
  const value = (key: keyof typeof ranges) => {
    const n = read(key),
      { min, max } = ranges[key];
    if (typeof n !== "number" || !Number.isInteger(n) || n < min || n > max) reject(key);
    return n;
  };
  const runningLights = read("runningLights");
  if (typeof runningLights !== "boolean") reject("runningLights");
  return {
    design: deathStarDesign,
    diameter: value("diameter"),
    incompleteness: value("incompleteness"),
    dishHeight: value("dishHeight"),
    runningLights,
  };
}
