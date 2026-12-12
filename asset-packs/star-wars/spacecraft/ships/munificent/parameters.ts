import { ContractFault } from "@scenurgy/contracts";
import { starKey } from "../cruiser/identity";

/** Multiple frigates may share this design. World identity is assigned by the host. */
export const munificentDesign = starKey("munificent-v1");
/** Keep the manifest offer, worker link and sealed recipe tied to one operation ID. */
export const munificentProvider = starKey("munificentFrigate");

/**
 * Closed design intervals, shared with the gallery. These are artistic limits
 * for this hull family. Only the editor quantises to whole metres or percentage
 * points. A measured length or percentage can be fractional on the wire.
 *
 * At the nominal proportions the two 380-unit wing halves span 760 of the
 * drawing's 1,000 length units, giving 627 m on the 825 m reference ship.
 * The beam multiplier changes every X coordinate. Wing span acts separately
 * on the transverse structure, so the widest combination reaches
 * 0.76 × 1.15 × 1.25 = 1.0925 times the hull length.
 */
export const ranges = {
  // Rescale the complete drawing, keeping the length independent of the
  // shorter and longer crosswing variants.
  length: { min: 630, max: 1000, step: 1 },
  beam: { min: 85, max: 115, step: 1 },
  wingSpan: { min: 70, max: 125, step: 1 },
  // This interval crosses the point at which the dorsal fin overtakes the
  // fixed mast. The upper envelope must consider both features at every LOD.
  finHeight: { min: 65, max: 130, step: 1 },
  // Normalised effect strengths admit both extremes, including bare plating,
  // unworn paint and unpowered cores, independently of the livery.
  panelDensity: { min: 0, max: 100, step: 1 },
  weathering: { min: 0, max: 100, step: 1 },
  engineGlow: { min: 0, max: 100, step: 1 },
} as const;

/** Palette IDs stay stable across display-label changes and panel variations. */
export const liveries = ["separatist", "banking", "graphite"] as const;

/** Complete physical and finish assignment carried by a sealed v1 exterior. */
export interface MunificentParameters {
  /** Exact design pin. A freighter or cruiser request must fail at the codec. */
  readonly design: typeof munificentDesign;
  /** Distance from the foremost tip to the stern in metres, scaling all three axes. */
  readonly length: number;
  /** Overall transverse scale in percent, applied to the hull and wings together. */
  readonly beam: number;
  /** Wing span in percent of the standard span at this length and beam. */
  readonly wingSpan: number;
  /** Percent of each fin's exposed height, measured from its fixed root. */
  readonly finHeight: number;
  /** Paint scheme, independent of the choice to display identification marks. */
  readonly livery: (typeof liveries)[number];
  /** Include the exterior insignia even when the navigation circuits are dark. */
  readonly insignia: boolean;
  /** Share of eligible seeded surface details at near LOD, in percent. */
  readonly panelDensity: number;
  /** Strength of local finish wear in percent. This never selects panel sites. */
  readonly weathering: number;
  /** Power the windows and marker lights independently of the drives. */
  readonly runningLights: boolean;
  /** Emission strength of the drive cores in percent. Zero keeps the nozzle geometry. */
  readonly engineGlow: number;
}

/**
 * Start with the reference length and unmodified proportions. The finish
 * controls are art direction for the first preview. High panel density and
 * wear keep the seams visible while leaving clean patches between them.
 * The same values fill omitted fields on a new host request.
 */
export const defaults = {
  length: 825,
  beam: 100,
  wingSpan: 100,
  finHeight: 100,
  livery: "separatist",
  insignia: true,
  panelDensity: 85,
  weathering: 80,
  runningLights: true,
  engineGlow: 90,
} as const satisfies Omit<MunificentParameters, "design">;

/**
 * @param key - Offending assignment, omitted when the record itself is malformed.
 * @returns Never. Report the field to the caller before allocating geometry.
 */
function reject(key?: string): never {
  // Unknown keys can contain literal slashes or tildes. Escape the one key
  // as a JSON Pointer segment so the diagnostic identifies the actual field.
  const suffix = key === undefined ? "" : "/" + key.replaceAll("~", "~0").replaceAll("/", "~1");
  throw new ContractFault(
    "InvalidRequirement",
    "/munificent" + suffix,
    "Unsupported Munificent assignment",
  );
}

/**
 * Admit sparse host requests and complete gallery edits through the same boundary.
 * A restored recipe additionally passes the exterior adapter's completeness check,
 * so a missing field in a save cannot silently inherit a newer default.
 *
 * @param input - Untrusted assignments, optionally pinned to this exact design.
 * @returns Fresh complete values without clamping, coercion or slider rounding.
 * @throws ContractFault for malformed records, unsupported fields or invalid pins.
 */
export function decodeMunificentParameters(input: unknown): MunificentParameters {
  if (input === null || typeof input !== "object" || Array.isArray(input)) reject();
  // The registry normally admits only data records. Keep the public decoder
  // equally strict when used directly, e.g. do not treat a Date as an empty pin.
  const prototype: unknown = Object.getPrototypeOf(input);
  if (prototype !== Object.prototype && prototype !== null) reject();

  // A misspelled control would otherwise produce a plausible but unintended hull.
  // Check own keys so prototype names cannot pass as supported parameters.
  for (const key of Object.keys(input))
    if (key !== "design" && !Object.hasOwn(defaults, key)) reject(key);
  if (Object.hasOwn(input, "design") && Reflect.get(input, "design") !== munificentDesign)
    reject("design");

  /** @param key - Admitted control. @returns Its own value, preserving false, zero and explicit invalid values. */
  const read = (key: keyof typeof defaults): unknown =>
    Object.hasOwn(input, key) ? Reflect.get(input, key) : defaults[key];

  /**
   * @param key - Physical dimension or intensity with an inclusive design interval.
   * @returns The supplied finite value in metres or percentage points.
   */
  function measurement(key: keyof typeof ranges): number {
    const value = read(key);
    const { min, max } = ranges[key];
    // NaN passes both range comparisons. Reject it explicitly before any transforms.
    if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max)
      reject(key);
    return value;
  }

  /** @param key - Independent on/off circuit or marking. @returns A strict Boolean with no truthiness conversion. */
  function toggle(key: "runningLights" | "insignia"): boolean {
    const value = read(key);
    if (typeof value !== "boolean") reject(key);
    return value;
  }

  const paint = read("livery");
  const livery = liveries.find((choice) => choice === paint);
  if (livery === undefined) reject("livery");
  return {
    design: munificentDesign,
    length: measurement("length"),
    beam: measurement("beam"),
    wingSpan: measurement("wingSpan"),
    finHeight: measurement("finHeight"),
    livery,
    insignia: toggle("insignia"),
    panelDensity: measurement("panelDensity"),
    weathering: measurement("weathering"),
    runningLights: toggle("runningLights"),
    engineGlow: measurement("engineGlow"),
  };
}
