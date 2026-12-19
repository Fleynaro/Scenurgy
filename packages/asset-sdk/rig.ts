/** Bind space is the same right-handed metre space as the geometry. The
 * local bind matrix translates by child.at - parent.at with no rotation. */
export interface RigJoint {
  /** Stable channel for equipment and motion binding across detail levels. */ readonly id: string;
  /** Earlier joint index or −1 for a root. */ readonly parent: number;
  /** Absolute centre of rotation in the undeformed asset. */ readonly at: readonly [
    number,
    number,
    number,
  ];
}

/** By default uniform samples include both endpoints. Interpolate rotations on the
 * shortest quaternion arc and translations linearly in parent space. */
export interface JointTrack {
  /** Index into the same build's skeleton. */ readonly joint: number;
  /** Unit XYZW deltas from the bind orientation. */ readonly rotations: Float32Array;
  /** Optional nonuniform seconds, one per rotation. No re-timing or resampling. */
  readonly rotationTimes?: Float32Array;
  /** Optional nonuniform seconds for independent translation samples. */
  readonly translationTimes?: Float32Array;
  /** Optional XYZ offsets in metres from local bind; one per rotation unless keyed separately. */ readonly translations?: Float32Array;
}

/** One authored expression on the same normalized clock as a motion clip.
 * Missing channels are neutral at each knot. Plain numbers keep small viseme
 * sequences transferable without allocating a dense grid for 51 channels. */
export interface FaceKnot {
  readonly phase: number;
  readonly values: Readonly<Record<string, number>>;
}
/** A repeatable movement. Untracked joints keep their bind transform. */
export interface MotionClip {
  /** Stable selection across equivalent representations. */ readonly id: string;
  /** Inspector label. */ readonly label: string;
  /** Seconds per cycle at normal speed. */ readonly duration: number;
  /** Optional, sparse facial keyframes spanning phases 0 to 1. */ readonly faceKeys?: readonly FaceKnot[];
  /** At most one track per joint. */ readonly tracks: readonly JointTrack[];
}

/** A sparse named mix in the channel namespace, omitted values default to zero. */
export interface RigExpression {
  /** Display name, independent of wire channel names. */ readonly label: string;
  /** Normalized additive influences in [0,1]. */ readonly values: Readonly<Record<string, number>>;
}

/** Ephemeral, structured-cloneable capabilities. Playback time and current
 * coefficients belong to each live instance, never to the immutable recipe. */
export interface AssetRig {
  /** Standing height in metres for normalized paths on proportioned rigs. */ readonly stature?: number;
  /** Shared skeleton for all body and equipment draws. */ readonly joints: readonly RigJoint[];
  /** Available movement library. */ readonly clips: readonly MotionClip[];
  /** Optional local identifier for the coefficient convention. */ readonly channelSet?: string;
  /** Stable control order even if this LOD omits fine surfaces. */ readonly channels: readonly string[];
  /** Optional shortcuts supplied by the provider, independent of motion. */ readonly expressions: readonly RigExpression[];
  /** Optional additive head steering. A camera target alone does not license
   * moving any joint, and no rig or joint name implies this capability. */
  readonly attention?: {
    /** Stable non-root joint ID. Indices may differ between detail levels. */ readonly joint: string;
    /** Maximum local turn in either direction about +Y, radians. */ readonly yaw: number;
    /** Maximum local upward/downward pitch about −X, radians. */ readonly pitch: number;
  };
  /** Detail inspection target in asset coordinates. */ readonly focus: {
    /** Optional joint index carrying the target through a pose. Omit for a fixed asset point. */ readonly joint?: number;
    /** Bind-space centre, metres. */ readonly at: readonly [number, number, number];
    /** Camera inspection radius, metres. */ readonly radius: number;
  };
}

/** Displacements are applied before skeletal skinning. Sparse storage avoids
 * a dense copy of the entire body for each local facial action. */
export interface VertexMorph {
  /** A declared rig channel. */ readonly channel: string;
  /** Optional second channel. The product drives a pair-specific corrective delta. */ readonly modulator?: string;
  /** Strictly increasing indices local to this batch. */ readonly vertices: Uint32Array;
  /** Additive metre offsets in XYZ order. */ readonly deltas: Float32Array;
}

/** GPU-ready four-influence skin. Zero-weight lanes also carry valid indices
 * because a vertex shader may read them before multiplying by the weight. */
export interface AssetSkin {
  /** Four exact integer bone indices per vertex. */ readonly indices: Float32Array;
  /** Nonnegative linear weights summing to one. */ readonly weights: Float32Array;
  /** At most one entry per channel and optional modulator pair. */ readonly morphs: readonly VertexMorph[];
}
