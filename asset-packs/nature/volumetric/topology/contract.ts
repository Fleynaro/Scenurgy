import type { BoundedGraph, DurableId, LocalId, Vec2, Vec3 } from "@scenurgy/contracts";
import type { VolumeRefusal } from "../contract";

/** Rectangular role domain, described in section-local horizontal lattice coordinates.
 * The named footprint must be actual air from the common floor to the common ceiling.
 * Roles identify measured spaces; they do not supply edges or privileged expected answers. */
export interface ChamberFootprint {
  readonly id: LocalId;
  /** Inclusive XZ cell corner. */
  readonly min: Vec2;
  /** Exclusive XZ cell corner. */
  readonly max: Vec2;
}

/** Optional numeric bounds and mandatory-waypoint checks consume the *measured* graph only.
 * Counts are undirected and include parallel connectors; zero forbids a direct adjacency. */
export type ChamberRelation =
  | {
      readonly kind: "passageCount";
      readonly from: LocalId;
      readonly to: LocalId;
      readonly min: number;
      readonly max: number;
    }
  | {
      readonly kind: "through";
      readonly from: LocalId;
      readonly through: LocalId;
      readonly to: LocalId;
    };

/** Exact read scope plus a supported upright square-prism envelope. A cylinder fitting inside
 * this envelope also fits; this is a static route proof, not a character action or a navmesh. */
export interface ChamberNetworkQuery {
  readonly frame: DurableId;
  readonly sourcePin: string;
  readonly chambers: readonly ChamberFootprint[];
  /** Horizontal *plane* indices, not cells with a ceiling/floor inside them. */
  readonly floorCell: number;
  readonly ceilingCell: number;
  readonly widthMm: number;
  readonly heightMm: number;
  /** Optional inclusive interval for the rank of the realized undirected multigraph. */
  readonly cycles?: { readonly min: number; readonly max: number };
  /** All supplied relations must hold simultaneously; absence makes no claim about that pair. */
  readonly relations?: readonly ChamberRelation[];
}

/** Positive evidence is scoped to one snapshot. The clear path is measured from chamber
 * centre to chamber centre, in the same frame metres as the visible and contact mesh. */
export interface ChamberRoute {
  readonly id: LocalId;
  readonly from: LocalId;
  readonly to: LocalId;
  /** Flat floor points, not the centre height of a controller/capsule. */
  readonly floorPath: readonly Vec3[];
}
export type NetworkIssue =
  | "NetworkScope"
  | "RoomFootprint"
  | "UnsupportedVoid"
  | "UnresolvedPassage"
  | "Disconnected"
  | "CycleCount"
  | "Bypass"
  | "PassageCount";
export interface ChamberNetworkWitness {
  readonly kind: "Verified";
  readonly frame: DurableId;
  readonly sourcePin: string;
  readonly boundaryFaces: number;
  /** Distinct corridors may have the same endpoints; do not simplify to a simple graph. */
  readonly graph: BoundedGraph;
  readonly routes: readonly ChamberRoute[];
  readonly cycleRank: number;
}
export type ChamberNetworkResult =
  | ChamberNetworkWitness
  | VolumeRefusal
  | { readonly kind: "Unknown" | "Rejected"; readonly reason: NetworkIssue };

/** This verifier deliberately works on one bounded demand, never an entire world. */
export const networkLimits = Object.freeze({ chambers: 32, passages: 64, relations: 64 });

/** @param kind - Unknown means the installed proof is incomplete; Rejected excludes this assignment.
 * @param reason - Bounded diagnostic, no coordinates or role IDs in metric attributes.
 * @returns A refusal with no partial graph that a caller could mistake for a certificate. */
export const refused = (kind: "Unknown" | "Rejected", reason: NetworkIssue) =>
  ({ kind, reason }) as const;
