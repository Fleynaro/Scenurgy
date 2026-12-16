/** Reserved negative tags on actual regional walk-up front quads.
 * The optional House atlas uses -1…-64, and ordinary taper scales are positive.
 * No new stream, map, draw, vertex or ownership record is needed. */
export const PANEL_ENTRY_BASE = 256;
export const PANEL_ENTRY_PERIODS = 128;
export const PANEL_ENTRY_FRACTION = 4096;
export const PANEL_ENTRY_SECTIONS = 8;
const maxPeriods = 96; // Up to eight native cores, each with at most four ordinary bays on each side.

/** @param sections - Number of evenly spaced native stair cores.
 * @param periods - Integer repetitions in the *existing* whole-front window UV.
 * @param widthShare - Solid stair-core width divided by its native section width.
 * @returns An exactly representable Float32 integer or zero for the unchanged fallback. */
export function packPanelEntry(sections: number, periods: number, widthShare: number) {
  // Round inward so codec quantisation never blanks a neighbouring real opening.
  const q = Math.floor(widthShare * PANEL_ENTRY_FRACTION);
  if (!Number.isInteger(sections) || sections < 1 || sections > PANEL_ENTRY_SECTIONS ||
    !Number.isInteger(periods) || periods < sections || periods > maxPeriods ||
    !Number.isFinite(q) || q < 256 || q > 2048) return 0;
  return -(PANEL_ENTRY_BASE + ((sections - 1) * PANEL_ENTRY_PERIODS + periods - 1) * PANEL_ENTRY_FRACTION + q);
}

/** @param value - Untrusted Float32 channel value on a Horizon sheen batch.
 * @returns Checked scalar recipe in the pre-existing face chart, or undefined. */
export function unpackPanelEntry(value: number) {
  if (!Number.isSafeInteger(value) || value >= -PANEL_ENTRY_BASE) return undefined;
  const envelope = -value - PANEL_ENTRY_BASE;
  const index = Math.floor(envelope / PANEL_ENTRY_FRACTION);
  const sections = 1 + Math.floor(index / PANEL_ENTRY_PERIODS);
  const periods = 1 + index % PANEL_ENTRY_PERIODS;
  const share = (envelope % PANEL_ENTRY_FRACTION) / PANEL_ENTRY_FRACTION;
  return packPanelEntry(sections, periods, share) === value ? { sections, periods, share } : undefined;
}
