import type { SubtractiveVolume, TerrainPortal } from "@scenurgy/nature-pack";
import type { DurableId } from "@scenurgy/contracts";
import type { ContactRenderLayers } from "@scenurgy/generation";
import type { AccessProof } from "../access/geometry";
import type { ProtectedRect } from "../../infrastructure/ground-approach";
import type { HallShellRequest } from "../../hall-shell";
import type { ParcelSite } from "../../parcels/parcel-site";
import type { ConstructionSurvey, SurveyObserver } from "./survey";

/** Coordinates and lengths are frame millimetres. An anchor is a west entry face or
 * provider-defined mounting datum. No input contains a scene name, role name or World handle. */
export interface PartPose {
  readonly x: number;
  readonly z: number;
  /** A flight may use the separately measured floor of an assigned enclosure. */
  readonly mounted?: boolean;
}
/** A run length applies only to a run; plot depth and width are the assigned dry envelope. */
export interface PartSize {
  readonly length: number;
  readonly width: number;
}
/** Connection points are local offsets from the part's anchor. Solving a connection means
 * the corresponding offsets of the two independently chosen supplies agree after translation. */
/** The source ends of directed joins can depend on the destination body's geometry. */
export type SourcePort = "departure" | "mount" | "foundation";
export type Port = SourcePort | "arrival" | "well" | "plot";

/** Indexed mesh extrema, independently read from both streams in one survey frame.
 * This read provides dimensional evidence, not a guarantee of support or clearance. */
export interface PartMeasurement {
  readonly frame: DurableId;
  /** Union of the frame-space render and contact extrema. */
  readonly boundsMm: {
    readonly min: readonly [number, number, number];
    readonly max: readonly [number, number, number];
  };
}
export interface PlanarPort {
  readonly x: number;
  readonly z: number;
}
/** Historical providers specify only X, preserving their serialized catalog artifacts. New
 * suppliers may offset the physical mouth laterally from the part's placement datum. */
export type Ports = Readonly<Partial<Record<Port, number | PlanarPort>>>;

export function measuredPortOffset(value: unknown): PlanarPort | undefined {
  const x =
    typeof value === "number"
      ? value
      : value !== null && typeof value === "object" && "x" in value
        ? value.x
        : undefined;
  const z =
    typeof value === "number"
      ? 0
      : value !== null && typeof value === "object" && "z" in value
        ? value.z
        : undefined;
  if (
    typeof x !== "number" ||
    typeof z !== "number" ||
    ![x, z].every((n) => Number.isSafeInteger(n * 2) && Math.abs(n) <= 128000)
  )
    return;
  // The declaration is only a necessary placement equation, not physical proof.
  return { x, z };
}
export interface PartReadback {
  readonly frame: DurableId;
  readonly footprint: ProtectedRect;
  readonly bottom: number;
  readonly top: number;
  readonly floor: number;
  readonly mesh?: ContactRenderLayers & { readonly frame: DurableId };
  readonly aperture?: { readonly width: number; readonly height: number; readonly reach: number };
  readonly pose?: HallShellRequest;
  /** Signed transverse offset of a measured east upper opening. Its centre
   * and the whole connection to the upper landing are independently read. */
  readonly upperExitOffsetMm?: number;
  readonly run?: {
    readonly proof?: AccessProof;
    /** A level path carved through a registered solid, not a span on discrete bearings.
     * Its signed field and walk demand let a later consumer remeasure both boundaries. */
    readonly cut?: { readonly field: SubtractiveVolume; readonly walk: TerrainPortal };
    readonly start: number;
    readonly end: number;
    readonly z: number;
    readonly width: number;
    readonly crossesWater: boolean;
  };
  readonly parcel?: ParcelSite;
}
/** Provider geometry is separate from semantic associations. Registering another compatible
 * supply changes its catalog pin and offering, leaving search and relation checks untouched. */
export interface PartProvider {
  readonly id: string;
  readonly type: string;
  readonly label: string;
  readonly version: string;
  readonly interfaces: readonly string[];
  /** Intrinsic dimensions in mm, or a default for independently parameterized surfaces. */
  readonly size: PartSize;
  /** Physically variable dimensions; rigid prefab lengths and widths remain pinned. */
  readonly parameters?: readonly (keyof PartSize)[];
  /** The lowest-cost physically acceptable form may serve an abstract goal. */
  readonly cost: number;
  /** Can attempt a free span. Only measured water and supports certify a crossing. */
  readonly crossesWater?: boolean;
  /** A subtractive run sits on a dry surveyed ledge. Its increase above the
   * usual paved finish, in mm, is sealed independently of its nominal ports. */
  readonly terrainRiseMm?: number;
  /** The presence of an upper departure requires the host's upper walk
   * check in addition to the portable planar offset used during search. */
  readonly upperExitOffsetMm?: number;
  readonly ports: (size: PartSize) => Ports;
  /** Existing directed ports whose resolved target must be measured before construction.
   * The edition seals these declarations. Providers see no unrelated roles or World handle. */
  readonly reads?: readonly SourcePort[];
  /** Conservative lower bound on horizontal extent, used only to skip out-of-scope proposals. */
  readonly envelope: (at: PartPose, size: PartSize) => ProtectedRect;
  /** Build and independently measure one proposal using the current terrain and both streams. */
  readonly measure: (
    at: PartPose,
    size: PartSize,
    survey: ConstructionSurvey,
    signal: AbortSignal,
    observe?: SurveyObserver,
    dependencies?: ReadonlyMap<SourcePort, PartMeasurement>,
  ) => PartReadback | undefined;
}

/** @param at - West edge and centre-line coordinates in frame mm. @param length - X extent.
 * @param width - Full Z extent. @returns Positive axis-aligned footprint without a world origin offset. */
export const stripAt = (at: PartPose, length: number, width: number): ProtectedRect => ({
  minXmm: at.x,
  maxXmm: at.x + length,
  minZmm: at.z - width / 2,
  maxZmm: at.z + width / 2,
});

/** @param mesh - Independently verified finite render and contact streams in frame metres.
 * @returns Their union bounds in millimetres, including roof overhangs and submerged footings. */
export function measuredEnvelope(mesh: ContactRenderLayers) {
  let minXmm = Infinity,
    minZmm = Infinity,
    maxXmm = -Infinity,
    maxZmm = -Infinity,
    bottom = Infinity,
    top = -Infinity;
  for (const surface of [mesh.geometry, mesh.collision])
    for (const i of surface.indices) {
      const x = surface.positions[3 * i],
        y = surface.positions[3 * i + 1],
        z = surface.positions[3 * i + 2];
      if (x === undefined || y === undefined || z === undefined)
        throw Error("Unverified part index");
      minXmm = Math.min(minXmm, 1000 * x);
      maxXmm = Math.max(maxXmm, 1000 * x);
      minZmm = Math.min(minZmm, 1000 * z);
      maxZmm = Math.max(maxZmm, 1000 * z);
      bottom = Math.min(bottom, 1000 * y);
      top = Math.max(top, 1000 * y);
    }
  return { footprint: { minXmm, maxXmm, minZmm, maxZmm }, bottom, top };
}
