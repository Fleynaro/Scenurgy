import type { Block } from "./parameters";

/** @param p - Complete walk-up construction. @returns One stair bay and both apartment wings, metres. */
export const walkUpSectionWidth = (p: Block) => p.bays * 2 * p.bayWidth + p.coreWidth;
/** @param p - Complete walk-up construction. @param index - Zero-based section.
 * @param width - Reusable section span. @returns The true entrance axis, metres from the block centre. */
export const walkUpAxis = (p: Block, index: number, width: number) =>
  (index + 0.5 - p.sections / 2) * width;

/** @param p - Ground, door and canopy parameters. @returns Porch profile in the local +Z elevation.
 * The canopy fixes landing depth, while the riser count controls the full run before it. */
export function walkUpPorch(p: Block) {
  return {
    leaf: 0.028,
    toe: 0.29,
    steps: Math.ceil(p.plinth / p.stairRise),
    landingDepth: p.canopyDepth,
    landingWidth: p.canopyWidth,
    treadWidth: 0.9 * p.canopyWidth,
  };
}
