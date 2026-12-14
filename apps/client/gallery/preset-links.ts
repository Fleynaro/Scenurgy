import type { Card } from "./catalog";
import { acceptsKey } from "./catalog";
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

/** @param items - Metadata from the trusted local catalog; no worker builds here.
 * @param query - Browser selection, never raw build values.
 * @returns The selected card, or the unique same-pack destination of a named
 * example moved during a split. A live preset always wins. Never redirect a
 * whole card, a previous-key alias, a duplicate matcher or a malformed URL. */
export function presetCard(items: readonly Card[], query: URLSearchParams): Card | undefined {
  const key = query.get("model");
  const source = items.find((item) => acceptsKey(item, key));
  if (!source || key !== source.key || query.getAll("model").length !== 1) return source;
  const names = query.getAll("preset");
  const [name] = names;
  if (names.length !== 1 || !name?.trim() || source.presets.some((p) => p.name === name))
    return source;
  let moved: Card | undefined;
  for (const item of items) {
    if (
      item.pack !== source.pack ||
      !item.presets.some((p) => p.previousModelId === source.id && p.name === name)
    )
      continue;
    if (moved || presetIndex(item.presets, query) === null) return source;
    moved = item;
  }
  return moved ?? source;
}
