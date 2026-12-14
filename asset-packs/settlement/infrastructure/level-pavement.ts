import type { DurableId } from "@scenurgy/contracts";
import type { ProtectedRect } from "./ground-approach";
import { emitPrismBuffers, prismCounts } from "../geometry/prism-mesh";
import type { ArchitecturalPrism, PrismBuffers } from "../geometry/prism-mesh";
import { prismRecord, readPrismStream } from "../geometry/prism-stream";

/** A granted dry bed, not a waiver of the caller's obligation to survey that bed. */
export interface LevelPavementRequest {
  readonly frame: DurableId;
  /** Closed rectangle in signed frame millimetres. Either horizontal axis may be the long one. */
  readonly footprint: ProtectedRect;
  /** Bottom elevation, not the height of the finished walking surface. */
  readonly groundMm: number;
  /** Uniform positive paving thickness. Both bottom and top must survive Float32 read-back. */
  readonly thicknessMm: number;
}
export type LevelPavement = PrismBuffers & Pick<LevelPavementRequest, "frame" | "footprint">;
/** Pin the straight-solid and read-back edition in compositions that persist its dimensions. */
export const levelPavementVersion = "settlement:level-pavement/v1";
const drawId = "pavement";

/** @param at - Candidate frame-local rectangle and both elevations.
 * @returns The one convex stone paving solid, or no support for this placement. Only a local
 * 128-metre envelope is admitted: do not silently round remote World coordinates to fit a GPU buffer. */
function pavementRecipe(at: LevelPavementRequest): readonly ArchitecturalPrism[] | undefined {
  const { minXmm: x0, maxXmm: x1, minZmm: z0, maxZmm: z1 } = at.footprint;
  const y0 = at.groundMm,
    y1 = y0 + at.thicknessMm;
  if (
    !at.frame ||
    !(x0 < x1 && z0 < z1 && y0 < y1) ||
    ![x0, x1, z0, z1, y0, y1].every(
      (n) =>
        Number.isSafeInteger(n) && Math.abs(n) <= 128_000 && Math.fround(n / 1000) * 1000 === n,
    )
  )
    return undefined;
  // Counter-clockwise (Z,Y) ring viewed from the west. Both caps and four sides become real
  // surfaces. The native stream welds the eight corners; lateral shading normals are split.
  return [
    {
      id: drawId,
      slot: "stone",
      x0,
      x1,
      section: [
        [z0, y0],
        [z1, y0],
        [z1, y1],
        [z0, y1],
      ],
    },
  ];
}
const identity = { westMm: 0, centerZmm: 0, floorMm: 0 } as const;

/** @param at - Trusted authorized frame and strip dimensions, not values read back from a worker.
 * @param layer - Detached renderer and collider output.
 * @returns Whether both six-sided boundaries, outward windings, slot, and coordinate bindings
 * independently match; a gap in a collider cannot borrow its visually intact pavement surface. */
export function verifyLevelPavement(at: LevelPavementRequest, layer: unknown): boolean {
  const solids = pavementRecipe(at);
  if (!solids || !prismRecord(layer) || layer.frame !== at.frame || !prismRecord(layer.footprint))
    return false;
  const rect = layer.footprint,
    r = at.footprint;
  if (
    rect.minXmm !== r.minXmm ||
    rect.maxXmm !== r.maxXmm ||
    rect.minZmm !== r.minZmm ||
    rect.maxZmm !== r.maxZmm
  )
    return false;
  const counts = prismCounts(solids);
  return Boolean(
    readPrismStream(layer, true, identity, solids, counts, drawId) &&
      readPrismStream(layer, false, identity, solids, counts, drawId),
  );
}

/** @param at - A dry horizontal footprint/elevation established by the host survey and a thickness.
 * @returns Fresh, independently checked render and welded collision buffers. Undefined means this
 * finite straight-slab materializer cannot represent the request; never a claim of unbuildability. */
export function materializeLevelPavement(at: LevelPavementRequest): LevelPavement | undefined {
  const solids = pavementRecipe(at);
  if (!solids) return undefined;
  const result = {
    frame: at.frame,
    footprint: { ...at.footprint },
    ...emitPrismBuffers(identity, solids, prismCounts(solids), drawId),
  };
  return verifyLevelPavement(at, result) ? result : undefined;
}
