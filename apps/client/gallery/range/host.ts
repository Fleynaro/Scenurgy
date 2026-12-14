import type { ArcRotateCamera } from "@babylonjs/core/Cameras/arcRotateCamera";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import type { StockDraw } from "../jobs";
import type { GalleryMesh } from "@scenurgy/asset-sdk";

/** Narrow lease on one already-lit inspection stage. The range never creates
 * a second Engine, replaces inspection data or owns a render loop. */
export interface FlightHost {
  readonly scene: Scene;
  readonly camera: ArcRotateCamera;
  readonly canvas: HTMLCanvasElement;
  readonly group: number;
  /** Measured independently of any optional inspection capabilities. */
  readonly span: number;
  /** A room's authored viewpoint may sit only centimetres from its wall. */
  readonly framedEye: boolean;
  /** Y-up receiver contact datum. Absent on a floating or interior stage. */
  readonly supportY?: number | undefined;
  /** @returns Layout of existing, ordered material batches. No model buffer copies. */
  prefix(): readonly StockDraw[];
  /** @param draws - Concealed layers built only when damage is enabled. */
  extend(draws: readonly GalleryMesh[]): void;
  /** @returns Foreground draws only, including concealed stock added on arm. */
  stock(): readonly Mesh[];
  /** @param index - Stable display order. Hide only modified original batches. */
  original(index: number): Mesh | undefined;
  /** @param mesh - Range-owned target. @param source - Current streams.
   * @param index - Reuse original material and texture when replacing a batch. */
  upload(mesh: Mesh, source: GalleryMesh, index?: number): void;
  /** Request a frame after interaction or a worker reply. */
  readonly wake: () => void;
  /** Reset to the authored whole-model view. */
  fit(): void;
}
export interface FlightLayer {
  /** @param seconds - Bounded visible time. @returns Whether another paint is needed. */
  tick(seconds: number): boolean;
  /** Restore every hidden batch and release worker and GPU ownership. */
  dispose(): void;
}
