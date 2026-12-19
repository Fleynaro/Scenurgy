import type { FlightLore } from "../battle/ships";
import type { GalleryBuilder, GalleryValues } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import type { frames } from "./fracture/frames";

/** An authored palette for a fictional pulse. Both times are in game seconds,
 * the first is the repeat interval. This has no physical interpretation. */
export interface FlightEmission {
  readonly rgb: number;
  readonly shape: "spark" | "halo" | "streak";
  readonly period: number;
  readonly duration: number;
}
/** Units are game metres, seconds, radians and relative weight. Never derive
 * handling from face count, paint, a display name or the current camera LOD. */
export interface FlightProfile {
  /** Physical pod names and the primary outlet owners actually modelled by this edition. Separate from auxiliary lamps or subpixel samples. */
  readonly engineLayout?: readonly {readonly id:string;readonly outlets:readonly string[]}[];
  /** Set by the pack registry, never required on raw authoring drawings. */
  readonly lore?: FlightLore;
  readonly id: string;
  readonly name: string;
  readonly cockpit: boolean;
  /** An external-only hull must say why. No synthesized seat in an empty shell. */
  readonly reason?: string;
  readonly thrust: number;
  readonly speedLimit: number;
  readonly turnRate: number;
  readonly mass: number;
  readonly emission: FlightEmission;
}
/** Metres in the same raw ship-local coordinates as GalleryModel positions.
 * +Y is up and +Z is forward. A floor is an absolute Y, toeStop an absolute Z. */
export interface PilotStation {
  readonly seat: Vec3;
  readonly eye: Vec3;
  readonly floor?: number;
  readonly toeStop?: number;
}
/** Only the part measurements a drawing requests are collected. Retain no
 * triangle lists after the initial survey. */
export interface CabinLimits {
  readonly floor?: { readonly part: string; readonly edge: "min" | "max" };
  readonly front?: { readonly part: string; readonly edge: "min" | "max" };
}
/** A visual-only selection. Points in builder metres, not recentered offsets;
 * optional local unit vectors point out of the corresponding sculpted ends.
 * This is an optical flourish, never a gameplay trajectory or hit primitive. */
export interface FlightGroup {
  readonly id: string;
  readonly label: string;
  readonly anchors: readonly Vec3[];
  readonly directions?: readonly Vec3[];
  readonly emission: FlightEmission;
}
/** Exact source parts selected by the model author; no name guessing.
 * Twin lateral inserts share one semantic part but have two separate caps. */
export interface FlashBank {
  readonly id: string;
  readonly label: string;
  readonly parts: readonly string[];
  readonly outward?: "port" | "starboard" | "up";
  readonly paired?: boolean;
  /** Subselect existing box-shaped strips when the gallery batches a whole
   * assembly under one owner. Both corners are in builder metres. Every
   * indexed corner must be present; the bounds alone never create a light. */
  readonly strips?: readonly (readonly [Vec3, Vec3])[];
  /** Separate adjacent sections from a single sleeve with only two rings. */
  readonly sloped?: boolean | "segmented";
}
/** Most engine circuits contain one aft-facing socket per named range.
 * Opt in explicitly to rake a curved ribbon, split a horizontal row of
 * bells baked into one draw, or orient a parked rotating keel downwards. */
export type ExhaustShape = "aft" | "down" | "row" | "arc";
export interface FlightDrawing {
  /** Loaded only in the assembly worker, never when listing the launch menu. */
  readonly fixtures?: () => Promise<readonly import("./flight-fixtures").FixtureBinding[]>;
  readonly exhaust?: (values: GalleryValues) => ExhaustShape;
  /** No entry, or an omitted optical part, means no such effect. */
  readonly flashes?: (values: GalleryValues) => readonly FlashBank[];
  readonly profile: FlightProfile;
  readonly frame: keyof typeof frames | "venator";
  readonly load: () => Promise<GalleryBuilder>;
  /** Only for fresh starts, never replace explicit preset or editor controls. */
  readonly departure?: GalleryValues;
  readonly cabin?: CabinLimits & {
    /** Prove the seat is present in this optical representation before
     * advertising a first-person station or instantiating its occupant. */
    readonly cushion: string;
    readonly locate: (inputs: GalleryValues) => Promise<PilotStation | undefined>;
  };
}

type Point = Vec3 | { readonly position: Vec3 };
/** @param ports - The same projected ports retained by the authoring kit.
 * @returns Centre of the contact pad and matching viewpoint if both exist. */
export function pilot(
  ports: { seat?: Point | undefined; eye?: Point | undefined } | undefined,
): PilotStation | undefined {
  const position = (p: Point) => ("position" in p ? p.position : p);
  return ports?.seat && ports.eye
    ? { seat: position(ports.seat), eye: position(ports.eye) }
    : undefined;
}
