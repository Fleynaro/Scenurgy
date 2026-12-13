import { ContractFault, freezeData, planarTicks } from "@scenurgy/contracts";
import type { Cell, SitePlan } from "./model";

/** The Site survey's signed chart, not the camera origin or GPU positions. */
export interface CenteredSiteClaimChart {
  readonly kind: "site:centered-cell-mm/v1";
  readonly size: number;
  readonly pitchMm: number;
  readonly originMm: Cell;
}

/** The visible station centre is (index + 1/2 - size/2) times the pitch.
 * A World hold protects its surrounding cell, whose lower boundary is
 * (index - size/2) times the pitch. Never derive this from rounded large
 * Float32 coordinates or substitute an origin-aligned logical chart.
 * @param plan - Exact restored survey scale, never a UI-supplied translation.
 * @returns The exact millimetre claim chart or undefined if any cell edge
 * is off the lattice used by the current World writer. */
export function centeredSiteClaimChart({
  size,
  cellSize,
}: Pick<SitePlan, "size" | "cellSize">): CenteredSiteClaimChart | undefined {
  if (!Number.isSafeInteger(size) || size < 1 || !Number.isFinite(cellSize)) return;
  let pitchMm: number;
  try {
    pitchMm = planarTicks({ min: [0, 0], max: [cellSize, cellSize] }, "/site/chart/pitch").x1;
  } catch (error) {
    if (error instanceof ContractFault) return;
    throw error;
  }
  const diameter = BigInt(size) * BigInt(pitchMm);
  // Half-millimetre cell edges cannot be stored in the present exact World
  // format. Outward rounding would silently damage the neighboring claims.
  if (diameter % 2n) return;
  const minimum = -Number(diameter / 2n);
  if (!Number.isSafeInteger(minimum)) return;
  return freezeData({
    kind: "site:centered-cell-mm/v1",
    size,
    pitchMm,
    originMm: [minimum, minimum],
  });
}
