/** Which physical socket faces the existing neighbourhood crossing. */
export type PriorityTableEnd = "start" | "end";

/** Signed carriageway lease in metres, including untouched half-metre seams. */
export const priorityTableLength = 8.6;
const rampLength = 2.8;
const crossingDepth = 2;

/** A same-width, level-topped side-road crossing bounded inside one owner. */
export interface PriorityTableProfile {
  readonly start: number;
  readonly end: number;
  readonly plateauStart: number;
  readonly plateauEnd: number;
  readonly lift: (station: number) => number;
  readonly stations: readonly number[];
}

/** @param length - Full retained straight course in metres.
 * @param socket - Unchanged original hub-facing endpoint.
 * @param rise - Existing signed sidewalk height above the carriageway.
 * @param bays - The original road's sampling grid, preserved off the table.
 * @returns A bounded physical elevation profile. Only refine the two ramps and
 * keep exact plateau boundaries: tyre contact and visual paint share the same mesh. */
export function priorityTableProfile(
  length: number, socket: PriorityTableEnd, rise: number, bays: number,
): PriorityTableProfile {
  if ((socket !== "start" && socket !== "end") ||
      !Number.isFinite(length) || length < priorityTableLength || rise !== 0.15)
    throw new RangeError("Raised crossing needs a level enrolled 8.6 metre roadway and its two matching kerbs");
  const start = socket === "start" ? 0.5 : length - 0.5 - 2*rampLength - crossingDepth;
  const plateauStart = start + rampLength;
  const plateauEnd = plateauStart + crossingDepth;
  const end = plateauEnd + rampLength;
  const lift = (s: number) => {
    if (s <= start || s >= end) return 0;
    if (s >= plateauStart && s <= plateauEnd) return rise;
    const t = (s < plateauStart ? s - start : end - s) / rampLength;
    return rise * t * t * (3 - 2*t);
  };
  const stations = Array.from({length:bays+1},(_,i) => length*(i/bays))
    .filter(s => s < start - 1e-7 || s > end + 1e-7);
  // 0.35m ramp intervals are dense enough to preserve the smooth approach
  // without rebuilding the rest of the road at the same resolution.
  for (let i=0;i<=8;i++) {
    stations.push(start + i*rampLength/8);
    stations.push(plateauEnd + i*rampLength/8);
  }
  stations.sort((a,b) => a-b);
  return { start, end, plateauStart, plateauEnd, lift, stations };
}
