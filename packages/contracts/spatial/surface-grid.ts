/** Shared data-only contract used by planning and independently linked content packs. */
export const surfaceGridVersion = "surface-xz-64m/v1";
/** Changing width, origin, axes or half-open ownership requires a new grid version. */
export const surfaceCellMetres = 64;

/** Signed cell indices, never metres. Meaningful only with a frame and grid version. */
export interface SurfaceCell {
  readonly x: number;
  readonly z: number;
}

/** An exclusive upper domain boundary may be one past the largest addressable cell. */
export function isSurfaceIndex(n: number, exclusiveUpper = false): boolean {
  return Number.isInteger(n) && n >= -(2 ** 31) && n <= 2 ** 31 - (exclusiveUpper ? 0 : 1);
}

/** @param cell - Signed cell indices. @returns Whether the v1 surface grid admits both axes. */
export function isSurfaceCell(cell: SurfaceCell): boolean {
  return isSurfaceIndex(cell.x) && isSurfaceIndex(cell.z);
}
