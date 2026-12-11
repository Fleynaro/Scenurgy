import { ContractFault } from "@scenurgy/contracts";
import { starKey } from "../cruiser/identity";

/** Repeatable Venator class edition shared by the manifest and its procedural recipes. */
export const venatorDesign = starKey("venator-v1");

/** Editor bounds and admission limits. Only the gallery rounds measurements to its slider step. */
export const ranges = {
  length: { min: 850, max: 1450, step: 1 },
  beam: { min: 90, max: 110, step: 1 },
  bridgeHeight: { min: 85, max: 115, step: 1 },
  bayOpening: { min: 0, max: 100, step: 1 },
  panelDensity: { min: 0, max: 100, step: 1 },
  engineGlow: { min: 0, max: 100, step: 1 },
} as const;

/** Exterior schemes available to any hull assignment. */
export const liveries = ["republic", "scarlet", "cobalt", "graphite"] as const;

/** Complete assignment stored alongside the seed in a prepared Venator recipe. */
export interface VenatorParameters {
  /** Scoped class edition, shared by every instance of the design. */
  readonly design: typeof venatorDesign;
  /** Tip-to-engine length in metres. */
  readonly length: number;
  /** Beam as a percentage of the reference hull at the requested length. */
  readonly beam: number;
  /** Vertical stretch of the twin command towers above the deck, in percent. */
  readonly bridgeHeight: number;
  /** Dorsal hangar opening from fully shut (0) to fully open (100). */
  readonly bayOpening: number;
  /** Percentage of eligible seeded hull details present at full detail. */
  readonly panelDensity: number;
  /** Engine emission strength, in percent. */
  readonly engineGlow: number;
  /** Power state of exterior navigation lighting. */
  readonly runningLights: boolean;
  /** Paint scheme for recognition markings. */
  readonly livery: (typeof liveries)[number];
  /** Show the Republic roundels on the hull. */
  readonly insignia: boolean;
}

/** The standard closed-hangar ship used for omitted assignments and the first gallery preset. */
export const defaults = {
  length: 1137,
  beam: 100,
  bridgeHeight: 100,
  bayOpening: 0,
  panelDensity: 85,
  engineGlow: 85,
  runningLights: true,
  livery: "republic",
  insignia: true,
} as const satisfies Omit<VenatorParameters, "design">;

/** @param key - Offending assignment. @returns Never; the codec raises a classified contract fault. */
function reject(key: string): never {
  throw new ContractFault(
    "InvalidRequirement",
    "/venator/" + key,
    "Unsupported Venator assignment",
  );
}

/** @param input - Sparse director or gallery assignments. @returns Validated complete class parameters. */
export function decodeVenatorParameters(input: unknown): VenatorParameters {
  if (input === null || typeof input !== "object" || Array.isArray(input)) reject("");
  const fields = input as Readonly<Record<string, unknown>>;
  for (const key of Object.keys(fields))
    if (key !== "design" && !Object.hasOwn(defaults, key)) reject(key);
  if (Object.hasOwn(fields, "design") && fields.design !== venatorDesign) reject("design");

  // An explicit false, zero or null is an assignment; defaults apply only to absent keys.
  const read = (key: keyof typeof defaults) =>
    Object.hasOwn(fields, key) ? fields[key] : defaults[key];
  function measurement(key: keyof typeof ranges): number {
    const value = read(key);
    const { min, max } = ranges[key];
    if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max)
      reject(key);
    return value;
  }
  function toggle(key: "runningLights" | "insignia"): boolean {
    const value = read(key);
    if (typeof value !== "boolean") reject(key);
    return value;
  }
  const selected = read("livery");
  const livery = liveries.find((entry) => entry === selected);
  if (!livery) reject("livery");
  return {
    design: venatorDesign,
    length: measurement("length"),
    beam: measurement("beam"),
    bridgeHeight: measurement("bridgeHeight"),
    bayOpening: measurement("bayOpening"),
    panelDensity: measurement("panelDensity"),
    engineGlow: measurement("engineGlow"),
    runningLights: toggle("runningLights"),
    livery,
    insignia: toggle("insignia"),
  };
}
