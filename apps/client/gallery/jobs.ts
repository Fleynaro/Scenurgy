import type { BodyResponse } from "./range/balance";
import type { FractureDelta, FractureHit } from "@scenurgy/asset-runtime";
import type { Vec3 } from "@scenurgy/contracts";
import type { TraceCarrier } from "@scenurgy/telemetry";
import type {
  AssetRig,
  MotionRequest,
  MotionFrame,
  GalleryModel,
  GalleryMesh,
  GalleryTextureQuality,
  GalleryGeometryQuality, GallerySpatialPlan, GameCellLod,
} from "@scenurgy/asset-sdk";
import type { WardrobeReceipt } from "./retained-wardrobe";
import type { Look } from "./wardrobe";
import type { Catalog, Summary } from "./catalog";

/** A damage build may append concealed layers, but cannot reinterpret
 * a loaded mesh index as an unrelated surface. */
export interface StockDraw {
  readonly part: string;
  readonly material: string;
  readonly coordinates: number;
  readonly indices: number;
}

/** These representation choices do not change the saved builder recipe. */
export interface GalleryRenderRequest {
  readonly textureQuality?: GalleryTextureQuality;
  readonly geometryQuality?: GalleryGeometryQuality;
}

/** One worker owns the callable pack catalog. UI jobs contain only keys and primitive values. */
export type Request =
  | ({ kind: "range.open"; prefix: readonly StockDraw[]; supported?: boolean } & Look & GalleryRenderRequest)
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
  | ({kind:"cell";cellId:string;lod:GameCellLod}&Look)
  | ({
      kind: "build";
      readonly streaming?: boolean;
      readonly projection?: "source";
    } & Look & GalleryRenderRequest)
  | { kind: "cover" | "spin"; key: string };
export type Task = Request & { token: number; trace?: TraceCarrier };
export type Output =
  | { kind: "range.open"; epoch: number; scale: number; extra: readonly GalleryMesh[] }
  | { kind: "range.pick"; hit: FractureHit | undefined }
  | {
      kind: "range.impact" | "range.deform";
      delta: FractureDelta;
      response: BodyResponse | undefined;
    }
  | { kind: "range.close" }
  | { kind: "motion"; frames: readonly MotionFrame[] }
  | { kind: "catalog"; catalog: Catalog }
  | {kind:"cell";model:GalleryModel;buildMs:number}
  | { kind: "build"; model: GalleryModel; summary: Summary; fitting?: WardrobeReceipt;spatialPlan?:GallerySpatialPlan }
  | { kind: "cover" | "spin"; image: Blob }
  | { kind: "error"; error: string };
export type Result = Output & { token: number };
/** Frame grid stays small enough for mobile decoders. Only the active pointer needs the strip. */
export const columns = 6,
  rows = 4,
  frames = columns * rows;
