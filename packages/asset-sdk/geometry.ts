import type { AssetRig, AssetSkin } from "./rig";
import type { LocalId } from "@scenurgy/contracts";

/** Index range binding emitted triangles to a stable construction material slot. */
export interface SurfaceRange {
  /** Index offset in this draw batch. Always aligned to the first index of a triangle. */ readonly firstIndex: number;
  /** Number of indices covered. Ranges partition the batch exactly once. */ readonly indexCount: number;
  /** Stable slot key from the prepared construction. */ readonly slot: LocalId;
}

/** Optional UVs or an explicit continuous mapping with a physical scale. */
export type SurfaceMapping =
  | { readonly kind: "uv0"; /** Packed UV pairs, one per vertex. */ readonly uv: Float32Array }
  | {
      readonly kind: "triplanar";
      /** Metres per unit of the mapped material. */ readonly metresPerUnit: number;
    };

/** CPU-owned geometry in one asset-local frame. Runtime adapters may batch or instance it. */
export interface GeometryBatch {
  /** Optional bind weights and local deformation streams. */ readonly skin?: AssetSkin;
  /** Optional linear RGBA multipliers per vertex. */ readonly colors?: Float32Array;
  /** Stable ID also usable by mesh collider recipes. */ readonly id: LocalId;
  /** Packed XYZ tuples in right-handed metres. */ readonly positions: Float32Array;
  /** Packed unit XYZ directions. */ readonly normals: Float32Array;
  /** Counterclockwise indexed front faces viewed from the exterior. */ readonly indices:
    | Uint16Array
    | Uint32Array;
  /** Declared texture coordinate convention. */ readonly mapping: SurfaceMapping;
  /** Exact semantic/material partition in index order. */ readonly surfaces: readonly SurfaceRange[];
}

/** Demand-specific output. Buffers transfer to the caller and are not durable World values. */
export interface BuiltAsset {
  /** Optional instance capabilities shared across all draws. */ readonly rig?: AssetRig;
  /** Exact output schema version. */ readonly schemaVersion: 1;
  /** Prepared recipe digest this materialization realizes. */ readonly recipe: string;
  /** One of the prepared provider-authored levels. */ readonly level: number;
  /** Resident CPU geometry for the requested level. */ readonly geometry: readonly GeometryBatch[];
}
