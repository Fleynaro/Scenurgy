import type { Vec3 } from "@scenurgy/contracts";
import type { Atmosphere } from "../sky/parameters";
import type { SkyFrame } from "../sky/transport";
import { directOpacity, slant } from "../sky/transport";

// The grazing lobe sees a long slanted atmospheric column. Farther up,
// unresolved chop broadens the footprint; evaluate one azimuthal mean there
// instead of drawing the entire canopy again into a reflection texture.
// This is the sine of the elevation (~26 degrees), not radians:
// the point where radiance.ts finishes its horizon-to-upper-air blend.
const elevation = 0.44;
const column = slant(elevation);

/** @param p - Admitted profile, including linear exposure.
 * @param frame - Contemporary beam, aerosol and broad horizon.
 * @returns The upper colour of a rough-water sky probe, in linear light.
 *
 * At fixed elevation, average the squared phase cosine across azimuth.
 * Two horizontal terms contribute half their variance; the cross term
 * integrates to zero. The exact near-horizon colour comes from the frame.
 * This excludes local scenery, specular disks (handled by the direct PBR
 * lights) and individual clouds; under a bank it approaches the same
 * area-mean diffuse colour that sets distant extinction.
 */
export function reflectedSky(p: Atmosphere, frame: SkyFrame): Vec3 {
  const up2 = frame.sun[1] ** 2;
  const mu2 = elevation ** 2 * up2 + 0.5 * (1 - elevation ** 2) * (1 - up2);
  // The normalized Rayleigh phase is 3/4 (1+cos² theta). Its integral
  // over solid angle is 4 pi, so this broad probe needs no gain correction.
  const rayleigh = 0.75 * (1 + mu2);
  const day = frame.daylight;
  // Match the canopy's 92% veiling coefficient and the direct beam's
  // projected cloud-area law. Cover zero must ignore cloud morphology.
  const haze = 0.92 * frame.aerosol;
  const cloud = directOpacity(p.clouds) * p.cover ** 2;
  /** @param index - Linear R, G or B component.
   * @param k - Channel-specific optical gain. @param night - Night floor.
   * @param mist - Daytime aerosol colour. @returns Scene-linear radiance.
   * The gains, night/mist RGB triples and 83% twilight desaturation come
   * from the angular shader in radiance.ts. The nonlinear compression is
   * applied after averaging the phase; this is not pixel-exact ray tracing. */
  const channel = (index: 0 | 1 | 2, k: number, night: number, mist: number) => {
    const scatter = 1 - Math.exp(-frame.molecular[index] * column);
    const molecular = 1 - Math.exp(-k * rayleigh * scatter);
    const upper = night * (1 - day) + molecular * day * (1 - 0.83 * frame.twilight);
    const clear = p.exposure * (upper + haze * (day * mist - upper));
    return clear + cloud * (frame.horizon[index] - clear);
  };
  return [
    channel(0, 1.33, 0.0014, 0.64),
    channel(1, 2.38, 0.0031, 0.72),
    channel(2, 3.9, 0.011, 0.78),
  ];
}
