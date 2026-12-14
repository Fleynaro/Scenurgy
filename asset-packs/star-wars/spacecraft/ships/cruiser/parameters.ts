import { ContractFault } from "@scenurgy/contracts";
import { arclightDesign } from "./identity";

/** Editor bounds, shared with provider admission. Percentages are relative to the original drawing. */
export const ranges = {
  length: { min: 600, max: 1500, step: 10 },
  beam: { min: 80, max: 120, step: 1 },
  bridgeHeight: { min: 80, max: 120, step: 1 },
  bayOpening: { min: 0, max: 100, step: 1 },
  engineCount: { min: 3, max: 7, step: 1 },
  panelDensity: { min: 0, max: 100, step: 1 },
} as const;

/** Paint substitutions leave material slots and physical evidence unchanged. */
export const liveries = ["crimson", "cobalt", "ochre", "graphite"] as const;

/** Canonical assignments used by the builder and stored in the sealed recipe. */
export interface ArclightParameters {
  /** Scoped procedural family, never a fallback for a different named design. */
  readonly design: typeof arclightDesign;
  /** Overall tip-to-nozzle measurement in metres. */
  readonly length: number;
  /** Transverse stretch as a percentage of the reference beam. */
  readonly beam: number;
  /** Vertical scale above the command deck in percent. */
  readonly bridgeHeight: number;
  /** Clear width between the paired sliding covers in percent. */
  readonly bayOpening: number;
  /** Separate annular drives seated on the transom. */
  readonly engineCount: number;
  /** Enamel used for the identification bands. */
  readonly livery: (typeof liveries)[number];
  /** Percentage of eligible secondary panel sites populated at full detail. */
  readonly panelDensity: number;
  /** Illuminate navigation strips, bridge windows and landing signals. */
  readonly runningLights: boolean;
}

/** Shared first display and omitted-value policy. Explicit null never means omitted. */
export const defaults = {
  length: 1000,
  beam: 100,
  bridgeHeight: 100,
  bayOpening: 80,
  engineCount: 5,
  livery: "crimson",
  panelDensity: 75,
  runningLights: true,
} as const satisfies Omit<ArclightParameters, "design">;

/** @param field - Rejected key in the native parameter object. @returns Never, the caller gets a classified input fault. */
function reject(field: string): never {
  throw new ContractFault(
    "InvalidRequirement",
    "/arclight/" + field,
    "Unsupported Arclight assignment",
  );
}

/** @param input - Sparse director or viewer values. @returns A closed assignment with all defaults resolved.
 * The gallery slider grid is an authoring aid. A direct metre pin need not be a multiple of ten.
 */
export function decodeArclightParameters(input: unknown): ArclightParameters {
  if (typeof input !== "object" || input === null || Array.isArray(input)) reject("");
  for (const name of Object.keys(input))
    if (name !== "design" && !Object.hasOwn(defaults, name)) reject(name);
  const fields = input as Readonly<Record<string, unknown>>;
  if (Object.hasOwn(input, "design") && fields.design !== arclightDesign) reject("design");
  /** @param key - Schema key. @returns Admitted measurement; only the nozzle count is discrete. */
  function measurement(key: keyof typeof ranges): number {
    const value = Object.hasOwn(fields, key) ? fields[key] : defaults[key];
    const { min, max } = ranges[key];
    if (
      typeof value !== "number" ||
      !Number.isFinite(value) ||
      value < min ||
      value > max ||
      (key === "engineCount" && !Number.isInteger(value))
    )
      reject(key);
    return value;
  }
  const livery = Object.hasOwn(fields, "livery")
    ? liveries.find((value) => value === fields.livery)
    : defaults.livery;
  const runningLights = Object.hasOwn(fields, "runningLights")
    ? fields.runningLights
    : defaults.runningLights;
  if (!livery) reject("livery");
  if (typeof runningLights !== "boolean") reject("runningLights");
  return {
    design: arclightDesign,
    length: measurement("length"),
    beam: measurement("beam"),
    bridgeHeight: measurement("bridgeHeight"),
    bayOpening: measurement("bayOpening"),
    engineCount: measurement("engineCount"),
    panelDensity: measurement("panelDensity"),
    livery,
    runningLights,
  };
}
