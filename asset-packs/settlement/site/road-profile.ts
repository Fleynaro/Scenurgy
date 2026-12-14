import { siteBridgeLiftM, sitePathLiftM, sitePedestrian } from "./model";

/** Construction contract pinned by the stock catalog, never by an author command. */
export type RoadSectionProfile = "clear-rim/v1";
export const roadClearance =
  sitePedestrian.radius + sitePedestrian.skinMetres + sitePedestrian.lateralMarginM;

/** @param step - Station pitch in metres. @returns Construction cross-section including the
 * capsule skin, lateral tolerance and solid post thickness at the narrowest survey scale. */
export function roadSection(step: number) {
  const post = Math.min(0.13, step * 0.035),
    railOffset = 0.98;
  const pathHalf = Math.max(step * 0.247, roadClearance);
  const deckHalf = Math.max(pathHalf, (roadClearance + post / 2) / railOffset);
  return { post, railOffset, pathHalf, deckHalf };
}

/** Trim the corner, never the radius available to a cardinal approach. Keep
 * one binary32 ULP at the edge of the largest local survey (48 × 10 m,
 * centred at zero) so rounding either signed rim cannot eat the margin.
 * @param half - Existing deck half-width; no ramp endpoint moves.
 * @param profile - Omission replays the original fixed-ratio bevel byte for byte.
 * @returns Equal leg length removed at each corner, in metres. */
export function deckChamfer(half: number, profile: RoadSectionProfile | undefined): number {
  const bevel = half * 0.23;
  return profile === "clear-rim/v1" ? Math.min(bevel, half - roadClearance - 2 ** -16) : bevel;
}

/** @param y - Ground datum at the station. @param wet - Whether the road uses a deck.
 * @returns Walking height of the level station hub. */
export function roadSurface(y: number, wet: boolean): number {
  return wet ? siteBridgeLiftM : y + sitePathLiftM;
}

const halfStride = sitePedestrian.stepMetres / 2;
const tolerance = halfStride * sitePedestrian.maxGrade;
const radius = sitePedestrian.radius + sitePedestrian.skinMetres;
// A planar transition changes standing height by at most s*g + r*g²/2
// (sqrt(1+g²) − 1 ≤ g²/2). Solve the positive quadratic root using the
// rationalized form, keeping the whole half-stride within the native tolerance.
const rampGrade =
  (2 * tolerance) / (halfStride + Math.sqrt(halfStride ** 2 + 2 * radius * tolerance));

/** Grade between the actual rims selected by construction and the native walker.
 * @param step - Station pitch. @param a - First wet flag. @param b - Second wet flag.
 * @returns Maximum rise between actual landing surfaces, after deducting both flat hubs. */
export function roadRise(step: number, a: boolean, b: boolean): number {
  const { pathHalf, deckHalf } = roadSection(step);
  return (step - (a ? deckHalf : pathHalf) - (b ? deckHalf : pathHalf)) * rampGrade;
}
