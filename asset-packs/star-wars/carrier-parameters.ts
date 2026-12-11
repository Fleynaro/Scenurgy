import { ContractFault } from "@scenurgy/contracts";
import type { QualifiedSymbol } from "@scenurgy/contracts";

/** Percentage controls shared by carriers with retracting hangar doors and a fixed drive bank. */
export const carrierPercentages = {
  beam: { min: 90, max: 110, step: 1 },
  bridgeHeight: { min: 85, max: 115, step: 1 },
  bayOpening: { min: 0, max: 100, step: 1 },
  panelDensity: { min: 0, max: 100, step: 1 },
  engineGlow: { min: 0, max: 100, step: 1 },
} as const;

/** Each class supplies the admissible overall length alongside its percentage controls. */
export type CarrierRanges = Readonly<
  Record<keyof typeof carrierPercentages | "length", { min: number; max: number; step: number }>
>;

/** A class supplies its own interpretation of the hangar, bridge, finish and marking geometry. */
export interface CarrierControls {
  /** Tip-to-engine length in metres. */
  readonly length: number;
  /** Beam relative to the reference hull at the chosen length, in percent. */
  readonly beam: number;
  /** Height of command structures relative to their reference height, in percent. */
  readonly bridgeHeight: number;
  /** Travel of the hangar doors from closed (0) to fully retracted (100). */
  readonly bayOpening: number;
  /** Percentage of eligible seeded detail present at full resolution. */
  readonly panelDensity: number;
  /** Engine emission strength, in percent. */
  readonly engineGlow: number;
  /** Power state of exterior navigation lighting. */
  readonly runningLights: boolean;
  /** Include the class's identification markings. */
  readonly insignia: boolean;
}

interface CarrierEdition<Livery extends string> {
  readonly design: QualifiedSymbol;
  readonly defaults: CarrierControls & { readonly livery: Livery };
  readonly ranges: CarrierRanges;
  readonly liveries: readonly Livery[];
  readonly path: string;
  readonly diagnostic: string;
}

/** @param input - Sparse pack or gallery assignment. @param edition - The selected class's exact domains and defaults.
 * @returns Complete inputs for a sealed recipe. Gallery slider steps never round an explicit physical measurement.
 */
export function decodeCarrierParameters<Livery extends string>(
  input: unknown,
  edition: CarrierEdition<Livery>,
) {
  const { design, defaults, ranges, liveries } = edition;
  function reject(key: string): never {
    throw new ContractFault("InvalidRequirement", edition.path + "/" + key, edition.diagnostic);
  }
  if (input === null || typeof input !== "object" || Array.isArray(input)) reject("");
  const fields = input as Readonly<Record<string, unknown>>;
  for (const key of Object.keys(fields))
    if (key !== "design" && !Object.hasOwn(defaults, key)) reject(key);
  if (Object.hasOwn(fields, "design") && fields.design !== design) reject("design");

  // Explicit zero and false are physical assignments. Null and undefined are invalid pins.
  const read = (key: keyof typeof defaults) =>
    Object.hasOwn(fields, key) ? fields[key] : defaults[key];
  function measurement(key: keyof CarrierRanges): number {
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
    design,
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
