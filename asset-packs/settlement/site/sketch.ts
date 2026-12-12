import type { FrontageZone } from "./regions/contracts";
import type {
  SiteFeature,
  FeatureConstraint,
  Cell,
  SiteForm,
  SiteLink,
  SiteSample,
  SiteStyle,
} from "./model";

/** Minimum service offered by stock. The choice of a physical implementation is deferred. */
export type SiteGoal =
  | "shelter"
  | "trade"
  | "rest"
  | "work"
  | "gather"
  | "landing"
  | "storage"
  | "sleep"
  | "light"
  | "shade"
  | "waterSource"
  | "explore"
  | "moor";
/** Existing sketches use short names for built-in services. Other packages own qualified
 * activity operation IDs and catalog type IDs, both resolved against the admitted lock. */
export type SketchUse = SiteGoal | `${string}:${string}`;
/** An authoring layer, not a second spatial model. The compiler converts grid corners
 * to a named region in the common metre frame; implicit closure preserves the winding. */
export interface SketchZone {
  /** User-owned name, independent of the order in which drawing layers appear. */
  readonly id: string;
  /** X/Z grid intersections, including the far edge of the survey. */
  readonly vertices: readonly Cell[];
}
/** A coverage obligation along a centreline, not a suggestion for procedural hydrology. */
export interface SketchCourse {
  readonly id: string;
  /** Only the installed course operation's binary layers are meaningful here. */
  readonly layer: "water" | "road" | "clear" | "exclude";
  /** Ordered X/Z cell indices. Each vertex lies at the centre of that cell. */
  readonly vertices: readonly Cell[];
}

export interface SketchItem {
  readonly id: string;
  readonly form: SiteForm | SiteGoal | `${string}:${string}`;
  /** Additional activities on this same identity, each retained as a hard predicate. */
  readonly uses?: readonly SketchUse[];
  /** Positive inclusive population size or instances per hectare. */
  readonly amount?: readonly [number, number];
  readonly density?: readonly [number, number];
  /** Fraction of parcel cells reserved for this population. */
  readonly coverage?: readonly [number, number];
  /** Declared identities counted within this population. */
  readonly include?: readonly string[];
  readonly terrain?: readonly FeatureConstraint[];
  readonly pin?: Cell;
  readonly style?: SiteStyle;
  readonly floors?: number;
  /** Every occupied cell must satisfy every named polygon, in addition to any rectangle.
   * A nested scope is an intersection, not a replacement of the outer obligation. */
  readonly zones?: readonly string[];
  readonly region?: readonly [number, number, number, number];
}
/** Service identity is directed. The stock interface supplies any required working
 * distance and orientation. A service binding carries no user-defined radius. */
export type SketchLink =
  | SiteLink
  | {
      readonly kind: "servedBy";
      readonly from: string;
      readonly to: string;
      readonly distance?: never;
      readonly via?: never;
    };
/** Form state only. The gateway receives public roles, geometry and typed predicates. */
export interface SketchFeature extends SiteFeature {
  /** Named polygon intersections; the generator still chooses all terrain stations. */
  readonly zones?: readonly string[];
  /** Whether the through-river needs a transverse pedestrian bridge in this region. */
  readonly crossing?: true;
}
/** A new deck has its own territory; its name does not alias a river's
 * historical shared crossing. Each declared polygon applies simultaneously. */
export interface SketchCrossing {
  readonly id: string;
  readonly river: string;
  readonly zones: readonly string[];
}
export interface SiteSketch {
  readonly decks?: readonly SketchCrossing[];
  /** Independent street-facing premises in signed station rectangles. */
  readonly frontages?: readonly FrontageZone[];
  readonly size: number;
  readonly cellSize: number;
  readonly style: SiteStyle;
  readonly relief: number;
  readonly vegetation: number;
  readonly rivers: number;
  readonly lakes: number;
  readonly features?: readonly SketchFeature[];
  readonly limits?: readonly { readonly form: SketchItem["form"]; readonly max: number }[];
  /** Optional vector shapes coexist with sparse samples; neither silently erases the other. */
  readonly zones?: readonly SketchZone[];
  readonly courses?: readonly SketchCourse[];
  readonly samples: readonly SiteSample[];
  readonly items: readonly SketchItem[];
  readonly links: readonly SketchLink[];
}
