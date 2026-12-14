import type { PrismBuffers, ArchitecturalPrism } from "../geometry/prism-mesh";
import { emitPrismBuffers, prismCounts } from "../geometry/prism-mesh";
import { prismRecord, readPrismStream } from "../geometry/prism-stream";
import { readFaces } from "@scenurgy/asset-sdk/geometry-evidence/mesh";
import type { Face, Point, RouteMesh } from "@scenurgy/asset-sdk/geometry-evidence/mesh";
import { inspectRouteStrip } from "@scenurgy/asset-sdk/geometry-evidence/strip";
import type { WalkMouth } from "@scenurgy/asset-sdk/geometry-evidence/joint";
import { checkHallAnchor, hallShellProfile } from "./profile";
import type { HallShellRequest } from "./profile";

export const hallUpperPassageVersion = "settlement:two-storey-accessible-hall/v1";
const drawId = "hall-upper-passage";
const wallStartMm = 15750;
const wallEndMm = 16000;
const upperFloorMm = hallShellProfile.levelRiseMm;
const wallCapMm = upperFloorMm + 2750;
const interiorReachMm = 750;
const wallHalfMm = 7000;
const quantumMm = hallShellProfile.anchorQuantumMm;
const trimMm = quantumMm;
const a = (value: number) => Number.isSafeInteger(value) && value % quantumMm === 0;

export interface HallUpperPassageRequest extends HallShellRequest {
  /** Relative to the hall centre line, not to the adjacent terrain or another frame. */
  readonly upperExit: {
    readonly centreMm: number;
    readonly widthMm: number;
    readonly heightMm: number;
  };
}
export interface HallUpperPassage extends PrismBuffers {
  readonly frame: HallShellRequest["frame"];
  readonly version: typeof hallUpperPassageVersion;
}

/** Split a physical facade into two piers and one lintel around its open door volume. The
 * existing lower band already provides a solid, level threshold; adding another plate there
 * would duplicate its support and make picking/material ownership ambiguous. */
function edition(request: HallUpperPassageRequest): readonly ArchitecturalPrism[] {
  checkHallAnchor(request);
  const { centreMm, widthMm, heightMm } = request.upperExit;
  const left = centreMm - widthMm / 2;
  const right = centreMm + widthMm / 2;
  const head = upperFloorMm + heightMm;
  if (
    ![left, right, heightMm].every(a) ||
    left < -wallHalfMm + quantumMm ||
    right > wallHalfMm - quantumMm ||
    widthMm < 1000 ||
    heightMm < 2000 ||
    head > wallCapMm - quantumMm
  )
    throw RangeError("Upper exit must fit the physical hall facade on the installed lattice");
  const panel = (id: string, z0: number, z1: number, y0: number): ArchitecturalPrism => ({
    id,
    slot: "plaster",
    x0: wallStartMm,
    x1: wallEndMm,
    section: [
      [z0, y0],
      [z1, y0],
      [z1, wallCapMm],
      [z0, wallCapMm],
    ],
  });
  return [
    ...hallShellProfile.solids.filter((part) => !part.id.startsWith("east-upper-")),
    panel("upper-exit-south", -wallHalfMm, left, upperFloorMm),
    panel("upper-exit-north", right, wallHalfMm, upperFloorMm),
    panel("upper-exit-lintel", left, right, head),
  ];
}

/** New explicit edition; the original pinned hall recipe and its replay are unchanged. */
export function buildHallUpperPassage(request: HallUpperPassageRequest): HallUpperPassage {
  const solids = edition(request);
  return {
    version: hallUpperPassageVersion,
    frame: request.frame,
    ...emitPrismBuffers(request, solids, prismCounts(solids), drawId),
  };
}

/** Narrow only the indexed stream fields needed by the common geometric verifier. The
 * independent prism readback still checks ownership, counts, and the candidate's topology. */
function routeMesh(raw: unknown): RouteMesh | undefined {
  if (
    !prismRecord(raw) ||
    !(raw.positions instanceof Float32Array) ||
    !(raw.indices instanceof Uint16Array || raw.indices instanceof Uint32Array)
  )
    return;
  return { positions: raw.positions, indices: raw.indices };
}

/** Read both actual buffers independently. The returned mouth has measured extending support
 * and clear body space through the facade. It is not a route from the interior stair to
 * the chosen door centre and grants no access to neighboring land. */
export function measureHallUpperPassage(
  request: HallUpperPassageRequest,
  candidate: unknown,
  signal?: AbortSignal,
): WalkMouth | undefined {
  signal?.throwIfAborted();
  const recipe = edition(request);
  if (
    !prismRecord(candidate) ||
    candidate.frame !== request.frame ||
    candidate.version !== hallUpperPassageVersion
  )
    return;
  const geometry = routeMesh(candidate.geometry);
  const collision = routeMesh(candidate.collision);
  if (!geometry || !collision) return;
  const streams = { geometry, collision };
  const at = [
    request.westMm + wallEndMm,
    request.floorMm + upperFloorMm,
    request.centerZmm + request.upperExit.centreMm,
  ] as const;
  const origin: Point = [at[0] * 2, at[1] * 2, at[2] * 2];
  // Retain a designed strip clear of both jamb edges and the lintel, since a touching
  // capsule surface is not extra clearance. Dimensions stay in exact ticks for clipping.
  const widthMm = request.upperExit.widthMm - 2 * trimMm;
  const headroomTicks = 2 * (request.upperExit.heightMm - trimMm);
  const counts = prismCounts(recipe);
  for (const stream of ["geometry", "collision"] as const) {
    signal?.throwIfAborted();
    if (!readPrismStream(candidate, stream === "geometry", request, recipe, counts, drawId)) return;
    const faces = readFaces(streams[stream], origin);
    if (typeof faces === "string") return;
    if (
      inspectRouteStrip(new Map<"hall", readonly Face[]>([["hall", faces]]), {
        support: {
          owner: "hall",
          patch: {
            normal: 1,
            sign: 1,
            plane: 0,
            u: 0,
            v: 2,
            u0: -2 * interiorReachMm,
            u1: 0,
            v0: -widthMm,
            v1: widthMm,
          },
        },
        clearance: {
          min: [-2 * interiorReachMm, 0, -widthMm],
          max: [0, headroomTicks, widthMm],
          omitUpperX: false,
        },
      })
    )
      return;
  }
  return {
    frame: request.frame,
    axis: "x",
    direction: 1,
    at,
    widthMm,
    ...streams,
  };
}
