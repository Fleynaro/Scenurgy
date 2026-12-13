import type { ArcRotateCamera } from "@babylonjs/core/Cameras/arcRotateCamera";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import type { GalleryMesh } from "@scenurgy/asset-sdk";

/** Narrow lease on one already-lit inspection stage. The range never creates
 * a second Engine, replaces inspection data or owns a render loop. */
export interface FlightHost {
  readonly scene: Scene;
  readonly camera: ArcRotateCamera;
  readonly canvas: HTMLCanvasElement;
  readonly group: number;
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
