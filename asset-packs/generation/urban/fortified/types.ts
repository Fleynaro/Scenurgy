import type {
  EnclosureProfile,
  EnclosureSocket,
} from "@scenurgy/buildings-pack/fortification/profile";
import type { Bounds, Reservation, XZ, XYZ } from "../../contracts";

export type Belt = "outer" | "inner";
export type Box = Bounds;
export interface FortifiedInput {
  /** Stable occurrence key, independent of page or camera. */
  id: string;
  seed: number;
  /** Whole surveyed buildable district, not a page crop. */
  envelope: readonly XZ[];
  /** When present, both loops are binding. Failed authoring never falls back. */
  belts?: Readonly<{ outer: readonly XZ[]; inner: readonly XZ[] }>;
  /** Existing or chosen public approach. The input vertices are never moved. */
  road: Readonly<{ points: readonly XZ[]; width: number }>;
  groundAt: (at: XZ) => number;
  roadY?: (at: XZ) => number;
  wetDistance?: (at: XZ) => number;
  obstacles?: readonly Readonly<{ id: string; bounds: Bounds }>[];
}
export type FortifiedCode =
  | "outline"
  | "setback"
  | "approach"
  | "terrain"
  | "clearance"
  | "collision"
  | "fit";
export interface FortifiedIssue {
  code: FortifiedCode;
  source: string;
  belt?: Belt;
  at?: XZ;
  message: string;
}
export interface WorldPort extends Omit<EnclosureSocket, "center" | "outward"> {
  center: XYZ;
  outward: XYZ;
}
export interface FortifiedPiece {
  id: string;
  belt: Belt;
  classId: "wall-tower" | "town-gatehouse" | "curtain-wall";
  at: XYZ;
  yaw: number;
  params: EnclosureProfile;
  ports: readonly WorldPort[];
  /** Bounding placement claim for lot/asset fit, never physical contact. */
  claim: Bounds;
  /** Conservative convex footprints, in world XZ; independent of mesh LOD. */
  sites: readonly (readonly XZ[])[];
}
export interface Crossing {
  id: string;
  belt: Belt;
  a: WorldPort;
  b: WorldPort;
  /** Press-and-release crossing boundary on the unrepositioned source path. */
  interval: readonly [number, number];
}
export interface Passage {
  width: number;
  source: readonly XZ[];
  /** Original knots plus four verified portals; originals remain exact XZ. */
  points: readonly XYZ[];
  crossings: readonly Crossing[];
  protectedAccess: readonly Bounds[];
}
export interface EnclosureCourtyard {
  outer: readonly XZ[];
  inner: readonly XZ[];
  /** Test a whole lot box, not just its pivot. Interior lots remain possible. */
  excludesLot: (box: Bounds) => boolean;
}
export type FortifiedResult =
  | Readonly<{
      ok: true;
      pieces: readonly FortifiedPiece[];
      reservations: readonly Reservation[];
      road: Passage;
      court: EnclosureCourtyard;
    }>
  | Readonly<{ ok: false; issues: readonly FortifiedIssue[] }>;
