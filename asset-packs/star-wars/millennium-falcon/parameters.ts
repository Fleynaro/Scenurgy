import { ContractFault } from "@scenurgy/contracts";
import { starKey } from "../cruiser/identity";

/** Repeatable YT-1300 exterior. Subject identity belongs to the setting catalog. */
export const falconDesign = starKey("yt-1300-v1");

/** Shared measurement domains. Steps constrain the editor, not continuous provider inputs. */
export const ranges = {
  length: { min: 26, max: 45, step: 0.01 },
  beam: { min: 90, max: 110, step: 1 },
  dishAngle: { min: 0, max: 60, step: 1 },
  panelDensity: { min: 0, max: 100, step: 1 },
  weathering: { min: 0, max: 100, step: 1 },
  engineGlow: { min: 0, max: 100, step: 1 },
} as const;

/** Swappable sensor profiles share a mount and tilt control. */
export const dishes = ["round", "rectangular"] as const;
/** Marking palettes are independent of plate distribution and wear. */
export const liveries = ["classic", "blue", "graphite"] as const;

/** Complete design assignment stored with the sealed exterior recipe. */
export interface FalconParameters {
  /** Exact YT-1300 edition pin. */
  readonly design: typeof falconDesign;
  /** Mandible tip to stern in metres. */
  readonly length: number;
  /** Width as a percentage of the reference beam at this length. */
  readonly beam: number;
  /** Physical profile of the dorsal antenna. */
  readonly dish: (typeof dishes)[number];
  /** Tilt of the selected dish in degrees. */
  readonly dishAngle: number;
  /** Painted hull markings. */
  readonly livery: (typeof liveries)[number];
  /** Percentage of eligible seeded details at full resolution. */
  readonly panelDensity: number;
  /** Strength of surface wear in percent, independent of mesh detail. */
  readonly weathering: number;
  /** Navigation lights can be off while the engine remains lit. */
  readonly runningLights: boolean;
  /** Emission of the stern drive band in percent. */
  readonly engineGlow: number;
}

/** First preview and omitted-field policy for this design edition. */
export const defaults = {
  length: 34.75,
  beam: 100,
  dish: "round",
  dishAngle: 18,
  livery: "classic",
  panelDensity: 90,
  weathering: 85,
  runningLights: true,
  engineGlow: 90,
} as const satisfies Omit<FalconParameters, "design">;

/** @param key - Invalid assignment name. @returns Never. The caller receives a classified failure. */
function reject(key: string): never {
  throw new ContractFault(
    "InvalidRequirement",
    "/millennium-falcon/" + key,
    "Unsupported YT-1300 assignment",
  );
}

/** @param input - Sparse values from the host or gallery.
 * @returns A complete assignment. Foreign design pins and unknown or invalid overrides fail before preparation.
 */
export function decodeFalconParameters(input: unknown): FalconParameters {
  if (!input || typeof input !== "object" || Array.isArray(input)) reject("");
  for (const key of Object.keys(input))
    if (key !== "design" && !Object.hasOwn(defaults, key)) reject(key);
  if (Object.hasOwn(input, "design") && Reflect.get(input, "design") !== falconDesign)
    reject("design");

  /** @param key - Known field. @returns Only omitted values get defaults, preserving zero and false. */
  const read = (key: keyof typeof defaults): unknown =>
    Object.hasOwn(input, key) ? Reflect.get(input, key) : defaults[key];

  /** @param key - Physical control. @returns An exact in-range measurement without slider rounding. */
  function measurement(key: keyof typeof ranges): number {
    const value = read(key);
    const { min, max } = ranges[key];
    if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max)
      reject(key);
    return value;
  }

  const profile = read("dish");
  const paint = read("livery");
  const dish = dishes.find((value) => value === profile);
  const livery = liveries.find((value) => value === paint);
  const runningLights = read("runningLights");
  if (dish === undefined) reject("dish");
  if (livery === undefined) reject("livery");
  if (typeof runningLights !== "boolean") reject("runningLights");
  return {
    design: falconDesign,
    length: measurement("length"),
    beam: measurement("beam"),
    dish,
    dishAngle: measurement("dishAngle"),
    livery,
    panelDensity: measurement("panelDensity"),
    weathering: measurement("weathering"),
    runningLights,
    engineGlow: measurement("engineGlow"),
  };
}
