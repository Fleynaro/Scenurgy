import type { Bounds, Context, XYZ, XZ } from "../contracts";
import type { PriorityTableEnd, RefugeEnd, TurnHead, TurnBay } from "@scenurgy/routes-pack/roadway";

/**
 * A local network, not the provider's recipe. All centreline coordinates are
 * measured from a single occurrence in metres, +Y up and +Z forward. The
 * Director never has to name internal links, sockets or a graph provider.
 */
export interface RouteSpec {
  /** Owner-certified replacement for one existing residential zebra. */
  readonly priorityTable?: PriorityTableEnd;
  /** Width and turn bay are paired with a surveyed hub mouth, never a raw preset. */
  readonly turnBay?: TurnBay;
  readonly leftTurnPocketArm?: number;
  /** One surveyed wide approach owns both lowered banks and the median. */
  readonly refuge?: RefugeEnd;
  /** Degree-one sockets with measured local bearing for a passenger-car turnaround. */
  readonly turnHeads?: readonly TurnHead[];
  /** A directionally fitted crossing has two surveyed landing banks.
   * Use native lowered kerbs on both even outside the split-footway style. */
  readonly pairedLandings?: true;
  /** Present only after the actual native hub proves a raised splitter and motor lane. */
  readonly slipLane?: { readonly edges: readonly [incoming: number, outgoing: number]; readonly width: number; readonly lease: number };
  /** Raised walk openings measured from the beginning of this single
   * native span. Solver-owned; never passed through loose demand params. */
  readonly drives?: readonly { station: number; side: -1 | 1 }[];
  /** Tram corridors use their street's reservations, clipping and provider identity. */
  readonly tram?: readonly TramCourse[];
  /** One route-wide documented waiting-point gap was certified before owner projection. */
  readonly curbRecovery?: true;
  /** Degree-one nodes are exposed sockets. Others own a trimmed junction. */
  readonly nodes: readonly (XYZ & {
    readonly supportY?: number;
    /** Solver-certified interior junction cut in metres; never a Director override. */
    readonly setback?: number;
    /** Compact circular apron permitted inside the same old road reservation. */
    readonly roundaboutRadius?: number;
    /** Signed curved outside kerb and real tangent flares. */
    readonly roundaboutAnnular?: true;
  })[];
  /** Direction fixes driving orientation, signed curvature and paint station. */
  readonly links: readonly StreetLink[];
  /** Minimum unobstructed vertical gap under any crossing in this assembly. */
  readonly clearance?: number;
}

/** One arc (possibly straight) with a smooth, level-ended change of grade. */
export interface StreetLink {
  /** Signed sidewalk metres in the directed link frame, after a complete
   * corridor survey. Zero is a genuine absence, not an inherited default. */
  readonly walks?: readonly [left: number, right: number];
  /** An exclusive tram outlet on a shared hub, or an entire segregated section. */
  readonly transitOnly?: true;
  /** Certified dry carriageway beside an authored raised tram. Internal
   * policy only: the Director still controls the unchanged full stroke. */
  readonly raisedTramRoadBands?: true;
  /** Index of the departure socket in the native-scale local array. */
  readonly from: number;
  /** Index of the arrival socket. */
  readonly to: number;
  /** Full pavement width, including sidewalks and shoulders, in metres. */
  readonly width: number;
  /** Outward five-lane section with the extra lane on the inbound bank. */
  readonly pocketApproach?: true;
  /** Trunk: through road. Ramp: one-way transfer from `from` to `to`.
   * Neither admits a sidewalk; an unmarked local street is not a ramp. */
  readonly use?: "trunk" | "ramp";
  /** A surveyed crossing at this outward arm’s trimmed junction end. */
  readonly crossing?: true;
  /** Signed change in heading along the arc, in degrees. */
  readonly bend?: number;
  /** Present only for a physically supported elevated run. */
  readonly deck?: {
    /** Number of transverse bearings along the trimmed deck. */
    readonly piers: number;
    /** Local elevation of pile toes, not the world water level. */
    readonly baseY: number;
    /** Optional beam depth under heavy through lanes, metres. */
    readonly beam?: number;
    /** Optional girder beyond either footway. Zero leaves the sight line open. */
    readonly truss?: number;
  };
}

/** A local plan plus its one rigid transform and source attribution. */
export interface RoadPiece {
  readonly id: string;
  readonly source: string;
  readonly classId: "road" | "junction" | "bridge" | "interchange";
  readonly at: XYZ;
  readonly yaw: number;
  readonly route: RouteSpec;
  readonly context?: Context;
  /** Conservative narrow row cover of the native paved fan, not a land ownership radius. */
  readonly junctionFootprint?: readonly Sweep[];
}

/** Segment sweep used for grade, broad-phase and planar separation tests. */
export interface Sweep {
  readonly a: XZ;
  readonly b: XZ;
  readonly radius: number;
  readonly bounds: Bounds;
}

/** One physical run on a reserved street or a corner inside its junction. */
export interface TramCourse {
  /** Ballasted track rather than embedding in a motor surface. */
  readonly reserved?: true;
  /** Authored rail or generated service identity. */
  readonly id: string;
  /** Trimmed centreline from a to b in the street's occurrence frame. */
  readonly a: XZ;
  readonly b: XZ;
  /** Full corridor width including both footways, in metres. */
  readonly width: number;
  /** Maximum elevation in metres. Zero is an embedded street railway. */
  readonly height: number;
  /** Full line length and station addresses in metres, before network cuts. */
  readonly length: number;
  readonly start: number;
  readonly end: number;
  /** Avoid placing poles and piers within cross streets. */
  readonly hub?: true;
  /** Only true service ends get reversing crossovers. A page cut or
   * through junction is never a terminal. */
  /** A terminal at the service bay keeps its crossover, but never places
   * a buffer plate or passenger sign across the active rail door. */
  readonly garage?: true;
  readonly terminalA?: true;
  readonly terminalB?: true;
  /** Both trimmed sockets use the hub origin as quadratic tangent control. */
  readonly bend?: true;
}
