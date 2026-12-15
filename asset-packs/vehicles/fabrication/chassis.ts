import type { GalleryModel, MotionVec } from "@scenurgy/asset-sdk";

/** Post-build places, in asset-local metres (+Z forward). Each index addresses
 * a real piece of furniture, not an inferred seating capacity. */
export interface SeatPort {
  /** Exact side door control on the same physical side, if directly accessible. */
  readonly entryDoor?: string;
  /** Stable semantic owner of the load-bearing cushion. */
  readonly part: string;
  /** Cushion top, just forward of the back, directly below the hip pivot. */
  readonly support: MotionVec;
  /** Footwell and headroom envelope in the same frame. */
  readonly floor: number;
  readonly ceiling: number;
  /** First obstacle ahead of the occupant's feet. */
  readonly toeStop: number;
  /** A straddled cushion has no footwell. The opposed peg and grip are
   * mirrored in the saddle's sagittal plane, never in the sidecar's. */
  readonly straddle?: {
    /** Uniform assembly scale, also applied to the occupant. */
    readonly scale: number;
    /** Top of +X foot support, in the same basis as the cushion. */
    readonly peg: MotionVec;
    /** Present for the operator only; the rear passenger has fixed pegs. */
    readonly handlebar?: {
      /** Centre of the +X grip and pivot on the steering stem, in metres. */
      readonly grip: MotionVec;
      readonly pivot: MotionVec;
      /** Unit rake axis and mechanical travel to the +X stop, in radians. */
      readonly axis: MotionVec;
      readonly lock: number;
    };
  };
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
  /** Explicit large rigid vehicle opt-in. Does not relax ordinary road limits. */
  readonly profile?: "oversized";
  /** Parked-only walkway. Eye stations run from the deployed boarding
   * platform through a real aperture to the forward observation point. */
  readonly passage?: { readonly door: string; readonly eyes: readonly MotionVec[] };
  /** Support dimensions relative to the ground-centred asset origin. */
  readonly halfWidth: number;
  readonly halfLength: number;
  readonly height: number;
  /** Optional pedestrian bearing stock, in chassis metres. Each horizontal
   * slab spans [rear,front] along Z, ±halfWidth on X, from the origin to
   * its top. Separate from the outer contact shape used by road traffic. */
  readonly walkDecks?: readonly {
    readonly rear: number;
    readonly front: number;
    readonly halfWidth: number;
    readonly top: number;
  }[];
  /** Maximum front wheel angle from straight ahead, in radians. */
  readonly maxSteer: number;
  /** Present only on two-wheel inline rigs. Positive lean limit in radians. */
  readonly balance?: { readonly maxLean: number };
  /** Native handling calibration in kg, m/s and m/s². Never infer it from LOD. */
  readonly handling?: {
    readonly massKg: number;
    readonly acceleration: number;
    readonly braking: number;
    readonly maxSpeed: number;
    readonly reverseSpeed: number;
    readonly grip?: number;
  };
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
    /** Plastic response gain relative to the contact's suggested stroke. */
    readonly crushScale?: number;
    /** Installed mechanical leaves, not names for the host to interpret.
     * The latch receiver sits on the impact hull, not the visible garnish.
     * A stroke is a signed fraction of the actual opening arc in radians. */
    readonly closures?: readonly {
      readonly parts: readonly string[];
      readonly pivot: MotionVec;
      readonly axis: MotionVec;
      readonly radians: number;
      /** Unit outward hit direction, centre and half extents in metres. */
      readonly outward: MotionVec;
      readonly centre: MotionVec;
      readonly half: MotionVec;
      /** Release threshold in normalised contact work. A sheet may buckle
       * along its length; a glazed leaf can instead move as a rigid unit. */
      readonly yield: number;
      readonly fold: number;
      /** Free-edge landmark and panel indentation fraction. */
      readonly latch: MotionVec;
      readonly compliance: number;
      /** Lower edge of a reinforced waist rail and its rigid upper edge, in chassis Y. */
      readonly belt?: readonly [from: number, to: number];
    }[];
  };
  /** Actual suspension stations; hub height at rest equals rolling radius. */
  readonly wheels: readonly {
    readonly station: string;
    readonly x: number;
    readonly z: number;
    readonly radius: number;
    readonly stroke: number;
    /** Signed fraction of steering rack angle; absent retains the normal front axle. */
    readonly steer?: number;
    /** Propulsion allocation, independent of steering and braking. Set every
     * share and sum to one, or omit all to preserve equal effort. */
    readonly driveShare?: number;
    /** Parts on the hub side of a bent carrier. Signed radians around
     * chassis +Z at full station damage; no axle names inferred by a host. */
    readonly camber?: { readonly parts: readonly string[]; readonly radians: number };
  }[];
  /** Localised surface failure. Owner IDs select occurrences, never a
   * material-wide visibility or emission switch. All coordinates are
   * local metres. A dose of one represents one severe direct impact. */
  readonly finishDamage?: {
    readonly paint: {
      readonly materials: readonly string[];
      readonly exposed: number;
      readonly yield: number;
    };
    readonly assemblies: readonly {
      readonly kind: "lamp" | "bumper";
      readonly parts: readonly string[];
      /** Optional continuous apron shared with the fixed sheet above.
       * Release complete tessellation rows below this builder datum. */
      readonly skirt?: { readonly part: string; readonly ceiling: number };
      /** Outward normal of the mounting face. */
      readonly outward: MotionVec;
      readonly yield: number;
      /** Emitting stock breaks away to expose a dark reflector bed. */
      readonly lenses?: readonly string[];
    }[];
  };
  /** No seat is implied by exterior glass or by a nominal passenger count. */
  readonly seats: readonly SeatPort[];
}

/** @param model - Trusted provider output, possibly passed through a worker.
 * @returns Installed chassis only. A visual-only asset cannot start a drive. */
export function vehicleChassis(model: GalleryModel): VehicleChassis | undefined {
  const fitted: GalleryModel & { readonly chassis?: VehicleChassis } = model;
  return fitted.chassis;
}
