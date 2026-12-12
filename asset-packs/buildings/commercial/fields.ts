/** One bounded physical or artistic degree of freedom. The editor exposes a practical
 * snapping interval. Direct API users can still request exact continuous values.
 * @param label - Human-readable quantity.
 * @param initial - Omitted assignment resolved before sealing a recipe.
 * @param min - Inclusive lower limit.
 * @param max - Inclusive upper limit.
 * @param step - Inspector resolution. One denotes a discrete count or packed colour.
 * @param unit - Physical unit, omitted for dimensionless controls.
 * @returns A reusable slider declaration and its typed default.
 */
export function range(label: string, initial: number, min = 0, max = 1, step = 0.01, unit = "") {
  return { kind: "range", label, initial, min, max, step, unit } as const;
}

/** @param label - Palette role. @param rgb - Opaque sRGB8.
 * @returns An editable swatch with integral channels, independent of the surface substance. */
export function colour(label: string, rgb: number) {
  return { ...range(label, rgb, 0, 0xffffff, 1), display: "color" } as const;
}

/** @param label - Physical choice. @param values - Nonempty vocabulary, default first.
 * @returns A single source of truth for the wire union and the inspector's option labels. */
export function choice<const T extends string>(label: string, ...values: [T, ...T[]]) {
  return {
    kind: "select",
    label,
    initial: values[0],
    options: values.map((value) => ({
      value,
      label: value.charAt(0).toUpperCase() + value.slice(1),
    })),
  } as const;
}

/** @param label - Property name. @param initial - Default state.
 * @returns A strictly boolean switch. String lookalikes are never admitted. */
export function toggle(label: string, initial: boolean) {
  return { kind: "toggle", label, initial } as const;
}
