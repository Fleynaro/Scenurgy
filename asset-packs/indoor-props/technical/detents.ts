import type { MechanismStop } from "@scenurgy/asset-sdk/mechanisms";

/** @param labels - Physical destinations in order, from travel fraction 0 to 1.
 * @param initial - Extra rest fraction for a continuously placed original.
 * @returns Strictly ordered stops that can always restore the original stock.
 * The local id is positional, independent of a localized operator label. */
export function detents(labels: readonly string[], initial?: number): MechanismStop[] {
  if (labels.length < 2) throw Error("A stroke needs at least two destinations");
  const stops = labels.map((label, index) => ({
    id: "stop." + String(index),
    label,
    value: index / (labels.length - 1),
  }));
  if (initial !== undefined && !stops.some((s) => s.value === initial)) {
    stops.push({ id: "rest", label: "As built", value: initial });
    stops.sort((a, b) => a.value - b.value);
  }
  return stops;
}
