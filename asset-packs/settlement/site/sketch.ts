import type { SketchRoadside } from "./roadside";
import type { ZoneField } from "./zone-fields";
import type { FrontageZone } from "./regions/contracts";
import type {
  SiteFeature,
  FeatureConstraint,
  Cell,
  SiteForm,
  SiteFacing,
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
  readonly facing?: SiteFacing;
  readonly style?: SiteStyle;
  readonly floors?: number;
  /** Every occupied cell must satisfy every named polygon, in addition to any rectangle.
   * A nested scope is an intersection, not a replacement of the outer obligation. */
  readonly zones?: readonly string[];
  readonly region?: readonly [number, number, number, number];
}
/** A required direction on an authored road. Indices address the original
 * ordered vertices, not a generated station, waypoint ID or global cell. */
export interface SketchPassage {
  /** Local name of the road shape, before qualification as course.<id>. */
  readonly course: string;
  /** First vertex to visit, inclusive and zero based. */
  readonly first: number;
  /** Last vertex to visit. Smaller indices request the reverse direction. */
  readonly last: number;
}
/** Service identity is directed. The stock interface supplies any required working
 * distance and orientation. A service binding carries no user-defined radius. */
export type SketchLink =
  | (SiteLink & { readonly along?: SketchPassage })
  | {
      readonly kind: "servedBy";
      readonly from: string;
      readonly to: string;
      readonly distance?: never;
      readonly via?: never;
      readonly terminals?: never;
      readonly along?: never;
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
  /** Optional live channel defaults, never a replacement for point paint. */
  readonly zoneFields?: readonly ZoneField[];
  readonly courses?: readonly SketchCourse[];
  /** Optional authoring shorthand for hard roadside bands in the local survey. */
  readonly roadside?: readonly SketchRoadside[];
  readonly samples: readonly SiteSample[];
  readonly items: readonly SketchItem[];
  readonly links: readonly SketchLink[];
}

/** @param sketch - Original goals, not expanded worker or planner data.
 * @returns The sole directed connection and its required road, if any.
 * Field input and direct TypeScript authors share these structural preconditions.
 * They are necessary, not physical proof: the host still inspects the exact typed
 * source, measures both emitted streams and walks between the real entrances. */
export function sketchPassage(sketch: SiteSketch) {
  const index = sketch.links.findIndex((row) => row.along !== undefined);
  const link = sketch.links[index];
  if (!link) return;
  const { from, to, along, via } = link;
  if (sketch.size > 32)
    throw RangeError("An exact road journey needs a survey at most 32 cells wide.");
  if (!along || link.kind !== "connect" || link.distance !== 1 || from === to)
    throw RangeError("Follow a road between two distinct roles on a walkable route.");
  for (const [i, row] of sketch.links.entries()) {
    if (i === index) continue;
    if (row.along !== undefined)
      throw RangeError("Only one exact road journey is supported per survey.");
    if (row.from === from && row.to === to && row.kind === "connect")
      throw RangeError("Choose one directed walk for the exact road journey.");
  }
  for (const id of [from, to]) {
    const item = sketch.items.find((entry) => entry.id === id);
    if (!item || item.amount || item.density || item.include?.length || item.coverage)
      throw RangeError(
        "Choose individual roles, not population goals, for the exact road journey.",
      );
  }
  if (via !== undefined && !sketch.decks?.some((d) => d.id === via))
    throw RangeError("Name the distinct deck on this road, not the shared river crossing.");
  const { course, first, last } = along;
  const road = sketch.courses?.find((c) => c.id === course && c.layer === "road");
  if (!road) throw RangeError("Choose an existing road course.");
  if (
    first === last ||
    ![first, last].every((i) => Number.isInteger(i) && i >= 0 && i < road.vertices.length)
  )
    throw RangeError("Choose two different vertices of the selected road in travel order.");
  return { from, to, course, first, last };
}
