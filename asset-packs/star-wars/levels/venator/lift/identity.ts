import { vocabulary } from "../bridge/identity";

/** The shaft uses the same alloy, lamp and entrance vocabulary as the bridge.
 * These are only the additional component types, never duplicate registrations. */
const roles = [
  "lift",
  "landing",
  "shaft",
  "car",
  "threshold",
  "door",
  "leaf",
  "runner",
  "marker",
  "cap",
  "guide",
  "indicator",
] as const;
export type LiftRole = (typeof roles)[number];
export const venatorLiftSymbols = vocabulary(roles);
