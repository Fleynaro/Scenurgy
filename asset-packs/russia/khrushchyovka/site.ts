import type { Block } from "./parameters";

/** @param p - Complete walk-up construction. @returns One stair bay and both apartment wings, metres. */
export const walkUpSectionWidth = (p: Block) => p.bays * 2 * p.bayWidth + p.coreWidth;
/** @param p - Complete walk-up construction. @param index - Zero-based section.
 * @param width - Reusable section span. @returns The true entrance axis, metres from the block centre. */
export const walkUpAxis = (p: Block, index: number, width: number) =>
  (index + 0.5 - p.sections / 2) * width;

/** @param p - Complete walk-up recipe. @returns The facade receiving its residential stair cores.
 * In asset metres the street remains +Z even when the approach faces the court at -Z. */
export const walkUpEntrySide = (p: Block) => p.entranceSide === "rear" ? "rear" : "front";

/** @param p - Ground, door and canopy parameters. @returns Porch profile in outward elevation metres.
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
/** Signed in local metres before the provider applies a parcel's yaw.
 * The apartment stairs are intentionally not part of this commercial door. */
export type WalkUpGrocery = Readonly<{
  section: number; hand: -1 | 1; firstBay: number; x: number; width: number;
  door: number; face: number; landing: number; run: number; steps: number;
}>;

/** @param p - Same measured block recipe as the kept occupied flats.
 * @returns One contiguous conversion in the end wing, never a rear face. */
export function walkUpGrocery(p: Block): WalkUpGrocery | undefined {
  if ((p.groundShop !== "left" && p.groundShop !== "right") || p.bays < 2 || p.startFloor < 2) return;
  const hand: -1 | 1 = p.groundShop === "left" ? -1 : 1;
  const section = hand === -1 ? 0 : p.sections - 1;
  const x = walkUpAxis(p, section, walkUpSectionWidth(p)) +
    hand * (p.coreWidth / 2 + (p.bays - 1) * p.bayWidth);
  const porch = walkUpPorch(p);
  const landing = Math.min(1.22, porch.landingDepth);
  return {
    hand, section, x, firstBay: p.bays - 2, width: 2 * p.bayWidth,
    door: x + hand * 0.21 * p.bayWidth, face: p.depth / 2,
    landing, run: landing + (porch.steps - 1) * porch.toe, steps: porch.steps,
  };
}
