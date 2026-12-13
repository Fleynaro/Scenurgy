/** A sorted union of inclusive runs in a row-major survey. Runs may cross a
 * row boundary, but never overlap or touch. A mask owns centre stations, not
 * physical footprint, projections, occupied columns or clearance authority. */
export type CentreMask = readonly number[];
/** Leave room in a duplicated request/plan receipt for the actual geometry facts. */
export const centreMaskWordLimit = 4096;

/** @param mask - One growing canonical mask. @param index - Next distinct sorted station. */
export function addCentre(mask: number[], index: number): void {
  const end = mask.at(-1);
  if (end !== undefined && end + 1 === index) mask[mask.length - 1] = index;
  else mask.push(index, index);
}

/** @param mask - Optional exact centre constraint. @param index - Station in the survey frame.
 * @returns Exact membership. Unspecified leaves the active spatial domain unchanged. */
export function admitsCentre(mask: CentreMask | undefined, index: number): boolean {
  if (mask === undefined) return true;
  let lo = 0,
    hi = mask.length / 2;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (index <= (mask[2 * mid + 1] ?? -1)) hi = mid;
    else lo = mid + 1;
  }
  const start = mask[2 * lo];
  return start !== undefined && start <= index;
}

/** @param mask - Untrusted compressed data. @param area - Exact survey size squared.
 * @returns True for a nonempty, fully canonical, in-frame run union. */
export function validCentreMask(mask: CentreMask, area: number): boolean {
  if (!Array.isArray(mask) || !mask.length || mask.length % 2 || mask.length > 2 * area)
    return false;
  const words: readonly unknown[] = mask;
  let end = -2;
  for (let i = 0; i < words.length; i += 2) {
    const a = words[i],
      b = words[i + 1];
    if (
      typeof a !== "number" ||
      typeof b !== "number" ||
      !Number.isInteger(a) ||
      !Number.isInteger(b) ||
      a <= end + 1 ||
      b < a ||
      b >= area
    )
      return false;
    end = b;
  }
  return true;
}

/** @param mask - Canonical nonempty union. @param size - Width of its survey.
 * @returns A conservative bounding box for fast rectangular station propagation. */
export function centreBounds(
  mask: CentreMask,
  size: number,
): readonly [number, number, number, number] {
  let left = size - 1,
    right = 0;
  for (let i = 0; i < mask.length; i += 2) {
    const start = mask[i] ?? 0,
      end = mask[i + 1] ?? start;
    if (Math.floor(start / size) !== Math.floor(end / size)) {
      left = 0;
      right = size - 1;
      break;
    }
    left = Math.min(left, start % size);
    right = Math.max(right, end % size);
  }
  return [left, Math.floor((mask[0] ?? 0) / size), right, Math.floor((mask.at(-1) ?? 0) / size)];
}
