export type { SiteFloorSocket } from "./socket";
import type { SiteFloorSocket } from "./socket";
import type { AttachmentPort } from "@scenurgy/asset-sdk";
import type { Stock, SiteGeometry } from "../builders/site/stream";
import type { ServiceContact } from "../semantics/services";
import type { SiteStyle } from "./model";

/** @param target - Desired storey pitch. @param low - Shortest viable pitch.
 * @param high - Tallest viable pitch. @param steps - Equal riser count.
 * @returns Nearest height whose every local nosing is a native triangle
 * cooker station (1/512 m). Select the whole storey BEFORE fitting any
 * modules; never lift a contact, actor, riser or single plate after baking. */
export function steppedPitch(target: number, low: number, high: number, steps: number) {
  if (
    ![target, low, high].every(Number.isFinite) ||
    low <= 0 ||
    !Number.isSafeInteger(steps) ||
    steps < 2 ||
    steps > 32
  )
    throw RangeError("Invalid stair pitch");
  const quantum = steps / 512;
  const lower = Math.ceil(low / quantum);
  const upper = Math.floor(high / quantum);
  if (lower > upper) throw RangeError("Unbuildable stair pitch");
  return quantum * Math.max(lower, Math.min(upper, Math.round(target / quantum)));
}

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

/** A stack of empty, co-axial, uncut voids; the same outer imprint applies
 * at each height. A solid inter-storey deck is NOT such a void. The exterior
 * allows a guest to cut any one of the supplied longitudinal bands all the
 * way through. Neither bounds nor the presence of a door grant that right. */
export interface SiteOpenStack extends SiteOpenSlab {
  /** A deck-owning host cannot accidentally be passed to an open-shell builder. */
  readonly ownership?: never;
  /** Walk elevation and clear internal height in the owner's metre frame.
   * The first elevation must coincide with the SDK port's sill. */
  readonly storeys: readonly (readonly [floor: number, clear: number])[];
  /** Unobstructed interior X ranges, without projecting façade elements.
   * Kept away from glazing by the host. A supplier chooses a fitting band. */
  readonly wells: readonly (readonly [left: number, right: number])[];
}

/** Independently pinned upper-storey capability. No routing or appearance
 * algorithm is selected by this type and ordinary slab guests do not gain it. */
export interface SiteStackFitOut extends Omit<SiteFitOut, "contract" | "build" | "verify"> {
  readonly contract: "open-stack/v1";
  /** Explicit flat-tread edition only. One measured flight between each
   * adjacent pair of storeys, never a ramp hidden beneath the treads. */
  readonly stepsPerStorey?: number;
  readonly build: (frame: Stock, shell: SiteOpenStack, style: SiteStyle, seed: number) => void;
  readonly verify: (shell: SiteOpenStack, geometry: SiteGeometry) => boolean;
}

/** A stepped guest can request two rectangular landings on the host’s
 * actual plates. The plinth lends only the top skin of the starting
 * tread; both side margins and the ground soffit remain with the host. */
export interface SiteStepSeat {
  readonly count: number;
  /** Distance from the approved aperture side to the walking edge. */
  readonly insetM: number;
}

/** A host with its own floor/soffit skins. This is NOT an empty stack.
 * The only legal subtraction is one co-axial cut in intermediate slabs.
 * A bank is a backed partition line running in Z, with an interior cell
 * between it and the nearest outer wall. Stations divide both banks. */
export interface SiteDeckStack extends Omit<SiteOpenStack, "ownership"> {
  readonly ownership: "host-decks";
  /** Absent in the plain aperture contract. Each approved end is the
   * actual edge of that plate, including any projected fascia. */
  readonly seat?: SiteStepSeat & { readonly ends: readonly number[] };
  /** Opposed X stations at which front and rear piers are both solid. */
  readonly banks: readonly [left: number, right: number];
  /** Native horizontal support slot for each level (the roof is not a level).
   * The entry sill is part of the same ground-floor sheet. */
  readonly surfaces: readonly string[];
}

/** Opening edges in owner-local metres; measured before generating any mesh. */
export type SiteCoreCut = readonly [left: number, right: number, rear: number, front: number];

/** A separate capability for structures which retain their decks. The
 * shell must consent to the exact opening *before* manufacturing stock.
 * No extra horizontal infill is allowed over a host's bearing surface. */
export interface SiteSharedFitOut {
  readonly contract: "deck-stack/v1";
  readonly stepSeat?: SiteStepSeat;
  readonly provider: string;
  readonly version: string;
  /** Small deterministic request, not a second geometry generation. */
  readonly reserve: (host: SiteDeckStack) => SiteCoreCut;
  /** Assemble partitions and vertical circulation only. */
  readonly build: (
    frame: Stock,
    host: SiteDeckStack,
    cut: SiteCoreCut,
    style: SiteStyle,
    seed: number,
  ) => void;
  /** Accept the exact physical owner at the requested residency. */
  readonly verify: (host: SiteDeckStack, cut: SiteCoreCut, geometry: SiteGeometry) => boolean;
}

/** Opt-in successor. A room reader and the partition supplier must agree
 * on the same host frame and aperture; no user data may select code. */
export interface SiteFittedDeck extends SiteSharedFitOut {
  /** Resolve a local address or refuse a missing cell. Placement separately
   * measures the named native surface and threshold at both detail tiers. */
  readonly locate: (host: SiteDeckStack, address: string) => SiteFloorSocket | undefined;
}
