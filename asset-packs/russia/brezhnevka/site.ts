import type { Brezhnevka } from "./parameters";

/** @param p - Complete lift-block construction. @returns Design width of one section in metres. */
export const liftSectionWidth = (p: Brezhnevka) => p.coreWidth + 2 * p.bays * p.bayWidth;
/** @param p - Complete lift-block construction. @param index - Zero-based section.
 * @param width - Section wing plus stair span. @returns Section foundation centre in asset metres. */
export function liftSection(p: Brezhnevka, index: number, width: number) {
  return {
    x: width * (index + 0.5 - p.sections / 2),
    z: p.sections === 1 ? 0 : ((index % 2) - 0.5) * p.stagger,
  };
}

/** @param p - Stair and shop projection. @returns The actual entry wall datum ahead of the section skin. */
export const liftEntryFace = (p: Brezhnevka) => p.annexDepth > 0 ? p.annexDepth : p.coreStep;

/** @param p - Ground, door and canopy parameters. @returns A metric porch profile in the street chart.
 * A canopy or an open leaf plus clear jamb determines the wider minimum landing. */
export function liftPorch(p: Brezhnevka) {
  return {
    leaf: 0.032,
    toe: 0.296,
    steps: Math.ceil(p.plinth / p.steps),
    landingDepth: Math.max(p.porchDepth, p.doorWidth + 0.16),
    landingWidth: p.coreWidth - 0.24,
  };
}
