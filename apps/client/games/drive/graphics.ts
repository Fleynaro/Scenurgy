import type { Lod } from "@scenurgy/generation-pack";
import { isViewingQuality, type ViewingQuality } from "../../gallery/rendering/quality";
import type { WindowLease } from "../../generation/residency";

export const resolutionModes = ["auto", "100", "84", "70", "56"] as const;
export type ResolutionMode = (typeof resolutionModes)[number];
export interface DriveGraphics {
  readonly lod: Lod;
  readonly materials: ViewingQuality;
  readonly resolution: ResolutionMode;
}
export type DisplayOptions = Omit<DriveGraphics, "lod">;
export interface DriveDisplay {
  current(): DisplayOptions;
  apply(next: DisplayOptions, lease: WindowLease): void;
}
export interface DriveGraphicsControls {
  getGraphics(): DriveGraphics;
  setGraphics(next: DriveGraphics, progress?: (text: string) => void): Promise<void>;
}

/** @param value - A pause-menu change. Performance options never flow into
 * the saved scene or the planning context. Snapshot scalar values before
 * any asynchronous work, so a caller cannot mutate a staged selection. */
export function checkedGraphics(value: DriveGraphics): DriveGraphics {
  const { lod, materials, resolution } = value;
  if (
    ![0, 1, 2].includes(lod) ||
    !isViewingQuality(materials) ||
    !resolutionModes.includes(resolution)
  )
    throw RangeError("Unknown driving graphics option.");
  return { lod, materials, resolution };
}
