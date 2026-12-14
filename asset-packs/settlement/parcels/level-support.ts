import type { ProtectedRect } from "../infrastructure/ground-approach";
import type { ParcelGroundSurvey } from "./parcel-site";

/** This projection attests already verified four-corner, two-triangle cells, not scalar samples.
 * The terrain pin is independent of any parcel/approach/obstruction snapshot digest. */
export type FrontageSupportGrid = Omit<ParcelGroundSurvey, "protected" | "protectedComplete">;

/** Geometry-only projection shared by callers that already authenticated the enclosing frame. */
export type LevelSupportGrid = Omit<FrontageSupportGrid, "frame" | "sourceDigest">;

/** Aggregate work shared across all candidates; unrelated ground vertices are never scanned. */
export interface CellAllowance {
  readonly limit: number;
  visited: number;
  readonly signal?: AbortSignal;
}

/** @param grid - Verified triangulation readback in the same frame; the caller validates metadata.
 * @param bounds - Positive closed rectangle to bear on the level surface.
 * @param yMm - Required floor elevation in mm. @param work - Attempt-wide budget and cancellation.
 * @returns A sufficient flat-support certificate only when all four actual corners of every
 * positive-area touched cell agree. A sloping or partially unknown cell isn't a universal cut:
 * a more precise clipping specialist may prove this footprint on one flat triangle. */
export function checkLevelSupport(
  grid: LevelSupportGrid,
  bounds: ProtectedRect,
  yMm: number,
  work: CellAllowance,
): "Level" | "Unknown" | "BudgetExceeded" | "Cancelled" {
  const { columns, rows, spacingMm, originXmm, originZmm } = grid;
  if (
    grid.surface !== "triangulatedCells" ||
    !Number.isSafeInteger(yMm) ||
    ![columns, rows, spacingMm, originXmm, originZmm].every(Number.isSafeInteger) ||
    columns < 2 ||
    rows < 2 ||
    columns * rows > 65_536 ||
    spacingMm <= 0 ||
    grid.heightsMm.length !== columns * rows ||
    ![bounds.minXmm, bounds.maxXmm, bounds.minZmm, bounds.maxZmm].every(Number.isSafeInteger)
  )
    return "Unknown";
  if (
    !Number.isSafeInteger(work.limit) ||
    work.limit < 0 ||
    !Number.isSafeInteger(work.visited) ||
    work.visited < 0
  )
    return "BudgetExceeded";
  const x0 = (bounds.minXmm - grid.originXmm) / grid.spacingMm;
  const z0 = (bounds.minZmm - grid.originZmm) / grid.spacingMm;
  const x1 = (bounds.maxXmm - grid.originXmm) / grid.spacingMm;
  const z1 = (bounds.maxZmm - grid.originZmm) / grid.spacingMm;
  if (!(x0 >= 0 && x0 < x1 && x1 <= grid.columns - 1 && z0 >= 0 && z0 < z1 && z1 <= grid.rows - 1))
    return "Unknown";
  // If the outer edge lies exactly on a grid line, the last interior cell already owns the
  // closed boundary; the cell on its opposite side adds no bearing area to this footprint.
  for (let z = Math.floor(z0); z < Math.ceil(z1); z++) {
    for (let x = Math.floor(x0); x < Math.ceil(x1); x++) {
      if (work.signal?.aborted) return "Cancelled";
      if (work.visited >= work.limit) return "BudgetExceeded";
      work.visited++;
      const i = z * grid.columns + x,
        h = grid.heightsMm;
      if (
        h[i] !== yMm ||
        h[i + 1] !== yMm ||
        h[i + grid.columns] !== yMm ||
        h[i + grid.columns + 1] !== yMm
      )
        return "Unknown";
    }
  }
  return "Level";
}
