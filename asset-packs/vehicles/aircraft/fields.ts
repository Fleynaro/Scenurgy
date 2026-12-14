/** The catalogue, provider codec and editor all read the same numeric domains.
 * @param label - Inspector text. @param initial - Sparse-request default.
 * @param min - Inclusive lower endpoint. @param max - Inclusive upper endpoint.
 * @param step - Editor and recipe quantum. @param unit - Display unit, omitted for counts.
 * @param help - Explanation for controls whose meaning depends on the surrounding layout.
 * @returns A bounded, typed number descriptor.
 */
export function range(
  label: string,
  initial: number,
  min = 0,
  max = 100,
  step = 1,
  unit = "%",
  help = "",
) {
  return { kind: "range" as const, label, initial, min, max, step, unit, help };
}
/** @param label - Printable name. @param initial - Packed 8-bit sRGB.
 * @returns A colour that round-trips as a plain integer through generic recipe storage.
 */
export const colour = (label: string, initial: number) => ({
  ...range(label, initial, 0, 0xffffff, 1, "", "24-bit sRGB paint"),
  display: "color" as const,
});
/** @param label - Inspector text. @param initial - Initial switch position. @returns A strict switch. */
export const flag = (label: string, initial: boolean) => ({
  kind: "toggle" as const,
  label,
  initial,
});
/** @param label - Chooser label. @param choices - Ordered wire IDs, default first.
 * @returns A descriptor whose value type remains the exact union of its options.
 */
export function choice<const T extends readonly [string, ...string[]]>(
  label: string,
  ...choices: T
) {
  return {
    kind: "select" as const,
    label,
    initial: choices[0] as T[number],
    options: choices.map((value) => ({
      value,
      label: value.charAt(0).toUpperCase() + value.slice(1).replace(/([A-Z])/gu, " $1"),
    })),
  };
}
