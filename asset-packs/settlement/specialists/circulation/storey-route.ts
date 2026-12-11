import { freezeData } from "@scenurgy/contracts";
import type { DurableId } from "@scenurgy/contracts";
import type { OperationObservation } from "@scenurgy/telemetry";
import { covers, maxCoverFaces } from "@scenurgy/generation/routes/coverage";
import type { FacePatch } from "@scenurgy/generation/routes/coverage";
import { meshLimits, obstructs, readFaces } from "@scenurgy/generation/routes/mesh";
import type { Face, Point, RouteMesh } from "@scenurgy/generation/routes/mesh";

/** Immutable semantic evidence profile. All integers are in 0.5 mm ticks unless named otherwise.
 * A wider/taller walker needs a new survey; refusal to certify it does not prove impossibility. */
export const hallRouteProfile = freezeData({
  version: "settlement:hall-route/v1",
  mesh: meshLimits,
  maxCoverFaces,
  halfWidth: 700,
  height: 3600,
  startX: -2000,
  turnX: 4000,
  stairZ: -7000,
  firstRiseX: 6000,
  rises: 16,
  rise: 375,
  going: 625,
  landingEndX: 17875,
  finishX: 21000,
} as const);
const p = hallRouteProfile;
const stairsTop = p.rises * p.rise;
type Source = "exterior" | "shell" | "stair";
type Stream = "geometry" | "collision";

/** A single provider's two actual materializations; geometry and collision are never substitutes. */
export interface HallRouteLayer {
  readonly frame: DurableId;
  readonly geometry: RouteMesh;
  readonly collision: RouteMesh;
}
export interface HallRouteInput {
  /** Hall west-face centre and finished ground floor, in frame-local millimetres. */
  readonly anchor: {
    readonly frame: DurableId;
    readonly westMm: number;
    readonly floorMm: number;
    readonly centerZmm: number;
  };
  readonly exterior: HallRouteLayer;
  readonly shell: HallRouteLayer;
  readonly stair: HallRouteLayer;
}
type RouteReason =
  | "InvalidFrame"
  | "InvalidMesh"
  | "BudgetExceeded"
  | "MissingSupport"
  | "MissingRiser"
  | "Obstruction";
export type HallRouteResult =
  | {
      readonly kind: "Rejected";
      readonly reason: RouteReason;
      readonly stream?: Stream;
      readonly segment?: number;
    }
  | {
      readonly kind: "Verified";
      readonly rises: number;
      readonly riseM: number;
      readonly goingM: number;
      readonly levelRiseM: number;
      readonly clearWidthM: number;
      readonly headroomM: number;
      readonly routeLengthM: number;
    };
type Observe = (phase: string) => Pick<OperationObservation, "finish">;

interface Segment {
  readonly owner: Source;
  readonly x0: number;
  readonly x1: number;
  readonly z0: number;
  readonly z1: number;
  readonly h: number;
  readonly omitUpperX: boolean;
  /** Positive only when this support begins with a real step face. */
  readonly riser: number;
}

/** @returns A reference corridor, not a geometric verdict. Every surface below must be witnessed in
 * both final meshes. Flat turn pads conservatively cover the entire swept square at both corners. */
function corridor(): Segment[] {
  const { halfWidth: r, turnX: t, stairZ: z, firstRiseX: x } = p;
  const flat = (owner: Source, x0: number, x1: number, z0: number, z1: number): Segment => ({
    owner,
    x0,
    x1,
    z0,
    z1,
    h: 0,
    omitUpperX: false,
    riser: 0,
  });
  const route: Segment[] = [
    flat("exterior", p.startX - r, 0, -r, r),
    flat("shell", 0, t + r, -r, r),
    flat("shell", t - r, t + r, z - r, r),
    { ...flat("shell", t - r, x, z - r, z + r), omitUpperX: true },
  ];
  for (let i = 0; i < p.rises; i++) {
    const last = i === p.rises - 1;
    route.push({
      owner: "stair",
      x0: x + i * p.going,
      x1: last ? p.landingEndX : x + (i + 1) * p.going,
      z0: z - r,
      z1: z + r,
      h: (i + 1) * p.rise,
      omitUpperX: !last,
      riser: p.rise,
    });
  }
  route.push({
    owner: "shell",
    x0: p.landingEndX,
    x1: p.finishX + r,
    z0: z - r,
    z1: z + r,
    h: stairsTop,
    omitUpperX: false,
    riser: 0,
  });
  return route;
}

/** @param s - One footprint/elevation in the reconstructed stair route.
 * @returns Upper air-exclusion plane. The crown may still overlap a lower tread when the front
 * of the walker's envelope has reached a higher step. Test that increased height across the
 * lower strip too. This is a geometric step allowance, not an assertion that the capsule can
 * rest at the centre of a 312.5 mm tread or that a physics character controller is active. */
function crown(s: Segment): number {
  let elevation = s.h;
  if (s.z0 < p.stairZ + p.halfWidth && s.z1 > p.stairZ - p.halfWidth) {
    for (let i = 0; i < p.rises; i++)
      if (p.firstRiseX + i * p.going <= s.x1 + p.halfWidth)
        elevation = Math.max(elevation, (i + 1) * p.rise);
  }
  return elevation + p.height;
}

/** @param faces - Independently decoded triangles for all physical owners in the same stream.
 * @param stream - Render or collision for actionable diagnostics. @param signal - Cooperative fence.
 * @returns A bounded refusal for the first missing/obstructed section, otherwise no failure. */
function walk(
  faces: Readonly<Record<Source, readonly Face[]>>,
  includeExterior: boolean,
  stream: Stream,
  signal: AbortSignal | undefined,
): Extract<HallRouteResult, { kind: "Rejected" }> | undefined {
  for (const [segment, s] of corridor().entries()) {
    if (!includeExterior && s.owner === "exterior") continue;
    signal?.throwIfAborted();
    const floor: FacePatch = {
      normal: 1,
      sign: 1,
      plane: s.h,
      u: 0,
      v: 2,
      u0: s.x0,
      u1: s.x1,
      v0: s.z0,
      v1: s.z1,
    };
    const supported = covers(faces[s.owner], floor);
    if (supported !== "Covered")
      return {
        kind: "Rejected",
        reason: supported === "Budget" ? "BudgetExceeded" : "MissingSupport",
        segment,
        stream,
      };
    if (s.riser) {
      // A picture of stairs over a ramp is not this edition. Prove the entire actual front face
      // as well as the adjacent tread; both its lower and upper plane now have verified support.
      const front: FacePatch = {
        normal: 0,
        sign: -1,
        plane: s.x0,
        u: 2,
        v: 1,
        u0: s.z0,
        u1: s.z1,
        v0: s.h - s.riser,
        v1: s.h,
      };
      const actual = covers(faces.stair, front);
      if (actual !== "Covered")
        return {
          kind: "Rejected",
          reason: actual === "Budget" ? "BudgetExceeded" : "MissingRiser",
          segment,
          stream,
        };
    }
    const box = {
      min: [s.x0, s.h, s.z0] as const,
      max: [s.x1, crown(s), s.z1] as const,
      omitUpperX: s.omitUpperX,
    };
    // A stair's owner may not certify its own opening by ignoring the roof, upper slab or outside
    // pavement. Test the same closed route against every submitted source, including thin caps.
    for (const owner of ["exterior", "shell", "stair"] as const)
      if (faces[owner].some((f) => obstructs(f, box)))
        return { kind: "Rejected", reason: "Obstruction", segment, stream };
  }
  return undefined;
}

/** Verify the continuous, measured west-door → ground turn → stair → upper deck route.
 * The checker knows only the final indexed buffers and their physical frame, not the builders'
 * solid lists, part IDs, logical relations or previously asserted witnesses. Each negative
 * result applies to this materialization/profile only; a search across all hall designs is outside
 * its authority. Spatial checks are bounded by the pinned stream and planar-candidate limits.
 * @param input - The three actually joined owners and the separately authorized address.
 * @param signal - An abort throws and cannot become a geometry rejection or success.
 * @param observe - Optional bounded OpenTelemetry facade. An exporter outage is non-authoritative.
 * @returns Measured exact elevations/goings and certified width/headroom lower bounds, or refusal.
 * Route length is the reference centreline's horizontal-plus-vertical length, not a path of
 * physical simulation steps. There is no assertion of dynamic or resident character readiness. */
function measureRoute(
  input: (Omit<HallRouteInput, "exterior"> & { readonly exterior?: HallRouteLayer }) | undefined,
  includeExterior: boolean,
  signal?: AbortSignal,
  observe?: Observe,
): HallRouteResult {
  signal?.throwIfAborted();
  let span: Pick<OperationObservation, "finish"> | undefined;
  try {
    span = observe?.("settlement.hall.verify_route");
  } catch {
    /* Diagnostics are best effort. */
  }
  let result: HallRouteResult = { kind: "Rejected", reason: "InvalidFrame" };
  try {
    const anchor = input?.anchor;
    if (
      !anchor ||
      !anchor.frame ||
      ![anchor.westMm, anchor.floorMm, anchor.centerZmm].every(
        (n) => Number.isFinite(n) && Number.isSafeInteger(n * 2) && Math.abs(n) <= 65_536_000,
      )
    )
      return result;
    const origin: Point = [2 * anchor.westMm, 2 * anchor.floorMm, 2 * anchor.centerZmm];
    const { shell, stair, exterior } = input;
    const sharesFrame = (layer: HallRouteLayer | undefined) => layer?.frame === anchor.frame;
    if (![shell, stair].every(sharesFrame) || (includeExterior && !sharesFrame(exterior)))
      return result;
    for (const stream of ["geometry", "collision"] as const) {
      signal?.throwIfAborted();
      const ground = exterior ? readFaces(exterior[stream], origin) : [];
      if (typeof ground === "string")
        return (result = { kind: "Rejected", reason: ground, stream });
      const building = readFaces(shell[stream], origin);
      if (typeof building === "string")
        return (result = { kind: "Rejected", reason: building, stream });
      const steps = readFaces(stair[stream], origin);
      if (typeof steps === "string") return (result = { kind: "Rejected", reason: steps, stream });
      const refusal = walk(
        { exterior: ground, shell: building, stair: steps },
        includeExterior,
        stream,
        signal,
      );
      if (refusal) return (result = refusal);
    }
    signal?.throwIfAborted();
    const unit = meshLimits.ticksPerMetre;
    return (result = {
      kind: "Verified",
      rises: p.rises,
      riseM: p.rise / unit,
      goingM: p.going / unit,
      levelRiseM: stairsTop / unit,
      clearWidthM: (2 * p.halfWidth) / unit,
      headroomM: p.height / unit,
      routeLengthM: (p.finishX - (includeExterior ? p.startX : 0) - p.stairZ + stairsTop) / unit,
    });
  } finally {
    try {
      span?.finish(
        signal?.aborted ? "cancelled" : result.kind === "Verified" ? "ok" : "error",
        result.kind === "Verified" ? "Verified" : result.reason,
      );
    } catch {
      /* An unavailable exporter must not alter a valid route or an abort. */
    }
  }
}

/** Check the historical outside-to-upper-floor promise, which includes the whole apron.
 * @param input - The three submitted owners and shared frame. @param signal - Cancellation.
 * @param observe - Optional diagnostics. @returns Certified static route or classified refusal. */
export function verifyHallRoute(
  input: HallRouteInput | undefined,
  signal?: AbortSignal,
  observe?: Observe,
): HallRouteResult {
  return measureRoute(input, true, signal, observe);
}

/** A shell and flight can provide an internal level change without acquiring exterior land.
 * The first supported section begins on the inside face of the threshold. A separately
 * requested exterior arrival must prove its own support and seam on the same datum.
 * @param input - The enclosure and candidate flight in a shared metric frame.
 * @param signal - Cooperative cancellation. @param observe - Optional aggregate diagnostics.
 * @returns The independently measured threshold-to-upper-deck route on both mesh streams. */
export function verifyInteriorAscent(
  input: Omit<HallRouteInput, "exterior">,
  signal?: AbortSignal,
  observe?: Observe,
): HallRouteResult {
  return measureRoute(input, false, signal, observe);
}
