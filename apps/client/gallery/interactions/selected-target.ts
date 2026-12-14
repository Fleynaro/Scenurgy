import type { MechanismStop } from "@scenurgy/asset-sdk/mechanisms";

/** @param stops - Provider-admitted destinations, in order of travel; absent for continuous controls.
 * @param target - The actual endpoint of the installed stroke, or its held position.
 * @returns One clearly named and admissible alternate destination, if any. */
export function nextPartTarget(stops: readonly MechanismStop[] | undefined, target: number) {
  if (!stops) return target >= 0.5 ? { value: 0, label: "Close" } : { value: 1, label: "Open" };
  if (stops.length < 2) return undefined;
  // A multiple-position control moves to the next authored stop (wrapping
  // at the last); never make up Open/Close endpoints for a lift or detent.
  return stops.find(({ value }) => value > target) ?? stops[0];
}
