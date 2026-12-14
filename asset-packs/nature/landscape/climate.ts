import { signedNoise } from "../terrain/relief";

/** Continuous transition with zero endpoint slopes. @param a - Lower bound.
 * @param b - Upper bound, strictly above a. @param x - Sample in the same units.
 * @returns Zero below a, one above b, a cubic Hermite blend between them. */
export function ramp(a: number, b: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** Diagnostic names only. Shading and ecology consume continuous fields, not a biome switch. */
export type LandscapeBiome =
  | "snow"
  | "tundra"
  | "desert"
  | "steppe"
  | "forest"
  | "jungle"
  | "marsh"
  | "grassland";
/** The same climate read drives both tree suitability and surface transitions. */
export interface LandscapeClimate {
  /** Dominant cover, never permission to generate an entity. */
  readonly biome: LandscapeBiome;
  /** Local heat above the cold limit, normalized to [0,1]. */
  readonly temperature: number;
  /** Soil moisture including riparian recharge, normalized to [0,1]. */
  readonly moisture: number;
  /** Normalized probability mass for woody cover, before slope and footprint tests. */
  readonly treeDensity: number;
  /** Fractional saturation of the low bank. Useful for dark wet-soil reflectance. */
  readonly saturation: number;
}

/** Two correlated regional fields crossed with local altitude and bank elevation. A cool
 * forest, hot rainforest and a wet pocket in desert are all valid mixtures, not authoring
 * templates. The lapse and shore constants are artistic local-scale controls, not a weather model.
 * @param word - Pinned landscape stream. @param x - Frame m. @param z - Frame m.
 * @param altitude - Elevation above frame sea level in metres.
 * @param clearance - Height above the analytic drainage stage, metres (negative under water).
 * @param heat - Authored thermal offset in normalized units.
 * @param wet - Authored moisture offset in normalized units.
 * @returns Continuous normalized climate and dominant diagnostic cover.
 */
export function climate(
  word: number,
  x: number,
  z: number,
  altitude: number,
  clearance: number,
  heat: number,
  wet: number,
): LandscapeClimate {
  // Over 100 m of alpine ascent costs 0.32 thermal units. Keep low beaches temperate.
  const temperature = Math.max(
    0,
    Math.min(
      1,
      0.56 + heat + 0.59 * signedNoise(word, 7, x, z, 385) - 0.0032 * Math.max(0, altitude),
    ),
  );
  const saturation = 1 - ramp(0.2, 2.8, clearance);
  const moisture = Math.max(
    0,
    Math.min(1, 0.51 + wet + 0.6 * signedNoise(word, 8, x, z, 255) + 0.27 * saturation),
  );
  // Woody cover fades both at treeline and on inundated, oxygen-poor bank sediments.
  const treeDensity =
    ramp(0.19, 0.39, temperature) * ramp(0.27, 0.71, moisture) * ramp(0.2, 1.7, clearance);
  let biome: LandscapeBiome = "grassland";
  if (temperature < 0.13) biome = "snow";
  else if (temperature < 0.26) biome = "tundra";
  else if (saturation > 0.64 && moisture > 0.67) biome = "marsh";
  else if (moisture < 0.23 && temperature > 0.5) biome = "desert";
  else if (moisture < 0.39) biome = "steppe";
  else if (temperature > 0.69 && moisture > 0.66) biome = "jungle";
  else if (moisture > 0.51) biome = "forest";
  return { biome, temperature, moisture, treeDensity, saturation };
}
