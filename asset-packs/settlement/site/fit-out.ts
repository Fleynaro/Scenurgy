import type { AttachmentPort } from "@scenurgy/asset-sdk";
import type { Stock, SiteGeometry } from "../builders/site/stream";
import type { ServiceContact } from "../semantics/services";
import type { SiteStyle } from "./model";

/** A supported opening in a *single* local stock frame, metres, +Y up.
 * The host owns the façade, bearing and its street walk. The guest owns
 * the top skin of the entire recess, soffits and internal partitions.
 * This contract is deliberately narrower than arbitrary SDK mating. */
export interface SiteOpenSlab {
  /** Host adapter’s expected native SDK contract. A named latch or a
   * support at the same pose is never an acceptable substitute. */
  readonly socket: AttachmentPort["contract"];
  /** Root-local +Z attachment. Its clearance reaches the inner wall face. */
  readonly entry: AttachmentPort;
  /** Distance from the central aisle to each interior side finish. */
  readonly halfWidth: number;
  /** Distance from the slab centre to either interior end finish. */
  readonly halfDepth: number;
  /** Walking plane to underside of the ceiling. */
  readonly height: number;
  /** Ordered Z stations with backing on *both* side walls. No glazing
   * or required exterior interface occupies these reserved strips. */
  readonly stations: readonly number[];
  /** Native floor slot, inner Z and outer Z for each consecutive piece
   * of the threshold ending on the dry edge of the graded parcel. */
  readonly approach: readonly (readonly [slot: string, from: number, to: number])[];
}

/** Trusted cross-pack contribution, installed once inside a versioned
 * owner, never serialized or named by an incoming command. The provider
 * must NOT emit an extra exterior, street arm, ground pad or façade. */
export interface SiteFitOut {
  /** Physical interface and implementation identity enter the composite pin. */
  readonly contract: "open-slab/v1";
  readonly provider: string;
  readonly version: string;
  /** Furniture may bind this measured rectangle; no implicit occupants. */
  readonly interior: Omit<NonNullable<ServiceContact["interior"]>, "coverage">;
  /** Emit just the requested tier into the existing bounded owner stream. */
  readonly build: (frame: Stock, shell: SiteOpenSlab, style: SiteStyle, seed: number) => void;
  /** Validate actual transferred-precision triangles including the transition
   * through the host's port, independently of the constructor's decisions. */
  readonly verify: (shell: SiteOpenSlab, geometry: SiteGeometry) => boolean;
}
