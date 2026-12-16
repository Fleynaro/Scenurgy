import type { CruiseProfile, Station } from "./surface";

/** The station coordinate is 1% of the *total* bow-to-cowl length.
 * The body deliberately terminates at the recessed stern diaphragm, not
 * at a point poking out between the drive apertures. Positive Z is forward. */
export type HullStyle = "mc80-liberty";
const spine = [
  [-39.5, 12.1, 5.82, 5.32],
  [-37.3, 13.5, 6.62, 6.04],
  [-30.5, 14.65, 7.7, 6.84],
  [-19, 14.45, 8.3, 7.18],
  [-9.4, 13.58, 8.47, 7.68],
  [2, 12.58, 8.38, 7.24],
  [11, 11.66, 7.76, 6.96],
  [20.2, 10.39, 6.72, 6.03],
  [26.8, 9.4, 5.92, 5.48],
  [32.8, 8.61, 5.5, 5.01],
  [39.1, 7.18, 5.03, 4.42],
  [44.3, 5.22, 3.99, 3.68],
  [47.5, 3.56, 2.91, 2.72],
  [49.32, 1.89, 1.56, 1.47],
  [49.88, 0.83, 0.69, 0.65],
  [50, 0.08, 0.06, 0.06],
] as const satisfies readonly Station[];

export const cruises = {
  "mc80-liberty": {
    stations: spine,
    opening: { side: "starboard", halfAngle: 0.24, fore: 34.8, aft: 25.6 },
    bulkhead: 0.39,
  },
} as const satisfies Record<HullStyle, CruiseProfile>;

/** Interpolate the two independent plan curves and the thickness envelope
 * at an absolute span. The shoulders lead well forward of the slim outer
 * leaves. The aft contour curls upward at the web and sweeps back at the tip.
 * @param span - Absolute X in drawing units, 6..29.2.
 * @returns [x, leading Z, -trailing Z, half thickness]. */
export const plan = [
  [6, 23, 41.1, 4.79],
  [9.3, 17.8, 41.36, 4.34],
  [12.5, 10.5, 40.21, 3.68],
  [15, 2.15, 38.8, 2.96],
  [18, -4.97, 36.33, 2.16],
  [21.5, -9.48, 35.34, 1.65],
  [25.2, -12.15, 35.43, 1.22],
  [27.8, -15.25, 35.8, 1.06],
  [29, -19.9, 34.31, 0.81],
  [29.4, -24.9, 31.94, 0.34],
  [29.48, -28.42, 28.84, 0.055],
] as const satisfies readonly Station[];
