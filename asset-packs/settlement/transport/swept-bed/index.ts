import type { DurableId } from "@scenurgy/contracts";
import {
  measureCurvedStrip,
  measureCurvedIncident,
  measureCurvedMatedStrip,
  routeFacetsPresent,
  measureBelowCurvedSeat,
  type CurveCut,
  type CurvedStripDemand,
  type CurvedStripSource,
} from "@scenurgy/generation/routes/curved-strip";
import { covers } from "@scenurgy/generation/routes/coverage";
import { respectsPatchHeight, type HorizontalPatch } from "@scenurgy/generation/routes/mesh";
import type { BearingContributor } from "../bearing";
import { literalFaces, literalScale, literalTick } from "../literal-faces";
import {
  curveBearingWindow,
  retainingPanels,
  retainingTriangles,
  type CurveBedProfile,
  type CurveBedStock,
  type Tri,
} from "./stock";

export { buildCurveRetainingBed, curveBearingWindow } from "./stock";
export type { CurveBedLod, CurveBedProfile, CurveBedStock } from "./stock";

const streams = ["geometry", "collision"] as const;
type Stream = (typeof streams)[number];
/** This cap governs read work, not the scale of signed World pages. */
const maxFaces = 8192;
const stride = 6 * literalScale;
const maxWindows = 144;

export type CurveBedEvidence =
  | {
      readonly kind: "Measured";
      readonly road: DurableId;
      readonly bed: DurableId;
      readonly land: DurableId;
      readonly gradePermille: number;
      readonly bays: number;
    }
  | {
      readonly kind: "Unresolved";
      readonly reason:
        | "Scope"
        | "Profile"
        | "Traffic"
        | "BedContact"
        | "SoilGap"
        | "Intrusion"
        | "BudgetExceeded";
      readonly stream?: Stream;
    };

const miss = (
  reason: Extract<CurveBedEvidence, { kind: "Unresolved" }>["reason"],
  stream?: Stream,
): CurveBedEvidence => ({ kind: "Unresolved", reason, ...(stream && { stream }) });

/** @param land - Real independent ground pair, not a generated build bed.
 * @param window - Conservatively enclosing full curved footing, in metres.
 * @param bedM - Planned retaining sole elevation. @param signal - Measurement fence.
 * @returns Whether every subwindow meets the same bed, without positive bands or holes. */
function inspectFlatSole(
  land: BearingContributor,
  window: HorizontalPatch,
  bedM: number,
  signal?: AbortSignal,
) {
  const w = {
    x0: window.x0 * literalScale,
    x1: window.x1 * literalScale,
    z0: window.z0 * literalScale,
    z1: window.z1 * literalScale,
  };
  const y = literalTick(bedM);
  if (y === undefined) return miss("Profile");
  for (const stream of streams) {
    signal?.throwIfAborted();
    const observed = literalFaces(land[stream], w, maxFaces);
    if (typeof observed === "string")
      return miss(observed === "BudgetExceeded" ? "BudgetExceeded" : "SoilGap", stream);
    let windows = 0;
    // The existing exact rectangular union is a complete bearing-surface
    // proof, not a sampled elevation. Tiling keeps its positive face cap
    // local even when the curved envelope spans many signed terrain cells.
    for (let x = w.x0; x < w.x1; x += stride)
      for (let z = w.z0; z < w.z1; z += stride) {
        signal?.throwIfAborted();
        if (++windows > maxWindows) return miss("BudgetExceeded", stream);
        const q = { x0: x, x1: Math.min(x + stride, w.x1), z0: z, z1: Math.min(z + stride, w.z1) };
        const local = observed.faces.filter(
          (f) => f.min[0] <= q.x1 && f.max[0] >= q.x0 && f.min[2] <= q.z1 && f.max[2] >= q.z0,
        );
        if (local.some((f) => !respectsPatchHeight(f, q, y, "atMost")))
          return miss("Intrusion", stream);
        const reported = covers(local, {
          normal: 1,
          sign: 1,
          plane: y,
          u: 0,
          v: 2,
          u0: q.x0,
          u1: q.x1,
          v0: q.z0,
          v1: q.z1,
        });
        if (reported !== "Covered")
          return miss(reported === "Budget" ? "BudgetExceeded" : "SoilGap", stream);
      }
  }
  return undefined;
}

/** @param top - Expected full native wear strip. @param low - Its separately declared bottom cuts.
 * @returns The connected exterior shell, so a detached plate below the real deck cannot
 * impersonate underneath contact. Quads use the native Routes diagonal everywhere. */
function bareShell(top: readonly CurveCut[], low: readonly CurveCut[]) {
  const faces: Tri[] = [];
  const quad = (a: Tri[0], b: Tri[0], c: Tri[0], d: Tri[0]) => faces.push([a, b, c], [a, c, d]);
  for (let i = 1; i < top.length; i++) {
    const start = top[i - 1],
      stop = top[i],
      lower = low[i - 1],
      upper = low[i];
    if (!start || !stop || !lower || !upper) return [];
    const [a, d] = start,
      [b, c] = stop,
      [e, h] = lower,
      [f, g] = upper;
    quad(a, b, c, d);
    quad(e, h, g, f);
    quad(e, f, b, a);
    quad(h, d, c, g);
    if (i === 1) quad(e, a, d, h);
    if (i === top.length - 1) quad(f, g, c, b);
  }
  return faces;
}

interface CurveBedInput {
  /** Independent authored geometry; the survey verifies its actual top profile. */
  readonly curve: CurvedStripDemand;
  /** The distinct swept body carrying that roadway. */
  readonly shape: CurveBedProfile;
  readonly road: CurvedStripSource;
  readonly bed: CurveBedStock;
  /** Original observed soil; the host still owns complete signed dry availability. */
  readonly land: BearingContributor;
  /** Actual explicitly observed corridor obstacles; host still owes enclosing occupancy. */
  readonly obstacles: readonly CurvedStripSource[];
}

export interface RetainedCurveBeds extends CurveBedInput {
  readonly peers: readonly [CurvedStripSource, CurvedStripSource];
}
export interface IncidentCurveBed extends CurveBedInput {
  readonly end: "start" | "end";
  readonly peer: CurvedStripSource;
}

/** @param input - One attached settled mouth and an unbound opposite edge.
 * @param signal - Shared lifetime. @returns Supported measured branch; not a complete route. */
export function measureIncidentSupportedCurve(input: IncidentCurveBed, signal?: AbortSignal) {
  const { curve, road, end, peer, obstacles, bed } = input;
  return inspectBearing(
    input,
    [peer],
    () => {
      const proof = measureCurvedIncident(curve, road, end, peer, [...obstacles, bed], signal, [
        bed.id,
      ]);
      return proof.kind === "MeasuredIncident" ? { ...proof, kind: "Measured" as const } : proof;
    },
    signal,
  );
}

/** @param input - Fully attributed land, actual meshes and projected retaining envelope.
 * @param signal - Shared read fence.
 * @returns Complete local render+native bearing evidence, or no candidate. Does not
 * infer that this soil is dry, give the source custody, or mint publication rights.
 * World hosts must supply all old owners, protected routes and reservations separately. */
export function measureSupportedCurve(
  input: RetainedCurveBeds,
  signal?: AbortSignal,
): CurveBedEvidence {
  const { curve, road, peers, obstacles, bed } = input;
  return inspectBearing(
    input,
    peers,
    () => measureCurvedStrip(curve, road, peers, [...obstacles, bed], signal),
    signal,
  );
}

/** @param input - Actual retained old mouths and full-width independently measured support.
 * @param signal - Bounded measurement lifetime. @returns Complete supported join;
 * the road thickness and retaining cheeks cannot cross either old physical cut. */
export function measureMatedSupportedCurve(input: RetainedCurveBeds, signal?: AbortSignal) {
  const { curve, road, peers, obstacles, bed } = input;
  return inspectBearing(
    input,
    peers,
    () => measureCurvedMatedStrip(curve, road, peers, [...obstacles, bed], [bed.id], signal),
    signal,
  );
}

/** @param input - Matched roadway, land and supporting stock.
 * @param peers - Measured independent contributors used by the traffic gate.
 * @param observeTravel - Independently verifies required surface and mouth geometry.
 * @param signal - Caller lifetime. @returns Exact physical seat/sole evidence. */
function inspectBearing(
  input: CurveBedInput,
  peers: readonly CurvedStripSource[],
  observeTravel: () => ReturnType<typeof measureCurvedStrip>,
  signal?: AbortSignal,
): CurveBedEvidence {
  signal?.throwIfAborted();
  const { shape, bed, land, road, curve, obstacles } = input;
  if (
    !land.id ||
    !road.id ||
    ![road, bed, land, curve].every((s) => s.frame === shape.frame) ||
    shape.id !== bed.id ||
    new Set([land.id, road.id, bed.id, ...peers.map((p) => p.id), ...obstacles.map((o) => o.id)])
      .size !==
      3 + peers.length + obstacles.length
  )
    return miss("Scope");
  const window = curveBearingWindow(shape);
  if (!window || shape.soffit.length !== curve.cuts.length || ![0, 1, 2].includes(bed.level))
    return miss("Profile");
  const travel = observeTravel();
  if (travel.kind !== "Measured")
    return miss(travel.reason === "BudgetExceeded" ? "BudgetExceeded" : "Traffic", travel.stream);
  const seats = retainingPanels(shape, 2)
    .filter((p) => p.slot === "seat")
    .flatMap((p) => retainingTriangles(p, false));
  const body = bareShell(curve.cuts, shape.soffit);
  for (const stream of streams) {
    signal?.throwIfAborted();
    const panels = retainingPanels(shape, stream === "geometry" ? bed.level : 2);
    const rows = panels.flatMap((p) => retainingTriangles(p, stream === "collision"));
    for (const outcome of [
      routeFacetsPresent(road[stream], body, true),
      routeFacetsPresent(bed[stream], rows, true),
    ]) {
      if (outcome !== "Covered")
        return miss(outcome === "BudgetExceeded" ? "BudgetExceeded" : "BedContact", stream);
    }
    // Matching faces alone cannot clear a protruding extra piece of the actual
    // roadway. The bed occupies space below each real native soffit triangle;
    // the same exact affine clip independently checks the occupied half.
    const under = measureBelowCurvedSeat(road[stream], seats, 6000, signal);
    if (under !== "Clear")
      return miss(under === "BudgetExceeded" ? "BudgetExceeded" : "Intrusion", stream);
  }
  const flat = inspectFlatSole(land, window, shape.bedM, signal);
  return (
    flat ?? {
      kind: "Measured",
      road: road.id,
      bed: bed.id,
      land: land.id,
      gradePermille: travel.maximumGradePermille,
      bays: travel.bays,
    }
  );
}
