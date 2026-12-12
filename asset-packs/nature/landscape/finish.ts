import { signedNoise } from "../terrain/relief";
import { climate, ramp } from "./climate";

/** @param word - Survey stream, shared by the original field and signed extensions.
 * @param x - Signed station column. @param z - Signed station row.
 * @param pitch - Grid spacing in metres. @param y - Resolved dry elevation in metres.
 * @returns Continuous dry cold/soil weights, channel width and independent plant key.
 * The renderer decides sRGB colour; this field contains no material IDs or scene state. */
export function habitatFinish(word: number, x: number, z: number, pitch: number, y: number) {
  const u = x * pitch,
    v = z * pitch;
  // Keep inland climate independent of the existence of an unrequested ocean.
  // Near-bank saturation is applied separately to the actual drawn shore.
  const band = climate(word, u, v, y, 16, 0, 0);
  // The exposed metre-scale field is too small for planetary lapse alone.
  // Elevations above a 12 m shoulder gain a cooler surface flora and then
  // patchy frost at suitable latitudes, independent of the window's extrema.
  const temperature = band.temperature - 0.24 * ramp(12, 36, y);
  const patch = 0.5 + 0.5 * signedNoise(word, 111, u, v, pitch * 2.6);
  const ice = 1 - ramp(0.065, 0.22, temperature + 0.055 * (patch - 0.5));
  const grit = (1 - ramp(0.17, 0.5, band.moisture)) * ramp(0.22, 0.58, temperature);
  // Independent meter-scale sediment waviness does not change wet signs.
  // The extra fixed decimal breaks exact equality at the grid midpoint.
  const width = 1.03117 + 0.4 * signedNoise(word, 112, u, v, pitch * 1.9);
  // Unit wavelength at integer station coordinates returns the exact lattice
  // hash, not its interpolation. It includes BOTH high signed address words.
  const key = Math.floor((1 + signedNoise(word, 113, x, z, 1)) * 0x8000_0000);
  return { temperature, moisture: band.moisture, patch, ice, grit, width, key };
}
