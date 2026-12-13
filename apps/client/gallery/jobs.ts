import type { FractureDelta, FractureHit } from "@scenurgy/asset-runtime";
import type { Vec3 } from "@scenurgy/contracts";
import type { TraceCarrier } from "@scenurgy/telemetry";
import type { AssetRig, MotionRequest, MotionFrame, GalleryModel } from "@scenurgy/asset-sdk";
import type { Look } from "./wardrobe";
import type { Catalog, Summary } from "./catalog";

/** One worker owns the callable pack catalog. UI jobs contain only keys and primitive values. */
export type Request =
  | ({ kind: "range.open" } & Look)
  | { kind: "range.pick"; epoch: number; origin: Vec3; direction: Vec3 }
  | { kind: "range.impact"; epoch: number; intensity: number; radiusScale: number }
  | { kind: "range.deform"; epoch: number; intensity: number; areaScale: number }
  | { kind: "range.close"; epoch: number }
  | {
      kind: "motion";
      provider: string;
      version: string;
      rig: AssetRig;
      request: MotionRequest;
      count: number;
    }
  | { kind: "catalog" }
  | ({ kind: "build" } & Look)
  | { kind: "cover" | "spin"; key: string };
export type Task = Request & { token: number; trace?: TraceCarrier };
export type Output =
  | { kind: "range.open"; epoch: number; scale: number }
  | { kind: "range.pick"; hit: FractureHit | undefined }
  | { kind: "range.impact" | "range.deform"; delta: FractureDelta }
  | { kind: "range.close" }
  | { kind: "motion"; frames: readonly MotionFrame[] }
  | { kind: "catalog"; catalog: Catalog }
  | { kind: "build"; model: GalleryModel; summary: Summary }
  | { kind: "cover" | "spin"; image: Blob }
  | { kind: "error"; error: string };
export type Result = Output & { token: number };
/** Frame grid stays small enough for mobile decoders. Only the active pointer needs the strip. */
export const columns = 6,
  rows = 4,
  frames = columns * rows;
