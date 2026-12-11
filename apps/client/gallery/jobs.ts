import type { GalleryModel, GalleryValues } from "@scenurgy/asset-sdk";
import type { Catalog, Summary } from "./catalog";

/** One worker owns the callable pack catalog. UI jobs contain only keys and primitive values. */
export type Request =
  | { kind: "catalog" }
  | { kind: "build"; key: string; values: GalleryValues }
  | { kind: "cover" | "spin"; key: string };
export type Task = Request & { token: number };
export type Output =
  | { kind: "catalog"; catalog: Catalog }
  | { kind: "build"; model: GalleryModel; summary: Summary }
  | { kind: "cover" | "spin"; image: Blob }
  | { kind: "error"; error: string };
export type Result = Output & { token: number };
/** Frame grid stays small enough for mobile decoders. Only the active pointer needs the strip. */
export const columns = 6,
  rows = 4,
  frames = columns * rows;
