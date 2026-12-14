import type { AssetConstruction, GalleryGeometryQuality, GeometryBatch } from "@scenurgy/asset-sdk";
import type { GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import type { Detail } from "./stock";

/** The only scalar payload shared by these rigid visual props. Each modeller
 * validates its own keys before this object can be resolved into a cut list. */
export type Controls = Readonly<Record<string, number | boolean>>;
export interface PropModel {
  readonly kind: string;
  readonly design: (p: Controls) => {
    describe(): AssetConstruction;
    build: (lod: Detail, signal?: AbortSignal, quality?: GalleryGeometryQuality) => GeometryBatch[];
  };
  readonly settings: (raw: unknown, fresh?: boolean) => Controls;
  readonly finishes: (p: Controls) => Record<string, GalleryFinish>;
}
