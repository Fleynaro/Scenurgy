/** Unlit stadium site, +Y up and +Z toward the public approach, in metres. */
export interface StadiumLayout {
  /** Rectangular playing surface length, along +Z. */ readonly fieldLength: number;
  /** Rectangular playing surface width, along X. */ readonly fieldWidth: number;
  /** Optional running annulus: zero leaves only the pitch runoff. */ readonly trackWidth: number;
  /** Clear space between play boundary and fixed seats. */ readonly runoff: number;
  /** Stand depth, measured in the radial direction. */ readonly standDepth: number;
  /** Nominal number of tier bands, independent of roof. */ readonly tiers: number;
  /** Height of the highest occupied platform above grade. */ readonly standRise: number;
  /** 0 is close to a rounded rectangle, 1 is an elliptical bowl. */ readonly rounding: number;
  /** Metres outside the upper stand edge for independent pedestrian access. */ readonly promenade: number;
}
export type SitePoint = readonly [x: number, y: number, z: number];

/** Outline in the same owner for ground, stand and site admission. The inner
 * stadium curve accounts for the rectangular pitch's diagonal: an ellipse
 * needs a factor sqrt(2) to enclose all four un-clipped rectangle corners.
 * Derive the corresponding factor for a superellipse to avoid generic oversized
 * pads on a district football venue. */
export function outline(p: StadiumLayout, radial: number, theta: number, y = 0): SitePoint {
  const exponent = 2 + 5 * (1 - p.rounding);
  const scale = 2 ** (1 / exponent);
  const x = Math.sin(theta), z = Math.cos(theta);
  const profile = (t: number) => Math.sign(t) * Math.abs(t) ** (2 / exponent);
  const px = (p.fieldWidth / 2 + p.runoff) * scale + p.trackWidth + radial;
  const pz = (p.fieldLength / 2 + p.runoff) * scale + p.trackWidth + radial;
  return [profile(x) * px, y, profile(z) * pz];
}

/** Draw-independent site envelope. Placements use this + surveyed access
 * paths and do not assume an ordinary frontage can fit a multi-block arena. */
export function stadiumEnvelope(p: StadiumLayout) {
  const amount = p.standDepth + p.promenade;
  return { width: 2 * outline(p, amount, Math.PI / 2)[0],
    depth: 2 * outline(p, amount, 0)[2], height: p.standRise };
}
