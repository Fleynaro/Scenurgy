/** Continuous controls use [minimum, maximum, initial]. The editor reads this
 * same table; profiles do not accept silent clamping of explicit choices. */
export const skyRanges = {
  /** Local solar hour; 24 and 0 are the same midnight. */
  hour: [0, 24, 15.5],
  /** Real seconds per solar revolution. Zero holds a still including wind. */
  daySeconds: [0, 86400, 1800],
  /** Degrees north of the equatorial plane, including both geographic poles. */
  latitude: [-90, 90, 43],
  /** Degrees of solar declination. Free for non-Earth obliquity. */
  declination: [-90, 90, 12],
  /** Horizontal bearing of north from world -Z toward +X, in degrees. */
  north: [-180, 180, 0],
  /** Synodic turns: new, waxing half, full, waning half, new. */
  phase: [0, 1, 0.46],
  /** Apparent angular diameters in degrees. Default near terrestrial scale. */
  sunDiameter: [0.1, 6, 0.54],
  /** Independent of the solar disk, for a nearby or distant satellite. */
  moonDiameter: [0.1, 6, 0.56],
  /** Molecular optical column, relative to terrestrial sea level. */
  rayleigh: [0.1, 3, 1],
  /** Aerosol scattering strength: clean air to diffuse smog. */
  haze: [0, 1, 0.18],
  /** Horizontal metres where only two percent of object contrast remains. */
  visibility: [15, 100000, 4200],
  /** Fractional sky cover, zero disables all layers. */
  cover: [0, 1, 0.43],
  /** Fraction of measured local cloud modulation on the direct beams. Zero keeps mean illumination. */
  cloudResponse: [0, 1, 0],
  /** Horizontal correlation length of the low deck in metres. */
  cloudScale: [50, 10000, 1100],
  /** Height of the nominal low cloud deck above datum, in metres. */
  cloudBase: [100, 12000, 1450],
  /** Horizontal wind speed in metres per real presentation second. */
  wind: [0, 120, 8],
  /** Direction of advection in degrees clockwise from local north. */
  bearing: [-180, 180, 75],
  /** Linear radiance multiplier for stellar points, zero hides them. */
  stars: [0, 5, 1],
  /** Scene-referred light multiplier applied before display conversion. */
  exposure: [0.1, 4, 1],
} as const;

/** Independent weather morphology, not a table of scenes. */
export const cloudTypes = ["cumulus", "cirrus", "stratus", "storm", "mixed"] as const;

/** Exact inputs after admission; a weather overlay is not a simulation command. */
export type Atmosphere = {
  /** Numeric controls described by skyRanges. */
  readonly [K in keyof typeof skyRanges]: number;
} & { /** Optical cloud profile. */ readonly clouds: (typeof cloudTypes)[number] };

/** @param input - Candidate from JS or a typed caller.
 * @returns Whether own entries can be validated as ordinary settings. */
function settings(input: unknown): input is Record<string, unknown> {
  return (
    typeof input === "object" &&
    input !== null &&
    !Array.isArray(input) &&
    (Object.getPrototypeOf(input) === Object.prototype || Object.getPrototypeOf(input) === null)
  );
}

/**
 * @param input - Explicit presentation overrides, not semantic solver facts.
 * @returns Frozen, isolated primitive values. Reject malformed input rather
 * than making an invalid sparse request appear to have used defaults.
 */
export function resolveAtmosphere(input: unknown): Atmosphere {
  if (!settings(input)) {
    throw new TypeError("Atmosphere requires a setting record");
  }
  const resolved: Record<string, number | string> = { clouds: "mixed" };
  for (const [key, [, , initial]] of Object.entries(skyRanges)) resolved[key] = initial;
  for (const [key, value] of Object.entries(input)) {
    if (key === "clouds") {
      if (typeof value !== "string" || !cloudTypes.some((name) => name === value))
        throw new RangeError("Unknown cloud layer");
    } else {
      if (!Object.hasOwn(skyRanges, key)) throw new RangeError("Unknown atmosphere field: " + key);
      const [low, high] = skyRanges[key as keyof typeof skyRanges];
      if (typeof value !== "number" || !Number.isFinite(value) || value < low || value > high) {
        throw new RangeError("Atmosphere outside range: " + key);
      }
    }
    resolved[key] = value;
  }
  // Object.entries loses the key/value relation; every key above has the
  // declared initial value or an explicit value in that same inclusive domain.
  return Object.freeze(resolved) as Atmosphere;
}
