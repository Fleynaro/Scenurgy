import { freezeData } from "@scenurgy/contracts";
import type { DurableId } from "@scenurgy/contracts";
import type { RiverFootprint, RiverReachMesh } from "@scenurgy/nature-pack";
import type { OperationObservation } from "@scenurgy/telemetry";
import { maxCoverFaces } from "@scenurgy/generation/routes/coverage";
import { meshLimits } from "@scenurgy/generation/routes/mesh";
import type { RouteMesh } from "@scenurgy/generation/routes/mesh";

/** A finite crossing edition, not defaults for every bridge. Local coordinates are exact 0.5 mm
 * ticks from the walking surface at the west joint. The caller may place that frame elsewhere. */
export const crossingRouteProfile = freezeData({
  version: "transport:bank-to-bank-route/v1",
  mesh: meshLimits,
  maxCoverFaces,
  westStart: -3000,
  westJoint: 0,
  eastJoint: 56000,
  eastEnd: 68000,
  clearHalfWidth: 3000,
  headroom: 3600,
  deckHalfWidth: 3500,
  pavementBottom: -250,
  deckBottom: -500,
  wetStructureBottom: -1500,
  bearingBottom: -2500,
  bearingLength: 4000,
} as const);

/** The two materializations can have different topology; neither can stand in for the other. */
export interface CrossingRouteLayer {
  readonly frame: DurableId;
  readonly geometry: RouteMesh;
  readonly collision: RouteMesh;
}

/** Borrow the terrain specialist's *verified* wet footprint and actual water buffers. The join
 * rechecks geometry/frame agreement, not the independent hydrology/ground verification itself. */
export interface CrossingRouteInput {
  /** Public pose in frame millimetres; every structure stream uses metres in this same frame. */
  readonly anchor: {
    readonly frame: DurableId;
    readonly westMm: number;
    readonly floorMm: number;
    readonly centerZmm: number;
  };
  readonly west: CrossingRouteLayer;
  readonly deck: CrossingRouteLayer;
  readonly east: CrossingRouteLayer;
  readonly wet: RiverFootprint;
  /** Unlike structure buffers, river X/Z are relative to its explicitly addressed 64 m cell. */
  readonly water: Pick<RiverReachMesh, "frame" | "cell" | "positions" | "indices">;
}

/** Diagnostic categories are finite. A refusal never rules out some different bridge/design. */
export type CrossingRouteRefusal =
  | "InvalidFrame"
  | "InvalidMesh"
  | "BudgetExceeded"
  | "WrongOwnerExtent"
  | "MissingSupport"
  | "MissingStructure"
  | "Obstruction"
  | "WetFootprint"
  | "WetBearing"
  | "WaterClearance";
export type CrossingOwner = "west" | "deck" | "east";
export type CrossingStream = "geometry" | "collision" | "water";
export interface CrossingRouteRejected {
  readonly kind: "Rejected";
  readonly reason: CrossingRouteRefusal;
  readonly owner?: CrossingOwner;
  readonly stream?: CrossingStream;
}
export interface CrossingRouteVerified {
  readonly kind: "Verified";
  /** Distance between the *outer* deck/approach joints; not the open river width. */
  readonly spanM: number;
  /** End-to-end surface length, including the complete unequal approach strips. */
  readonly routeLengthM: number;
  /** Both widths are lower bounds proved across the entire route, not nominal handrail spacing. */
  readonly supportWidthM: number;
  readonly clearWidthM: number;
  readonly headroomM: number;
  /** Width of the crossed, actual water sheet in this frame. */
  readonly wetWidthM: number;
  readonly westJoinMm: number;
  readonly eastJoinMm: number;
}
export type CrossingRouteResult = CrossingRouteRejected | CrossingRouteVerified;
export type CrossingRouteObserver = (
  phase: "transport.crossing.verify_route",
) => Pick<OperationObservation, "finish">;
