import type { Lod } from "@scenurgy/generation-pack";
import { isViewingQuality, type ViewingQuality } from "../../gallery/rendering/quality";
import { checkedLighting, type LightingOptions } from "./lighting";
import type { FrameData } from "../../generation/gateway";
import type { WindowLease } from "../../generation/residency";

export const resolutionModes = ["auto", "100", "84", "70", "56"] as const;
export type ResolutionMode = (typeof resolutionModes)[number];
export const distances = [0, 3, 5] as const;
export type DrawDistance = (typeof distances)[number];
export const times = [
  { label: "Morning", hour: 5.5 },
  { label: "Day", hour: 12 },
  { label: "Evening", hour: 19 },
  { label: "Night", hour: 0 },
] as const;
export const drawDistanceKey = "scenurgy.games.draw-distance.v1";

export function savedDrawDistance(): DrawDistance {
  try {
    const saved = globalThis.localStorage.getItem(drawDistanceKey);
    return distances.find((option) => String(option) === saved) ?? 3;
  } catch {
    return 3;
  }
}
export function saveDrawDistance(value: DrawDistance): void {
  try {
    globalThis.localStorage.setItem(drawDistanceKey, String(value));
  } catch {
    // The active selection still works in environments with blocked storage.
  }
}
export interface DriveGraphics {
  readonly lod: Lod;
  readonly horizon?: DrawDistance;
  readonly hour?: number;
  readonly lighting?: LightingOptions;
  readonly materials: ViewingQuality;
  readonly resolution: ResolutionMode;
}
export type DisplayOptions = Omit<DriveGraphics, "lod" | "horizon" | "hour">;
export interface DriveDisplay {
  current(): DisplayOptions;
  prepareSky?(next: FrameData): void;
  cancelSky?(): void;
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
  const { lod, materials, resolution, horizon, hour } = value;
  if (
    ![0, 1, 2].includes(lod) ||
    !isViewingQuality(materials) ||
    !resolutionModes.includes(resolution) ||
    (horizon !== undefined && !distances.includes(horizon)) ||
    (hour !== undefined && (!Number.isFinite(hour) || hour < 0 || hour >= 24))
  )
    throw RangeError("Unknown driving graphics option.");
  return {
    lod, materials, resolution,
    ...(horizon === undefined ? {} : { horizon }),
    ...(hour === undefined ? {} : { hour }),
    lighting: checkedLighting(value.lighting),
  };
}
