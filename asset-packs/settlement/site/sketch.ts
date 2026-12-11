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
    };
/** Form state only. The gateway receives public roles, geometry and typed predicates. */
export interface SiteSketch {
  readonly size: number;
  readonly cellSize: number;
  readonly style: SiteStyle;
  readonly relief: number;
  readonly vegetation: number;
  readonly rivers: number;
  readonly lakes: number;
  readonly features?: readonly SiteFeature[];
  readonly limits?: readonly { readonly form: SketchItem["form"]; readonly max: number }[];
  readonly samples: readonly SiteSample[];
  readonly items: readonly SketchItem[];
  readonly links: readonly SketchLink[];
}
