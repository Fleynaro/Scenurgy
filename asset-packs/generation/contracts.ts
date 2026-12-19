import type { GalleryContactResponse, GalleryMesh, GalleryPlumeOutlet } from "@scenurgy/asset-sdk";
import type { HistoricLand } from "./core/era";
import type { RouteSpec } from "./urban/types";
import type { RegionalStyle } from "./regions";

export type XZ = Readonly<{ x: number; z: number }>;
export type XYZ = XZ & Readonly<{ y: number }>;
export type Bounds = Readonly<{ min: XZ; max: XZ }>;
export type Page = XZ;
export type Values = Readonly<Record<string, string | number | boolean>>;
/** Ground programmes independent of density, architectural style and asset materials. */
export const LAND_USES = ["mixed", "residential", "industrial", "service"] as const;
export type LandUse = (typeof LAND_USES)[number];
export type LandUseQuery = (polygon: readonly XZ[], uses: readonly LandUse[]) => boolean;

export type Context = Readonly<{
  era?: string;
  /** Modern regional stock; absence preserves the original defaults. */
  region?: RegionalStyle;
  /** Zero is an explicit outskirts zone; omission lets the planner infer a centre. */
  centrality?: number;
  /** Optional settlement profile, independent of chronological eligibility. */
  tradition?: string;
  gothic?: number;
  royal?: number;
  scifi?: number;
  cost?: number;
  density?: number;
  /** Climate warmth: cold 0, temperate 0.5, hot 1. */
  warmth?: number;
  /** Seasonal leaf-off intensity, independent of climate warmth and snow cover. */
  winter?: number;
  /** Seasonal snow cover from absent to continuous, independent of warmth. */
  snow?: number;
  /** Optional streetscape and park dressing, from no optional fixtures to full detail. */
  urbanDetail?: number;
  /** How far automatic land use may extend beyond suitable city cores. */
  urbanSpread?: number;
  /** Optional rolling terrain strength in suitable low-rise urban areas. */
  urbanRelief?: number;
  /** Local surface maintenance: zero intact, one strong damage where supported. */
  roadWear?: number;
  /** Local wetness, independent of pre-existing wear and snowfall. */
  wetness?: number;
  /** Deliberate urban promenade on a dry riverbank, not a coast-wide default. */
  riverfront?: number;
  /** Opt in on an authored field to survey paths between real public sidewalk sockets. */
  parkPaths?: number;
  /** Explicit exterior land programme; omission inherits, and mixed resets an exclusive parent. */
  landUse?: LandUse;
  /** Industrial activity intensity; independent of exclusive land use. */
  industry?: number;
  /** Extent of pole-mounted lines on eligible local streets; zero suppresses them. */
  overheadUtilities?: number;
  /** Residential parking finish for large estates: zero bare asphalt, one painted. */
  parkingMarkings?: number;
  /** Local street walking demand in the original positive street direction.
   * Each bank inherits independently. Zero asks for shared service access
   * where safe; a committed urban frontage retains its accessible minimum. */
  walkLeftDemand?: number;
  walkRightDemand?: number;
  /** Arable coverage of field areas; zero leaves natural meadows. */
  cultivation?: number;
  /** Forest and field plants only. Omit to inherit density; zero clears
   * natural growth without changing mineral outcrops or development. */
  plantCover?: number;
  [key: string]: number | string | undefined;
}>;
export type Need = Readonly<{
  classId: string;
  providerId?: string;
  params?: Values;
  context?: Context;
  yaw?: number;
}>;
export type FeatureBase = Readonly<{
  id: string;
  context?: Context;
  priority?: number;
  floor?: number;
}>;
export type Area = FeatureBase &
  Readonly<{
    kind: "area";
    role:
      | "forest"
      | "field"
      | "lake"
      | "sea"
      | "land"
      | "mountain"
      | "city"
      | "settlement"
      | "district"
      | "room"
      | "cave"
      | "context";
    points: readonly XZ[];
    /** One named approach. Missing both contours opts into a surveyed pair.
     * A draft may hold an unfinished selection, never a generated revision. */
    enclosure?: Readonly<{ approach: string; outer?: string; inner?: string }>;
    required?: readonly (Need & Readonly<{ id: string; count?: number }>)[];
  }>;
/** Drawn exterior contours which can assign a land programme. */
export const LAND_USE_AREAS: readonly Area["role"][] = ["city", "settlement", "district", "context"];

/** Optional endpoint completion is finite for opted-in rivers and roads. */
export const RIVER_CONTINUATIONS = ["start", "end", "both"] as const;
export type Line = FeatureBase &
  Readonly<{
    kind: "line";
    role: "river" | "road" | "tram" | "corridor";
    points: readonly XZ[];
    width?: number;
    /** Optional separate extension of the drawn first/last endpoint. Without opt-in, ordinary route rules apply. */
    continuation?: (typeof RIVER_CONTINUATIONS)[number];
    /** Corridor headroom, or tram deck height above terrain (0 = at grade). */
    height?: number;
  }>;
export type Pin = FeatureBase &
  Readonly<{
    kind: "point";
    role: "object" | "cave" | "room" | "entry" | "exit";
    at: XZ;
    need?: Need;
    width?: number;
    depth?: number;
    height?: number;
    yaw?: number;
  }>;
export type Feature = Area | Line | Pin;
export type VectorMap = Readonly<{
  version: 1;
  seed: number;
  mode: "exterior" | "interior";
  context?: Context;
  features: readonly Feature[];
}>;
export type Issue = Readonly<{
  code:
    | "invalid"
    | "conflict"
    | "unsupported"
    | "budget"
    | "cancelled"
    | "failed";
  message: string;
  source?: string;
  bounds?: Bounds;
}>;
export type Lod = 0 | 1 | 2;
/** Vector-only preview attribute. One positive, dimensionless span per
 * vertex corrects horizontal UV interpolation on trapezoidal walls.
 * Native stock keeps its ordinary SDK layout and never needs this stream. */
export type ProjectedMesh = GalleryMesh &
  Readonly<{
    /** Optional display-only finish. Only shallow grass caps share the earth normal at the edge. */
    groundProfile?: "soil" | "sod";
    /** Positive taper ratio; distinct negative House atlas slots and sealed
     * regional panel-entry tags restore an identity ratio on the affected quad. */
    courseWidth?: Float32Array;
    /** Linear optional entry-run table; never a Gallery pigment/coverage map. */
    entryCourses?: Uint8Array;
    /** Three packed 24-bit scalars per vertex: upper and street-level openings, then glass RGB. */
    courseProfile?: Float32Array;
  }>;
/** Optional generated demand report. This is not an asset builder argument. */
export type EstateParkingReceipt = Readonly<{
  estimatedDwellings: number;
  targetSpaces: number;
  capacity: number;
  placed: number;
  unmet: number;
  confidence: "native" | "metadata" | "mixed" | "unknown";
  unknownBuildings: number;
}>;
export type Instance = Readonly<{
  id: string;
  classId: string;
  providerId: string;
  at: XYZ;
  yaw: number;
  meshes: readonly ProjectedMesh[];
  contact?: GalleryContactResponse;
  outlets?: readonly GalleryPlumeOutlet[];
  source?: string;
  params?: Values;
  context?: Context;
  parking?: EstateParkingReceipt;
}>;
export type PageResult = Readonly<{
  version: 1;
  page: Page;
  bounds: Bounds;
  instances: readonly Instance[];
  issues: readonly Issue[];
  dependencies: readonly Page[];
}>;
export type PageJob = Readonly<{ map: VectorMap; page: Page; lod: Lod }>;
export type ResolveRequest = Need &
  Readonly<{
    id: string;
    seed: number;
    lod: Lod;
    signal?: AbortSignal;
    maxWidth?: number;
    maxDepth?: number;
    route?: RouteSpec;
    /** Absolute owner frame for deterministic local road exposure overlays. */
    routeTransform?: Readonly<{
      x: number;
      z: number;
      yaw: number;
      verticalPostfit?: true;
      /** Planner-only: fit will discard candidate water unless the entire
       * native road bed is unchanged. Never delegate water to a warped mesh. */
      verifyLevelBed?: true;
    }>;
    /** Resolver-owned construction limit. Never read from a vector Need. */
    strictEra?: "medieval";
    reserveLods?: true;
    /** Only the planner may delegate fine house courses to materials.
     * An authored need, including a rural one, keeps native relief. */
    sheetCourses?: true;
    /** Ground-level use from the land-use plan. Never a native facade preset. */
    frontage?: "retail" | "hospitality" | "lobby" | "private" | "service";
    /** Functional setting of an inferred fixture. Exact authored stock
     * requests omit this and retain all gallery controls and alternatives. */
    streetside?:
      | "avenue"
      | "local"
      | "square"
      | "rural"
      | "platform"
      | "junction";
    /** Procurement district and opposite crossing face for regional fittings. */
    streetDistrict?: string;
    streetCrossingMirror?: true;
  }>;
export type Asset = Readonly<{
  classId: string;
  providerId: string;
  params: Values;
  meshes: readonly GalleryMesh[];
  contact?: GalleryContactResponse;
  outlets?: readonly GalleryPlumeOutlet[];
  min: XYZ;
  max: XYZ;
  frontYaw?: number;
  anchor?: XYZ;
  /** Radius of a native embedded bearing around the placement anchor. */
  bearingRadius?: number;
}>;
export type Resolved =
  | Readonly<{ asset: Asset; issue?: never }>
  | Readonly<{ issue: Issue; asset?: never }>;
export type Resolve = (request: ResolveRequest) => Promise<Resolved>;
export type Provider = Readonly<{
  id: string;
  classes: readonly string[];
  /** Positive opt-ins to restricted exterior eras. An omitted list is not
   * permission to service restricted sites. Ordinary catalog previews are free. */
  eras?: readonly string[];
  /** A producer can vary its envelope for every request or only for certain
   * physical recipes. Predicates are local to the registry and never serialized. */
  variableFootprint?: true | ((request: ResolveRequest) => boolean);
  /** Contextual alternatives chosen by a compatible planned request or an
   * explicit provider pin, never a generic stock pick. */
  pinnedOnly?: true;
  build: (request: ResolveRequest) => Promise<Resolved>;
}>;
export type GroundBearing = Readonly<{ min: number; max: number }>;
export type Surface = Readonly<{
  wetDistance: (p: XZ) => number;
  /** Marine shoreline distance in metres, positive on dry land and negative
   * offshore; Infinity where no authored or derived marine shoreline applies. */
  seaDistance?: (p: XZ) => number;
  /** Continuous urban mass under this address, before lot sampling. */
  urbanityAt?: (p: XZ) => number;
  /** Normalized influence of opt-in settlement relief at this land address. */
  urbanReliefAt?: (p: XZ) => number;
  /** Additive urban elevation, in metres, applied equally to ground and fixtures. */
  urbanLiftAt?: (p: XZ) => number;
  groundAt: (p: XZ) => number;
  waterAt: (p: XZ) => number | undefined;
  bearing?: (footprint: readonly XZ[]) => GroundBearing | undefined;
}>;
export type ContextAt = (p: XZ, floor?: number, inherited?: Context) => Context;
export type Reservation = Readonly<{
  /** Native public footway only. The axis is trimmed at both junctions;
   * radius reaches the outer edge, width extends inward, top y in metres.
   * An ordinary bounding box never grants pedestrian access. */
  sidewalk?: Readonly<{
    a: XZ;
    b: XZ;
    radius: number;
    /** Maximum admitted bank width for the broad phase. */
    width: number;
    /** Physical banks in the direction a → b; absence keeps the common width. */
    banks?: readonly [left: number, right: number];
    y: number;
  }>;
  id: string;
  bounds: Bounds;
  /** Internal authored-road geometry for an opt-in narrow fit; not an access right. */
  streetSweep?: Readonly<{ a: XZ; b: XZ; radius: number; bounds: Bounds }>;
  /** Optional local planting narrow phase only; not a new development right or a packet field. */
  garden?: Readonly<{ at: XZ; yaw: number; width: number; depth: number }>;
  floor?: number;
}>;
export type PageInput = Readonly<{
  map: VectorMap;
  page: Page;
  bounds: Bounds;
  lod: Lod;
  signal?: AbortSignal;
  /** Opt-in planning experiment. Never a source or a wire/asset field. */
  softDistricts?: true;
  /** Native signed industrial lots at clipped two-bank corners. */
  industrialCornerBanks?: true;
  /** Spatial hard limit, tested over the whole occupied shape. */
  protectedLand?: HistoricLand;
  /** True when a nonzero part of the footprint has an effective requested land use. */
  landUseOverlap?: LandUseQuery;
  /** True only when the entire footprint has one of the effective requested uses. */
  landUseCovers?: LandUseQuery;
  /** A whole lease fits one deliberately quieter residential density, with
   * no thin foreign or higher-density island. No new world/asset control. */
  quietDensityCovers?: (ring: readonly XZ[], density: number) => boolean;
  /** Only supplied on drawings where a street must keep the same socket
   * layout across different historical and contemporary surface finishes. */
  streetContextAt?: ContextAt;
  contextAt: ContextAt;
  resolve: Resolve;
  /** Page-local observer of a placed street apartment; never a source
   * parameter or space reservation. Detail replaces presentation only. */
  streetFrontDetail?: (item: Instance, request: ResolveRequest, native: Asset) => void;
  /** Page-local optional residual court garden; never a source placement. */
  screenedGarden?: (offer: () => Instance | undefined) => void;
  /** Conservative physical demand for offscreen owners, never for reservation decisions. */
  crop?: Bounds;
  reservations: readonly Reservation[];
}>;
export type Parts = Readonly<{
  instances: readonly Instance[];
  issues: readonly Issue[];
  dependencies: readonly Page[];
  reservations: readonly Reservation[];
}>;
