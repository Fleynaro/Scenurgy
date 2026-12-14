import type { LocalId, QualifiedSymbol, Vec3 } from "@scenurgy/contracts";

/** Axis-aligned bounds in the asset's right-handed metre frame, with +Y up. */
export interface AssetBounds {
  /** Inclusive lower XYZ corner. */ readonly min: Vec3;
  /** Inclusive upper XYZ corner. */ readonly max: Vec3;
}

/** Static proper rotation and translation in a documented parent-local frame. */
export interface LocalPose {
  /** Parent-local origin in metres. */ readonly position: Vec3;
  /** Unit quaternion ordered as X, Y, Z, W. Scale is represented by construction parameters. */
  readonly rotation: readonly [number, number, number, number];
}

/** Stable semantic part whose identity survives LOD choices and damage updates. */
export interface AssetPart {
  /** Local part identity in the pinned construction recipe. */ readonly id: LocalId;
  /** Semantic catalog type of the part. */ readonly type: QualifiedSymbol;
  /** Parent part with its own reference pose. Omitted for a root part. */ readonly parent?: LocalId;
  /** Transform to the parent part, or to the asset frame for a root. */ readonly pose: LocalPose;
}

/** Basic optical response of an actual construction-bound surface. */
export type OpticalSurface =
  | { readonly kind: "opaque" }
  | {
      readonly kind: "transmissive";
      /** Transmitted fraction in [0, 1]. */ readonly transmittance: number;
    }
  | {
      readonly kind: "ignored";
      /** Approved non-occluding effect vocabulary. */ readonly reason: QualifiedSymbol;
    };

/** A stable appearance slot owned by a semantic construction part. */
export interface SurfaceSlot {
  /** Persistent slot ID used by material and appearance updates. */ readonly id: LocalId;
  /** Part whose exact geometry or approved LOD surface binds the slot. */ readonly part: LocalId;
  /** Physical substance, such as wood or glass. */ readonly substance: QualifiedSymbol;
  /** Resolved appearance/material recipe reference. */ readonly appearance: QualifiedSymbol;
  /** Optical behavior, independent of the presentation shader and collider. */ readonly optical: OpticalSurface;
}

/** Shared attachment pose and the versioned contract it implements. */
export interface AttachmentPort {
  /** Stable port key independent of tessellation. */ readonly id: LocalId;
  /** Owning part frame. */ readonly part: LocalId;
  /** Namespaced compatibility contract. */ readonly contract: QualifiedSymbol;
  /** Positive version of the named contract. */ readonly version: number;
  /** Part-local pose at the interface. Matching sides bind a common transform. */ readonly pose: LocalPose;
  /** Position matching tolerance in metres. */ readonly tolerance: number;
  /** Whether every emitted level must retain this gameplay interface. */ readonly required: boolean;
  /** Required free region expressed in the port frame when its contract requires clearance. */ readonly clearance?: AssetBounds;
}

/** A port whose construction declares a load-bearing or supported interface. */
export interface SupportPort extends AttachmentPort {
  /** The provider side of the support contract. */ readonly mode: "supports" | "requiresSupport";
  /** Maximum certified load, or minimum required load for a supported part, in newtons. */ readonly loadNewtons: number;
}

/** Bounds and dimensions describe geometry in metres, before any adapter scaling. */
export type PrimitiveShape =
  | { readonly kind: "box"; /** Full extent in XYZ. */ readonly size: Vec3 }
  | { readonly kind: "sphere"; /** Positive radius. */ readonly radius: number }
  | {
      readonly kind: "capsule";
      /** Cap radius. */ readonly radius: number;
      /** Distance between sphere centres along the part-local Y axis. */ readonly segmentLength: number;
    };

/** Construction-shaped contact proxy with explicit semantic ownership. */
export type ContactShape =
  | PrimitiveShape
  | {
      readonly kind: "mesh";
      /** Pinned geometry of the independent static collision representation. */ readonly digest: string;
    };

/** One local collider, trigger or explicit non-solid declaration. */
export type ColliderRecipe = {
  /** Stable collider identity within this construction. */ readonly id: LocalId;
  /** Part whose local frame and identity own this recipe. */ readonly part: LocalId;
} & (
  | {
      readonly response: "none";
      /** Non-solid reason in catalog terms. */ readonly reason: QualifiedSymbol;
    }
  | {
      readonly response: "solid" | "trigger";
      /** Part-local offset and rotation. */ readonly pose: LocalPose;
      /** Exact shape or provider-certified representation. */ readonly shape: ContactShape;
    }
);

/** Physics body properties expressed without Babylon or Havok objects. */
export type BodyRecipe =
  | { readonly kind: "static" }
  | { readonly kind: "kinematic" }
  | {
      readonly kind: "dynamic";
      /** Positive total mass in kilograms. */ readonly mass: number;
      /** Centre of mass in asset-local metres. */ readonly centre: Vec3;
    };

/** One stable fracture grouping produced by the pinned preparation algorithm. */
export interface FracturePiece {
  /** Piece identity in this recipe. */ readonly id: LocalId;
  /** Construction parts covered by the piece. */ readonly parts: readonly LocalId[];
  /** Positive mass in kilograms. */ readonly mass: number;
  /** World-facing supports inherited from this piece's construction. */ readonly supports: readonly LocalId[];
}

/** A single undirected fracture connection with its own identity and cap treatment. */
export interface FractureBond {
  /** Stable key for accumulated wear. */ readonly id: LocalId;
  /** Two distinct piece IDs. */ readonly pieces: readonly [LocalId, LocalId];
  /** Positive damage resistance in the common normalized damage contract. */ readonly resistance: number;
  /** Declared material slot for exposed cap surfaces. */ readonly cap: LocalId;
}

/** The runtime owns damage execution. The builder declares the allowed realization. */
export type FracturePolicy =
  | {
      readonly kind: "none";
      /** Classified reason for intentionally unbreakable construction. */ readonly reason: QualifiedSymbol;
    }
  | {
      readonly kind: "whole";
      /** Stable recipe content address for whole-object failure. */ readonly recipe: string;
    }
  | {
      readonly kind: "local";
      /** Stable address of the piece/bond preparation recipe. */ readonly recipe: string;
      /** Versioned construction-local pieces with semantic coverage. */ readonly pieces: readonly FracturePiece[];
      /** Deterministic joint graph; detailed detached surfaces may remain lazy. */ readonly bonds: readonly FractureBond[];
    };

/** Ordered provider-authored materialization level with bounded observable fidelity. */
export interface AssetLod {
  /** Zero is finest. Subsequent levels are strictly ordered. */ readonly level: number;
  /** Maximum estimated local geometric deviation in metres from the reference. */ readonly deviation: number;
  /** Upper bound for actual output triangle count. */ readonly maxTriangles: number;
  /** Upper bound for CPU-owned geometry buffer bytes. */ readonly maxBytes: number;
  /** Parts that retain exact pick identity at this level. */ readonly exactParts: readonly LocalId[];
  /** Ports preserved at this level. Required gameplay ports are validated separately. */ readonly ports: readonly LocalId[];
}

/** Durable preparation result shared by verification, build and eventual restore. */
export interface AssetConstruction {
  /** Exact descriptor contract version. */ readonly schemaVersion: 1;
  /** Conservative or exact local envelope that bounds all prepared output. */ readonly bounds: AssetBounds;
  /** Whether the prepared geometry attains the stated envelope on every axis. */ readonly accuracy:
    | "conservative"
    | "exact";
  /** Stable part hierarchy. */ readonly parts: readonly AssetPart[];
  /** Construction-bound slot definitions for present and prepared cut surfaces. */ readonly slots: readonly SurfaceSlot[];
  /** Ordinary attachment interfaces. */ readonly attachments: readonly AttachmentPort[];
  /** Load-bearing interfaces. */ readonly supports: readonly SupportPort[];
  /** Exact collision/trigger contract for this asset. */ readonly colliders: readonly ColliderRecipe[];
  /** Whole-asset mechanical recipe. */ readonly body: BodyRecipe;
  /** Explicit support level and recipe for destruction. */ readonly fracture: FracturePolicy;
  /** Validated provider-owned render levels, in finest-first order. */ readonly lods: readonly AssetLod[];
}
