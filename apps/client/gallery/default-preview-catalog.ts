import type { Card } from "./catalog";

type PresetCard = Pick<Card, "key" | "name" | "presets" | "heavy">;

/** A generated still is scoped to the current installed default; it never
 * changes values, starts geometry, or resolves an imported resource. */
interface Cover {
  readonly key: string;
  readonly title: string;
  readonly preset: string;
  readonly presetValues: string;
  readonly url: string;
  readonly onDefaultBody?: true;
}

/** @param card - Installed metadata including the first preset's exact inputs.
 * @returns A stable top-level control fingerprint. Sorting keys avoids letting
 * different field orders inadvertently hide a current image. */
export function galleryPresetValues(card: Pick<Card, "presets">): string {
  return JSON.stringify(
    Object.entries(card.presets[0]?.values ?? {}).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
  );
}

/** @param value - Packaged capture metadata, not imported settings.
 * @param images - Build-time asset URL lookup by exact filename only.
 * @returns A closed fallback index. Ambiguous keys or paths are not guessed. */
export function parseDefaultCovers(value: unknown, images: Readonly<Record<string, string>>) {
  const index = new Map<string, Cover>();
  const duplicates = new Set<string>();
  if (
    !value ||
    typeof value !== "object" ||
    !("format" in value) ||
    value.format !== 1 ||
    !("kind" in value) ||
    value.kind !== "cpu-gallery-cover" ||
    !("cards" in value) ||
    !Array.isArray(value.cards) ||
    value.cards.length > 512
  )
    return index;
  for (const raw of value.cards as readonly unknown[]) {
    if (
      !raw ||
      typeof raw !== "object" ||
      !("key" in raw) ||
      typeof raw.key !== "string" ||
      !/^[a-z0-9-]+\/[a-z0-9-]+$/u.test(raw.key) ||
      !("title" in raw) ||
      typeof raw.title !== "string" ||
      !("preset" in raw) ||
      typeof raw.preset !== "string" ||
      !("presetValues" in raw) ||
      typeof raw.presetValues !== "string" ||
      !("image" in raw) ||
      typeof raw.image !== "string" ||
      !/^[a-z0-9-]+\.png$/u.test(raw.image) ||
      !Object.hasOwn(images, raw.image)
    )
      continue;
    if (index.has(raw.key) || duplicates.has(raw.key)) {
      index.delete(raw.key);
      duplicates.add(raw.key);
      continue;
    }
    const url = images[raw.image];
    if (url)
      index.set(raw.key, {
        key: raw.key,
        title: raw.title,
        preset: raw.preset,
        presetValues: raw.presetValues,
        url,
        ...("body" in raw && typeof raw.body === "string" ? { onDefaultBody: true as const } : {}),
      });
  }
  return index;
}

/** @param card - Current installed asset. @param known - Checked packaged rows.
 * @returns No cover when the packaged first preset no longer matches. */
export function resolveDefaultCover(card: PresetCard, known: ReadonlyMap<string, Cover>) {
  const cover = card.heavy && known.get(card.key);
  if (
    !cover ||
    card.name !== cover.title ||
    (card.presets[0]?.name ?? "") !== cover.preset ||
    galleryPresetValues(card) !== cover.presetValues
  )
    return;
  return cover;
}

const data = import.meta.glob<unknown>("./default-previews/manifest.json", {
  eager: true,
  import: "default",
});
const urls = import.meta.glob<string>("./default-previews/*.png", {
  eager: true,
  import: "default",
  query: "?url&no-inline",
});
const covers = parseDefaultCovers(
  data["./default-previews/manifest.json"],
  Object.fromEntries(
    Object.entries(urls).map(([path, url]) => [path.slice("./default-previews/".length), url]),
  ),
);

/** @param card - Exact installed manual card. @returns Only an existing cover. */
export const defaultCover = (card: PresetCard) => resolveDefaultCover(card, covers);
