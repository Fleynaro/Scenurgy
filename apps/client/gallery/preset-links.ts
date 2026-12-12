import type { GalleryPreset } from "@scenurgy/asset-sdk";

/** @param key - Canonical installed pack/builder identity.
 * @param preset - Exact, case-sensitive name, independent of its position in the list.
 * @returns An internal bookmark, never an importer, world command or set of build values. */
export function presetLink(key: string, preset: string): string {
  return "/models.html?" + new URLSearchParams({ model: key, preset }).toString();
}

/** @param presets - Only the selected card's already validated examples.
 * @param query - Untrusted bookmark. A missing selector keeps old links unchanged.
 * @returns The unique installed index or null to open the default with a warning.
 * Never parse indices, parameters or JSON from the URL: a reordering or a forged
 * value must not quietly select an unintended model. */
export function presetIndex(
  presets: readonly Pick<GalleryPreset, "name">[],
  query: URLSearchParams,
): number | null {
  const requested = query.getAll("preset");
  if (requested.length === 0) return 0;
  const [name] = requested;
  if (requested.length !== 1 || !name?.trim() || query.getAll("model").length !== 1) return null;
  const index = presets.findIndex((preset) => preset.name === name);
  if (index < 0 || presets.some((preset, i) => i !== index && preset.name === name)) return null;
  return index;
}
