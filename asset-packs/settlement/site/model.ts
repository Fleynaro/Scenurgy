import type {
  BlockStreets,
  DryFeeder,
  FrontageZone,
  StreetPlot,
  SignedAvenue,
} from "./regions/contracts";
import type { TributaryRun } from "./regions/tributary-grant";
import type { BoundedGraph } from "@scenurgy/contracts";
import type { CentreMask } from "./centres";
import type { SiteMeasuredDemand } from "./measured";
/** Deterministic cell coordinates (column, row) increasing along +X, +Z from the
 * minimum corner of the survey. The first cell is [0,0]. */
export type Cell = readonly [number, number];
/** A right-handed yaw in the survey frame, starting at +Z and turning towards +X. */
export type SiteTurn = 0 | 1 | 2 | 3;
export const siteCardinalTurns = Object.freeze({ south: 0, east: 1, north: 2, west: 3 } as const);
export type SiteFacing = keyof typeof siteCardinalTurns;
/** @param value - External scalar. @returns A known direction, never an inherited object key. */
export function isSiteFacing(value: unknown): value is SiteFacing {
  return typeof value === "string" && Object.hasOwn(siteCardinalTurns, value);
}

/** A normalized mix. 0 is traditional timber, 0.5 contemporary and 1 advanced.
 * Richness controls finish quality independently from architectural form. */
export interface SiteStyle {
  readonly period: number;
  readonly richness: number;
  readonly hue: number;
}

/** Registered shape families. Each supports parameter variation and independent use. */
export type SiteForm =
  | "house"
  | "hall"
  | "tower"
  | "stall"
  | "well"
  | "bench"
  | "lamp"
  | "pad"
  | "tree"
  | "rock"
  | "table"
  | "seat"
  | "bed"
  | "shelf"
  | "room"
  | "cave"
  | "tent"
  | "boat";
export type SiteLayer = "water" | "forest" | "rock" | "road" | "exclude" | "height" | "clear";
/** Per-cell data. Exclusion prevents stock or roads. Height and vegetation strengths
 * are fractions. Water and road on the same cell require a supported crossing. */
export interface SiteSample {
  readonly at: Cell;
  readonly layer: SiteLayer;
  readonly value: number;
}
/** Resolved provider contract. Odd dimensions describe the foundation reservation.
 * All additional physical projections are measured from the selected recipe. */
export interface SiteItem {
  readonly id: string;
  /** Stable recipe key. Stock keys predate extensions; external keys are qualified by their pack. */
  readonly form: string;
  readonly width: number;
  readonly depth: number;
  readonly floors: number;
  readonly style: SiteStyle;
  readonly pin?: Cell;
  /** Required actual asset-local +Z orientation. Unspecified retains the whole legal domain. */
  readonly facing?: SiteTurn;
  /** Required internal connectivity in a supplier-owned namespace. The
   * graph is local to this owner; its nodes do not allocate new World roles. */
  readonly topology?: {
    readonly operation: string;
    readonly graph: BoundedGraph;
    /** A second graph may qualify an exact subset of the owner's edges.
     * Its endpoints and direction must agree with the complete graph;
     * only their sorted local IDs need to cross the worker boundary. */
    readonly selection?: { readonly operation: string; readonly edges: readonly string[] };
    /** Sparse hard dimensions in the owner's local X/Z plane. No poses,
     * semantic entities or callable builders travel with these quantities.
     * A profile belongs to its installed supplier, not a Site style enum. */
    readonly footprints?: {
      readonly operation: string;
      readonly nodes: readonly {
        readonly node: string;
        readonly profile: string;
        readonly widthM: number;
        readonly depthM: number;
      }[];
    };
  };
  readonly region?: readonly [number, number, number, number];
  /** Optional surveyed footprint mask, row-major indices. Every occupied cell must belong. */
  readonly allowedCells?: readonly number[];
  /** Readback of one admitted style/centre branch, separate from the footprint mask. */
  readonly centreMask?: CentreMask;
  readonly support: "land" | "water";
  readonly entrance: boolean;
  /** A routed, interior-serving shell in an edition supporting joined sills.
   * Recomputed from the directed contact and route, never from nearby paint. */
  readonly pavedEntry?: true;
  /** Exact authored host-local destination; never a terrain elevation or
   * a transient mesh index. A derived bay must prove the matching owner. */
  readonly socket?: { readonly operation: string; readonly owner: string; readonly name: string };
  /** The host role and certified contact pair. This is derived from directed assignments. */
  readonly bay?: { readonly owner: string; readonly parent: string; readonly dependency: string };
  /** Paired interior use faces occupy one joint two-cell reservation. Inset is in metres. */
  readonly joint?: { readonly peer: string; readonly inset: number };
}
/** Distance in grid steps. Connect requires a continuous walkable path between access points. */
export interface SiteLink {
  readonly from: string;
  readonly to: string;
  readonly kind: "near" | "apart" | "connect" | "west" | "north";
  readonly distance: number;
  /** On a connect link only. Name the required crossing, not a terrain shortcut.
   * The historical shared crossing uses the river name as its own name. */
  readonly via?: string;
  /** Optional explicit surface access in [from,to] order. Omission always
   * means the historical [front,front], never an inferred reverse turn. */
  readonly terminals?: readonly ["front" | "rear", "front" | "rear"];
}
/** A distinct crossing consumes one whole transverse span including both dry landings.
 * Multiple obligations can share a hydrological course but not a single physical station. */
export interface SiteCrossing {
  /** Local crossing name, disjoint from all feature names. */
  readonly id: string;
  /** Identity of the existing through-river. Never creates another channel. */
  readonly river: string;
  /** Whole allowed footprint in ascending row-major survey indices. */
  readonly allowedCells: readonly number[];
}
/** Small routing receipt. These nominations are NOT proof: the independent reader must
 * reconstruct every station from observed roads, water, bank labels and actual entrances. */
export interface SiteCrossingChoice {
  readonly id: string;
  readonly river: string;
  /** First dry bearing in canonical west-to-east or north-to-south order. */
  readonly start: Cell;
  /** Last dry bearing in the same survey frame. */
  readonly end: Cell;
}
/** Resolved, bounded spatial subproblem. A plan carries no renderer or World handles. */
export interface SiteRequest {
  /** Explicit metric calls admitted against the exact installed assessment vocabulary. */
  readonly measurements?: readonly SiteMeasuredDemand[];
  /** Additional independent crossings, each allowed its own region and route users. */
  readonly crossings?: readonly SiteCrossing[];
  /** Additional street-front premises outside the closed local role domain. */
  readonly frontages?: readonly FrontageZone[];
  readonly size: number;
  readonly cellSize: number;
  readonly seed: number;
  readonly style: SiteStyle;
  readonly relief: number;
  readonly vegetation: number;
  readonly rivers: number;
  readonly lakes: number;
  readonly samples: readonly SiteSample[];
  /** Named rivers/lakes own the leading entries in their respective measured arrays. */
  readonly features?: readonly SurveyFeature[];
  readonly featureLinks?: readonly (FeatureConstraint & { readonly role: string })[];
  readonly populations?: readonly SitePopulation[];
  /** Upper bounds include incidental offers and inferred service roles. */
  readonly typeLimits?: readonly { readonly type: string; readonly max: number }[];
  readonly items: readonly SiteItem[];
  readonly links: readonly SiteLink[];
}
/** Centre of a footprint of odd dimensions and direction of its outward +Z.
 * Quarter turns rotate +Z to +X, -Z, -X. */
export interface SitePlacement extends SiteItem {
  /** A verified result, not an input offset. When present the unpinned
   * dependent is one quarter of a station behind its own forward axis.
   * Its integer station still owns its whole physical footprint. */
  readonly interiorInset?: true;
  readonly at: Cell;
  readonly turn: SiteTurn;
  readonly y: number;
}
/** Full coverage at index z*size+x. Heights are metres above the datum. */
export interface SiteTile {
  readonly y: number;
  readonly water: boolean;
  readonly road: boolean;
  readonly bridge: boolean;
  readonly vegetation: number;
  readonly rock: number;
  readonly excluded: boolean;
}
export interface SitePlan {
  /** A bounded continuation, never another role in the original square. */
  readonly tributary?: TributaryRun;
  /** Only for requests with distinct crossings: includes any coexisting shared crossing.
   * Legacy requests deliberately have no such field, even when a deck was required. */
  readonly crossings?: readonly SiteCrossingChoice[];
  /** Signed recipes persisted on the surface, never disguised as local placements. */
  readonly districts?: readonly StreetPlot[];
  /** Only added dry public approaches in a newly admitted survey. */
  readonly feeders?: readonly DryFeeder[];
  /** Signed parallel collectors and cross streets; never arbitrary station writes. */
  readonly blockStreets?: readonly BlockStreets[];
  /** Only the licensed dry extension in a newly authored signed district. */
  readonly avenue?: SignedAvenue;
  readonly size: number;
  readonly cellSize: number;
  readonly seed: number;
  readonly style: SiteStyle;
  readonly tiles: readonly SiteTile[];
  readonly placed: readonly SitePlacement[];
  /** A water-supported role may need a constructed wet footprint with one backing
   * water station. Natural streams, basins and painted wet cells are owned separately. */
  readonly preparedWater?: readonly string[];
  /** Row-major membership of dry connected patches keyed by feature ID. */
  readonly patches?: readonly { readonly id: string; readonly cells: readonly number[] }[];
  readonly rivers: readonly (readonly Cell[])[];
  readonly lakes: readonly (readonly Cell[])[];
}
export type SiteResult =
  | { readonly kind: "Witness"; readonly plan: SitePlan; readonly work: number }
  | {
      readonly kind: "Unresolved";
      readonly reason:
        | "BudgetExceeded"
        | "RejectedAssignment"
        | "IncompleteContext"
        | "Unsupported"
        | "SearchExhausted";
      readonly detail: string;
    };

/** Minimum supported pedestrian in metres, shared by construction and runtime.
 * Keep lateral space beyond the capsule skin so an imperfectly centred walk
 * can traverse the narrowest supported survey without grazing the rail. */
export const sitePedestrian = Object.freeze({
  radius: 0.28,
  height: 1.72,
  stepMetres: 0.105,
  maxGrade: 0.58,
  skinMetres: 0.022,
  lateralMarginM: 0.035,
});

/** Walking surface above wet-tile datum in metres. Dry stations use their exact terrain height. */
export const siteBridgeLiftM = 0.12;
/** Distance in metres from a dry terrain station to the path running surface. */
export const sitePathLiftM = 0.045;

/** Named terrain selections reference certified survey cells, without creating a
 * fictitious stock object or identifying a river by all water in the world. */
export const siteFeatureKinds = ["river", "lake", "clearing", "forest", "rock"] as const;
export interface SiteFeature {
  readonly id: string;
  readonly kind: (typeof siteFeatureKinds)[number];
  /** Exact connected dry patch area in cells. Omission lets the terrain choose. */
  readonly area?: number;
  /** Optional upper bound on distance to another named coverage. */
  readonly near?: { readonly feature: string; readonly distance: number };
}
/** Metric polygons intersect before search, leaving one compact row-major mask. */
export interface SurveyFeature extends SiteFeature {
  /** All occupied cells of patches/basins, or at least one station of a through-river. */
  readonly allowedCells?: readonly number[];
  /** Require a dry-to-dry crossing wholly within the mask, not just a path near water. */
  readonly crossing?: true;
}
export interface FeatureConstraint {
  readonly feature: string;
  /** Minimum footprint-to-coverage distance for near/apart. Inside requires all cells. */
  readonly kind: "near" | "apart" | "inside";
  readonly distance: number;
}
export interface SitePopulation {
  readonly role: string;
  readonly min: number;
  readonly max: number;
  /** Inclusive occupied survey cells. Ordinary foundations cannot overlap.
   * The measured interior edition counts shared projected cells once. */
  readonly occupied?: readonly [number, number];
  readonly members: readonly string[];
  readonly ids: readonly string[];
}
