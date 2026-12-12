import type { Vec3 } from "@scenurgy/contracts";
import type { Atmosphere } from "./parameters";
import type { CelestialFrame } from "./orbit";
import { degree } from "./orbit";

/** Observer illumination. RGB values are linear (not the canvas's sRGB). */
export interface SkyFrame extends CelestialFrame {
  /** Zenith RGB molecular optical thickness. */
  readonly molecular: Vec3;
  /** Effective vertical grey aerosol optical thickness. */
  readonly aerosol: number;
  /** Diffuse sky daylight factor; distinct from visibility of the direct beam. */
  readonly daylight: number;
  /** Warm twilight layer, maximum around a grazing sun. */
  readonly twilight: number;
  /** Approximate direct colour before exposure or cloud attenuation. */
  readonly sunColour: Vec3;
  /** Direct visible solar irradiance multiplier, in daylight rig units. */
  readonly sunPower: number;
  /** Moonlight includes illuminated area and fades above daylight levels. */
  readonly moonPower: number;
  /** Hemispherical diffuse irradiance colour. */
  readonly skyColour: Vec3;
  /** Diffuse multiplier independent of the directional lights. */
  readonly skyPower: number;
  /** Mean horizon RGB shared by sky, fog and the clear colour. */
  readonly horizon: Vec3;
  /** Inverse-metre extinction for exponential fog. */
  readonly extinction: number;
}

/**
 * @param low - Beginning of the transition.
 * @param high - End of the transition, above low.
 * @param value - Quantity being eased from low to high, e.g. sine of altitude.
 * @returns Smoothstep with zero derivatives at both edges. No hour-based thresholds.
 */
export function ramp(low: number, high: number, value: number): number {
  const t = Math.min(1, Math.max(0, (value - low) / (high - low)));
  return t * t * (3 - 2 * t);
}

/** @param kind - Admitted cloud morphology.
 * @returns Fraction of direct irradiance lost to a filled column. Thin
 * cirrus passes more light, a storm retains only a small diffuse leak. */
export function directOpacity(kind: Atmosphere["clouds"]): number {
  return kind === "cirrus" ? 0.37 : kind === "storm" ? 0.98 : 0.82;
}

/**
 * @param up - Sine of solar altitude.
 * @returns Slant length in vertical columns through an equivalent 8 km
 * homogeneous shell on a 6371 km sphere. Rationalizing the near root of
 * the ray/sphere quadratic avoids dividing by zero at the horizon.
 */
export function slant(up: number): number {
  const outer = 1 + 8 / 6371;
  const cosine = Math.max(0, up);
  return (outer + 1) / (Math.sqrt(cosine * cosine + (outer * outer - 1)) + cosine);
}

/**
 * @param p - Validated settings.
 * @param sky - Simultaneous sun, moon and stellar directions.
 * @returns Single-scattering coefficients and bounded scene illumination.
 * This is a reduced optical model, not a meteorological or ephemeris solver.
 */
export function illuminate(p: Atmosphere, sky: CelestialFrame): SkyFrame {
  // Approximate sea-level extinction (5.8, 13.5, 33.1) per million metres
  // integrated over 8 km: shorter wavelengths leave a grazing beam first.
  const column = 8000e-6 * p.rayleigh;
  const molecular: Vec3 = [5.8 * column, 13.5 * column, 33.1 * column];
  const aerosol = 0.014 + 0.22 * p.haze;
  const up = sky.sun[1],
    distance = slant(up);
  const sunColour: Vec3 = [
    Math.exp(-distance * (molecular[0] + aerosol)),
    Math.exp(-distance * (molecular[1] + aerosol)),
    Math.exp(-distance * (molecular[2] + aerosol)),
  ];
  // Astronomical twilight can outlast the direct beam. The chosen low and
  // high altitudes (-12 and +11 degrees) are display calibration, not day lengths.
  const daylight = ramp(-0.208, 0.191, up);
  const twilight = ramp(-0.225, -0.035, up) * (1 - ramp(-0.035, 0.23, up));
  const disk = Math.sin(0.5 * p.sunDiameter * degree);
  const moonDisk = Math.sin(0.5 * p.moonDiameter * degree);
  // Approximate direct attenuation by area average rather than a second
  // per-frame procedural cloud integration. Thin cirrus passes more light.
  const thickness = directOpacity(p.clouds);
  const clear = 1 - thickness * p.cover ** 2;
  // Dense local fog suppresses directional contrast; visibility is metres.
  const clarity = p.visibility / (p.visibility + 130);
  const sunPower = 3.3 * p.exposure * clear * clarity * ramp(-disk, disk, up);
  const moonPower =
    0.18 *
    p.exposure *
    clear *
    clarity *
    sky.illuminated *
    ramp(-moonDisk, moonDisk, sky.moon[1]) *
    (1 - daylight);
  // A small blue night floor is a display choice; uncompensated real night
  // radiance is below the useful range of this non-HDR inspection viewport.
  const skyPower = p.exposure * (0.048 + 0.96 * daylight) * (0.75 + 0.25 * clear);
  const skyColour: Vec3 = [
    0.32 + 0.52 * daylight + 0.32 * twilight,
    0.47 + 0.45 * daylight + 0.04 * twilight,
    1 - 0.43 * twilight,
  ];
  // The horizon receives broad multiple scattering from all directions.
  // Grey aerosol reduces its chroma; low-angle red illuminates the near band.
  const scatter = daylight * (1 - 0.42 * twilight);
  // Dark banks also dim the distant fog. Approximate the average storm
  // underside as a quarter of diffuse irradiance, with a weaker warm band.
  // The direct transmission above supplies the same continuous area weight.
  // Do not change a clear sky merely because the selected cloud kind changed.
  const storm = p.clouds === "storm" ? 1 - clear : 0;
  const diffuse = 0.25 * scatter + 0.085 * twilight;
  /** @param clearAir - Clear-sky channel. @param underCloud - Same channel below the bank.
   * @returns Linear radiance before display encoding. */
  const limb = (clearAir: number, underCloud: number) =>
    p.exposure * (clearAir + storm * (underCloud - clearAir));
  const horizon: Vec3 = [
    limb(
      0.003 + (0.49 + 0.19 * p.haze) * scatter + 0.52 * twilight,
      0.002 + 0.88 * diffuse + 0.07 * twilight,
    ),
    limb(0.008 + (0.69 + 0.07 * p.haze) * scatter + 0.11 * twilight, 0.005 + diffuse),
    limb(0.024 + (0.91 - 0.12 * p.haze) * scatter + 0.02 * twilight, 0.012 + 1.16 * diffuse),
  ];
  return {
    ...sky,
    molecular,
    aerosol,
    daylight,
    twilight,
    sunColour,
    sunPower,
    moonPower,
    skyColour,
    skyPower,
    horizon,
    extinction: Math.log(50) / p.visibility,
  };
}
