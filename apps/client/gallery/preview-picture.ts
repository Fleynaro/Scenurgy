import { priorPackKey, type Card } from "./catalog";
import { defaultCover } from "./default-preview-catalog";
import type { Output } from "./jobs";
import { columns, frames, rows } from "./jobs";

/** Already-rendered image data. A sheet is used only as a cropped first-preset tile. */
export interface PreviewPicture {
  readonly url: string;
  readonly tile?: NonNullable<Exclude<Card["previewImage"], string | undefined>>["tile"];
  readonly cpuDefault?: true;
  readonly onDefaultBody?: true;
}

export type PreviewJob = { readonly kind: "cover" | "spin"; readonly key: string };
export interface PreviewImages {
  readImage(job: PreviewJob): Blob | undefined;
  request(job: PreviewJob, receive: (reply: Output) => void): () => void;
}

/** @param item - Only trusted, installed builder metadata. No descriptor comes
 * from imported settings or a prompt. @returns An existing image, never a job. */
export function authoredPicture(
  item: Pick<Card, "previewImage" | "presetSheet" | "presets">,
): PreviewPicture | undefined {
  const supplied = item.previewImage;
  if (typeof supplied === "string" && supplied) return { url: supplied };
  if (typeof supplied === "object" && supplied.url && validTile(supplied.tile)) return supplied;
  const sheet = item.presetSheet;
  if (
    !sheet?.url ||
    !Number.isInteger(sheet.columns) ||
    sheet.columns < 1 ||
    !(Number.isFinite(sheet.aspect) && sheet.aspect > 0) ||
    !item.presets.length
  )
    return;
  return {
    url: sheet.url,
    tile: {
      columns: sheet.columns,
      rows: Math.ceil(item.presets.length / sheet.columns),
      index: 0,
      aspect: sheet.aspect,
    },
  };
}

/** @param item - Installed builder metadata and, for offline stills, its
 * exact current identity. @returns A packaged still without invoking a job. */
export function packagedPicture(
  item: Pick<Card, "previewImage" | "presetSheet" | "presets"> &
    Partial<Pick<Card, "key" | "name" | "heavy" | "id" | "pack" | "previousKeys">>,
): PreviewPicture | undefined {
  const supplied = authoredPicture(item);
  if (supplied || !item.key || !item.name || !item.heavy) return supplied;
  // Before retirement this same first preset may have had a generated
  // still. Only a verified, unclaimed alias can recover that exact picture.
  const previous = item.pack && item.id && priorPackKey({ pack: item.pack, id: item.id });
  const card = { key: item.key, name: item.name, heavy: item.heavy, presets: item.presets };
  const cover =
    defaultCover(card) ??
    (previous && item.previousKeys?.includes(previous)
      ? defaultCover({ ...card, key: previous })
      : undefined);
  if (!cover) return undefined;
  return {
    url: cover.url,
    cpuDefault: true,
    ...(cover.onDefaultBody ? { onDefaultBody: true as const } : {}),
  };
}

/** @param tile - Trusted atlas metadata still must select a real cell. */
function validTile(tile: NonNullable<PreviewPicture["tile"]>): boolean {
  return (
    Number.isSafeInteger(tile.columns) &&
    tile.columns > 0 &&
    Number.isSafeInteger(tile.rows) &&
    tile.rows > 0 &&
    Number.isSafeInteger(tile.columns * tile.rows) &&
    Number.isSafeInteger(tile.index) &&
    tile.index >= 0 &&
    tile.index < tile.columns * tile.rows &&
    Number.isFinite(tile.aspect) &&
    tile.aspect > 0
  );
}

/** @param source - Current visit. @param job - Stable model and image kind.
 * @param mayBuild - Explicit action, or a cheap cover already visible in the grid.
 * @param receive - Image reply for this consumer. @returns Its release callback.
 * A passive read cannot queue work even if previously cached data have been evicted. */
export function readPreviewImage(
  source: PreviewImages,
  job: PreviewJob,
  mayBuild: boolean,
  receive: (reply: Output) => void,
): () => void {
  const image = source.readImage(job);
  if (image) receive({ kind: job.kind, image });
  else if (mayBuild) return source.request(job, receive);
  return () => {};
}

/** @param heavy - Registered manual-only build. @param ready - A real generated
 * cover is already available. @returns Whether to offer the separate turntable build.
 * Enlarging a preview itself never asks for an atlas. */
export const mayOrbit = (heavy: boolean | undefined, ready: boolean) => !heavy && ready;

/** @param x - Horizontal offset within the modal. @param width - Real viewport width.
 * @param pointer - Pointer type. @param reduced - Current motion preference.
 * @returns One stable azimuth sample or no pointer motion. Touch and keyboard can
 * still choose angles explicitly with the range control. */
export function pointerAngle(
  x: number,
  width: number,
  pointer: string,
  reduced: boolean,
): number | undefined {
  if (
    pointer !== "mouse" ||
    reduced ||
    !Number.isFinite(x) ||
    !Number.isFinite(width) ||
    width <= 0
  )
    return;
  return Math.max(0, Math.min(frames - 1, Math.floor((x * frames) / width)));
}

export function orbitPosition(index: number) {
  return (
    String(((index % columns) * 100) / (columns - 1)) +
    "% " +
    String((Math.floor(index / columns) * 100) / (rows - 1)) +
    "%"
  );
}
