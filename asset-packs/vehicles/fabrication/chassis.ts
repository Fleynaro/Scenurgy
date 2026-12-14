import type { GalleryModel, MotionVec } from "@scenurgy/asset-sdk";

/** Post-build places, in asset-local metres (+Z forward). Each index addresses
 * a real piece of furniture, not an inferred seating capacity. */
export interface SeatPort {
  /** Stable semantic owner of the load-bearing cushion. */
  readonly part: string;
  /** Cushion top, just forward of the back, directly below the hip pivot. */
  readonly support: MotionVec;
  /** Footwell and headroom envelope in the same frame. */
  readonly floor: number;
  readonly ceiling: number;
  /** First obstacle ahead of the occupant's feet. */
  readonly toeStop: number;
  /** Only a driving position advertises hand-wheel contact. */
  readonly steering?: {
    /** Transform owner of the physical wheel in the installed manifest. */
    readonly part: string;
    /** Centre, radius and positive in-plane upright of the rotating ring. */
    readonly hub: MotionVec;
    readonly radius: number;
    readonly up: MotionVec;
    /** Signed wheel rotation at full right lock, in radians. */
    readonly lock: number;
  };
}

/** Portable physical datums. No world, renderer or game session state. */
export interface VehicleChassis {
  /** Support dimensions relative to the ground-centred asset origin. */
  readonly halfWidth: number;
  readonly halfLength: number;
  readonly height: number;
  /** Maximum front wheel angle from straight ahead, in radians. */
  readonly maxSteer: number;
  /** Opt-in collision skin. Bind by actual surface owners rather than
   * a material name or the coarse part on a packed draw. All listed
   * panels share one continuous rest space, including adjoining trim. */
  readonly deformation?: {
    readonly panels: readonly string[];
    /** Small laminated stock in panel-local metres. A decal, embossed
     * lettering and its backing must move as one even on dissimilar meshes. */
    readonly pads?: readonly { readonly centre: MotionVec; readonly half: MotionVec }[];
    /** Maximum accumulated displacement from rest in metres. */
    readonly maxDepth: number;
  };
  /** Actual suspension stations; hub height at rest equals rolling radius. */
  readonly wheels: readonly {
    readonly station: string;
    readonly x: number;
    readonly z: number;
    readonly radius: number;
    readonly stroke: number;
    /** Parts on the hub side of a bent carrier. Signed radians around
     * chassis +Z at full station damage; no axle names inferred by a host. */
    readonly camber?: { readonly parts: readonly string[]; readonly radians: number };
  }[];
  /** No seat is implied by exterior glass or by a nominal passenger count. */
  readonly seats: readonly SeatPort[];
}

/** @param model - Trusted provider output, possibly passed through a worker.
 * @returns Installed chassis only. A visual-only asset cannot start a drive. */
export function vehicleChassis(model: GalleryModel): VehicleChassis | undefined {
  const fitted: GalleryModel & { readonly chassis?: VehicleChassis } = model;
  return fitted.chassis;
}
