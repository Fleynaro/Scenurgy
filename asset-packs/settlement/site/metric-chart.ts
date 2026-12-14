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

/** Address an edge or centre before any metre conversion. An even doubled
 * station names a cell edge; an odd one names the centre of that cell.
 * @param chart - Exact centered Site claim chart.
 * @param halfStations - Signed [2·x, 2·z] addresses.
 * @returns The physical XZ coordinate in exact millimetres, or no integral point. */
export function siteChartPointMm(
  chart: CenteredSiteClaimChart,
  halfStations: Cell,
): Cell | undefined {
  if (!halfStations.every(Number.isSafeInteger)) return;
  const axis = (i: 0 | 1) => {
    const doubled =
      2n * BigInt(chart.originMm[i]) + BigInt(halfStations[i]) * BigInt(chart.pitchMm);
    if (doubled % 2n) return;
    const mm = Number(doubled / 2n);
    return Number.isSafeInteger(mm) ? mm : undefined;
  };
  const x = axis(0),
    z = axis(1);
  return x === undefined || z === undefined ? undefined : [x, z];
}
