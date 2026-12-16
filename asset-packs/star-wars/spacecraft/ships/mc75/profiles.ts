import type { CruiseProfile, Station } from "./surface";

export type HullStyle = "mc75";
/**
 * Reference measurements in art units: +Z toward the bulb, +Y up.
 * Columns are longitudinal coordinate, half beam, top, depth and signed
 * equator offset. A low knife stern, shallow dorsal saddle, broad swell at
 * the collar and small tangent-cap stages replace the old spindle of circles.
 * The last few samples are deliberately close to describe the rounded nose.
 */
const core75 = [
  [-50, 1.85, 0.58, 0.49, 0],
  [-47, 4.55, 1.4, 1.8, 0],
  [-39, 9.1, 3.36, 2.85, -0.28],
  [-32, 12.7, 4.66, 4.31, -0.82],
  [-28, 14, 4.8, 5.4, -1.3],
  [-22, 16.2, 5.9, 6.6, -1.9],
  [-13, 17.9, 6.8, 8.5, -2.6],
  [-6, 18.9, 7.1, 9.5, -3.35],
  [2, 19.8, 7.3, 10.7, -3.8],
  [10, 20.1, 7.6, 11, -4.1],
  [17, 20, 7.4, 10.8, -4.1],
  [26, 18.8, 6.47, 9.22, -3.4],
  [33, 17.42, 6.56, 8.95, -2.6],
  [39, 15.35, 5.72, 7.78, -1.2],
  [44, 12.21, 4.82, 6.21, -0.48],
  [47, 9.52, 3.85, 5.02, 0.19],
  [49, 6.22, 2.66, 2.88, 0.45],
  [49.8, 2.95, 1.54, 0.79, 0.51],
  [50, 0.48, 0.76, -0.23, 0.51],
] as const satisfies readonly Station[];

export const cruises = {
  mc75: {
    stations: core75,
    // The marked opening is on the visible (−X) side of the orbital view.
    // In this unrolled chart the first fan rib starts at +1.13. Its rear
    // edge is the datum, not the separate narrow taper at the stern.
    opening: { side: "port", halfAngle: 0.081, elevation: -0.154, fore: 0.23, aft: -4.91 },
    bulkhead: 0.7,
  },
} as const satisfies Record<HullStyle, CruiseProfile>;
