import type { Vec3 } from "@scenurgy/contracts";

/**
 * Read each station looking down the length of the ship. The first two
 * horizontal measurements are distances from the centreline, not diameters.
 * Keeping both lets the corridor under the bridge widen independently of the
 * outward sweep of the plates. All distances stay in drawing units here.
 */
export type Station = readonly [
  z: number,
  throat: number,
  beam: number,
  crown: number,
  lip: number,
];

// The side elevation is 1,000 units long, with the two extremities at ±500.
// On the supplied elevation the ends sit near columns 29 and 1163. Taking
// x=596 as midships and row 200 as the girder gives the approximate fit
// z=(column-596)/1.134 and y=(200-row)/1.134. Round to construction stations
// rather than tracing individual antennae or edge pixels. The two lateral
// measurements come from the elevated views and necessarily involve judgement.
// The first few stations turn *up* abruptly at the shoulder. A symmetric
// ellipsoid would close the slot in front of the wings and round off the tips.
// The shallow step at 150 is the dark expansion seam seen from above.
const fore: readonly Station[] = [
  // Rise from the 10-unit skirt in a short run. The last two points ease
  // the crown into the nearly horizontal roof just ahead of the wing root.
  [-9, 38, 136, 16, 10],
  [0, 38, 145, 45, 10],
  [11, 40, 152, 69, 10],
  [22, 44, 158, 78, 10],
  [44, 50, 164, 80, 10],
  [80, 57, 170, 79, 10],
  [110, 63, 173, 76, 10],
  // Widest point. Recess both axes by four units within the joint and
  // climb back out over two units. The shoulder must read from above too.
  [140, 65, 174, 73, 10],
  [149, 66, 174, 72, 10],
  [151, 66, 170, 68, 10],
  [156, 66, 170, 67, 10],
  [158, 66, 173, 71, 10],
  [195, 65, 167, 68, 10],
  [235, 60, 158, 65, 10],
  [280, 52, 145, 60, 10],
  // First narrow the corridor. Then turn the inner rail back out by five
  // units while the outer edge keeps closing. This gives two distinct tips.
  [330, 40, 126, 55, 10],
  [380, 30, 103, 50, 10],
  [415, 28, 85, 44, 10],
  [450, 29, 67, 35, 10],
  [480, 30, 53, 23, 9],
  [500, 33, 40, 11, 7],
];

// The aft canopy flares towards the waist. Preserve the narrow opening at
// its crown even at long range so the high exhaust and fin remain unobscured.
const rear: readonly Station[] = [
  // The 19-unit inner radius at the fin becomes 88 at the aft tip. This
  // flare preserves a line of sight to the upper drive from above and aft.
  [-500, 88, 99, 19, 14],
  [-468, 72, 107, 33, 14],
  [-420, 48, 118, 48, 14],
  [-360, 27, 123, 55, 14],
  [-310, 19, 124, 58, 14],
  [-268, 19, 126, 60, 14],
  [-226, 19, 126, 61, 14],
  // Roll the cover down to the engine bulkhead. Keep the rim at 14 to
  // leave the lower bank exposed and make its full width legible in profile.
  [-205, 19, 124, 60, 14],
  [-181, 19, 120, 56, 14],
  [-170, 19, 111, 49, 14],
  [-160, 20, 103, 34, 14],
  [-155, 21, 97, 19, 14],
];

/**
 * @param z - Longitudinal coordinate, confined to one of the two shells.
 * @returns Exact design section or its linear interpolation.
 * Interpolating the five measurements before bending the plate means that
 * trim, ribs and collision proxies can all reference the very same loft.
 */
export function station(z: number): Station {
  // The split lies in the empty interval (-155, -9). Filtering by the
  // interval bounds in the loop below also rejects a query in that gap.
  const profile = z < -100 ? rear : fore;
  for (const [i, b] of profile.entries()) {
    if (z === b[0]) return b;
    const a = profile[i - 1];
    if (!a || z > b[0] || z < a[0]) continue;
    const along = (z - a[0]) / (b[0] - a[0]);
    const mix = (k: 1 | 2 | 3 | 4) => a[k] + along * (b[k] - a[k]);
    return [z, mix(1), mix(2), mix(3), mix(4)];
  }
  // Interpolating across the bare waist would silently introduce a third hull.
  throw new RangeError("Station outside frigate plating");
}

/**
 * @param row - Longitudinal section.
 * @param t - Fraction of the quarter turn from the inner edge to the outer lip.
 * @param side - Half of the hood. The two forward jobs already own a mirror.
 * @param lift - Offset of the ellipse axes. Negative values produce the lining.
 * @returns Drawing-space point on the mould, prior to transverse scaling.
 */
export function bend([z, x, w, y, h]: Station, t: number, side: number, lift = 0): Vec3 {
  const angle = (t * Math.PI) / 2;
  // The front tips have a diagonal cut, clear in the oblique views. Sweep
  // the outer edge back by up to 46 units over the final 120. Sample the
  // original curve at the shortened station to preserve its top-view arc.
  // Even on the outside edge dz'/dz = 1 - 46/120 is strictly positive.
  if (z > 380) {
    const [f, i, o, c, b] = station(z - ((z - 380) * t * 46) / 120);
    return [side * (i + (o - i + lift) * Math.sin(angle)), b + (c - b + lift) * Math.cos(angle), f];
  }
  // A radial inset keeps both sides concentric, including the vertical edge
  // at the skirt. Simply lowering the lining leaves a paper-thin outer rim.
  return [side * (x + (w - x + lift) * Math.sin(angle)), h + (y - h + lift) * Math.cos(angle), z];
}

/**
 * @param tail - Select the engine covers in place of the forward leaves.
 * @param level - Mesh detail selected for this build.
 * @returns Ordered stations shared by the outer face and the inner lining.
 * Retain the abrupt shoulder turns and pigment boundaries when simplifying.
 */
export function rows(tail: boolean, level: number): Station[] {
  const profile = tail ? rear : fore;
  // These extra seams separate paint at the exact ends of the bands. They
  // are useful on the middle representation even when the inset pads vanish.
  const paint = tail ? [-322, -295, -279, -257, -198] : [33, 65, 93, 114, 302];
  if (level === 2) {
    // Include every structural bay boundary even when adjacent swatches
    // merge. Otherwise a single coarse quad can straddle two owners, making
    // the part returned by a ray depend on which end of the quad it strikes.
    const coarse = tail
      ? [-500, -420, -360, -322, -310, -295, -279, -257, -226, -181, -170, -155]
      : [-9, 11, 33, 44, 80, 93, 110, 114, 149, 158, 195, 280, 302, 380, 450, 500];
    return coarse.map(station);
  }
  const stops = [...profile.map((row) => row[0]), ...paint].sort((a, b) => a - b);
  // Avoid long, stretched facets in the highlights along the snout. Linear
  // subdivisions also create sites for restrained variation in panel finish.
  return stops.flatMap((z, i) => {
    const next = stops[i + 1];
    return level === 0 && next !== undefined && next - z > 25
      ? [station(z), station((z + next) / 2)]
      : [station(z)];
  });
}
