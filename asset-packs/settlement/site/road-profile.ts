import { siteBridgeLiftM, sitePathLiftM, sitePedestrian } from "./model";

/** @param step - Station pitch in metres. @returns Construction cross-section including the
 * capsule skin, lateral tolerance and solid post thickness at the narrowest survey scale. */
export function roadSection(step: number) {
  const post = Math.min(0.13, step * 0.035),
    railOffset = 0.98;
  const clearance =
    sitePedestrian.radius + sitePedestrian.skinMetres + sitePedestrian.lateralMarginM;
  const pathHalf = Math.max(step * 0.247, clearance);
  const deckHalf = Math.max(pathHalf, (clearance + post / 2) / railOffset);
  return { post, railOffset, pathHalf, deckHalf };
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
