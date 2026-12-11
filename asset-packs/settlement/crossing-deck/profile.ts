import { ContractFault, freezeData, parseDurableId } from "@scenurgy/contracts";
import type { DurableId } from "@scenurgy/contracts";
import type { OperationObservation } from "@scenurgy/telemetry";
import type { ArchitecturalPrism, PrismBuffers, PrismPose } from "../geometry/prism-mesh";

/** Identifies the geometry algorithm, dimensions, material slots and placement policy together. */
export const crossingDeckVersion = "settlement:straight-crossing-deck/v1";
/** Closed interval in the local bridge frame, in millimetres. */
type Range = readonly [min: number, max: number];
/** Surface bindings are installed pack keys, not caller-defined materials or engine instances. */
type Material = "stone" | "timber";

/** @param id - Stable construction part key. @param slot - Installed material binding.
 * @param x - Extent along the crossing. @param y - Height above/below the finished deck.
 * @param z - Transverse extent measured from its centreline. @returns A closed box with an
 * oriented section in the (Z,Y) plane; the emitter supplies separate normal and contact topology. */
function box(id: string, slot: Material, x: Range, y: Range, z: Range): ArchitecturalPrism {
  return {
    id,
    slot,
    x0: x[0],
    x1: x[1],
    section: [
      [z[0], y[0]],
      [z[1], y[0]],
      [z[1], y[1]],
      [z[0], y[1]],
    ],
  };
}

const span = 28000,
  halfWidth = 1750,
  innerRail = 1500,
  seatRun = 2000;
const fullX: Range = [0, span],
  fullZ: Range = [-halfWidth, halfWidth];
const assembly: ArchitecturalPrism[] = [
  // One continuous physical wearing surface prevents a capsule or wheel from catching on
  // decorative plank seams. There is no other deck, lip or raised cap at either road joint.
  box("deck", "timber", fullX, [-250, 0], fullZ),
  box("west-abutment", "stone", [0, seatRun], [-1250, -250], fullZ),
  box("east-abutment", "stone", [span - seatRun, span], [-1250, -250], fullZ),
  // The stringers meet the inner faces of the masonry; they do not extend into the stone.
  box("south-stringer", "timber", [seatRun, span - seatRun], [-750, -250], [-1625, -1375]),
  box("north-stringer", "timber", [seatRun, span - seatRun], [-750, -250], [1375, 1625]),
];
for (let station = 3500; station < span; station += 3500) {
  // Ties fit BETWEEN the stringers; no overlapping beam or duplicated external face is needed.
  assembly.push(
    box(
      `tie-${String(station)}`,
      "timber",
      [station - 125, station + 125],
      [-625, -375],
      [-1375, 1375],
    ),
  );
}
for (const side of ["south", "north"] as const) {
  // Mirror one bounded assembly. This keeps the clear width independent of post count, decorative
  // materials and the world-space pose. No guard ever turns across the west or east opening.
  const reflect = (a: number, b: number): Range => (side === "north" ? [a, b] : [-b, -a]);
  const rim = reflect(innerRail, halfWidth),
    outer = reflect(1625, halfWidth);
  assembly.push(
    box(`${side}-top-rail`, "timber", fullX, [1000, 1125], rim),
    box(`${side}-mid-rail`, "timber", [375, span - 375], [375, 500], reflect(innerRail, 1625)),
    box(`${side}-west-pier`, "stone", [0, 375], [0, 1000], rim),
    box(`${side}-east-pier`, "stone", [span - 375, span], [0, 1000], rim),
  );
  for (let station = 3500; station < span; station += 3500)
    assembly.push(
      box(
        `${side}-post-${String(station)}`,
        "timber",
        [station - 125, station + 125],
        [0, 1000],
        outer,
      ),
    );
}

// Publish a readonly view before recursively freezing the graph. Readers cannot append a
// solid at compile time or mutate a nested profile at runtime.
const solids: readonly ArchitecturalPrism[] = assembly;

/** Immutable, plain, hashable installation recipe. This edition is horizontally level, spans
 * exactly 28 m and does not select terrain, perform excavation or infer river flow or headroom. */
export const crossingDeckProfile = freezeData({
  version: crossingDeckVersion,
  lengthMm: span,
  clearWidthMm: innerRail * 2,
  overallWidthMm: halfWidth * 2,
  deckThicknessMm: 250,
  bearingLengthMm: seatRun,
  railHeightMm: 1125,
  anchorQuantumMm: 125,
  maxAbsAnchorMm: 65_536_000,
  slots: ["timber", "stone"],
  solids,
} as const);

/** Exact frame-space centre of the WEST end of the finished walking surface, in millimetres.
 * Positive X points to the other bank; Y is up, positive Z is transverse. The caller supplies
 * the placement and separately proves local terrain, water, and both approach connections. */
export interface CrossingDeckRequest extends PrismPose {
  readonly frame: DurableId;
}
/** Fixed-edition visible surface + independent welded closed contact solids in frame metres. */
export interface CrossingDeck extends PrismBuffers {
  readonly version: typeof crossingDeckVersion;
  readonly frame: DurableId;
}
/** Optional host diagnostic sink; no exporter, seed, World or native scene is owned here. */
export interface CrossingDeckOptions {
  readonly observe?: (
    operation: "settlement.crossing_deck.build" | "settlement.crossing_deck.verify",
  ) => Pick<OperationObservation, "finish">;
}
/** Measured local section, not a statement about terrain support, physics or publication. */
export interface CrossingDeckMeasurements {
  readonly lengthMm: number;
  readonly clearWidthMm: number;
  readonly thicknessMm: number;
  readonly railHeightMm: number;
  /** Length of each dry-end masonry piece that meets the underside of the deck. */
  readonly bearingLengthMm: number;
  /** Depth of the lowest suspended piece below the finished deck, excluding end abutments. */
  readonly suspendedDepthMm: number;
}
/** Rejections identify which independently decoded stream failed or which dimension was unsupported. */
export type CrossingDeckVerification =
  | ({ readonly kind: "Verified" } & CrossingDeckMeasurements)
  | {
      readonly kind: "Rejected";
      readonly reason: "Provenance" | "RenderDeck" | "ContactDeck" | "CrossSection";
    };

/** @param request - Trusted caller's expected frame and west joint; never snap a road connection.
 * @throws ContractFault for malformed IDs and positions off the exact dyadic placement lattice. */
export function checkCrossingAnchor(request: CrossingDeckRequest): void {
  parseDurableId(request.frame, "/crossing-deck/frame");
  for (const mm of [request.westMm, request.floorMm, request.centerZmm]) {
    if (
      !Number.isSafeInteger(mm) ||
      Math.abs(mm) > crossingDeckProfile.maxAbsAnchorMm ||
      mm % crossingDeckProfile.anchorQuantumMm !== 0
    )
      throw new ContractFault(
        "InvalidRequirement",
        "/crossing-deck/anchor",
        "Expected bounded whole 125mm placement units",
      );
  }
}
