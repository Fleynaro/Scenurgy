import type { Vec3 } from "@scenurgy/contracts";
import { covers } from "@scenurgy/generation/routes/coverage";
import { obstructs, respectsPatchHeight } from "@scenurgy/generation/routes/mesh";
import type { Face, HorizontalPatch, RouteMesh } from "@scenurgy/generation/routes/mesh";
import {
  fitsEmbeddedBand,
  observeGroundBand,
  readEmbeddedBearingLimits,
  type EmbeddedBearingLimits,
} from "./embedded-bearing";
import { literalFaces, literalScale, literalTick } from "./literal-faces";

type Axis = 0 | 2;
type Stream = "geometry" | "collision";
export type PavementStreams = Readonly<Record<Stream, RouteMesh>>;

/** Precise proposed aperture in the retained owner's frame. None of these
 * parameters is proof of actual road surfaces or permission to replace them. */
export interface PavementEndProfile {
  /** Existing Float32 rim, in metres; never rounded onto a new stock lattice. */
  readonly rimM: Vec3;
  /** World X (0) or Z (2), with the outward sign on that axis. */
  readonly axis: Axis;
  readonly outward: -1 | 1;
  /** Exact clear transverse width and vertical clearance in millimetres. */
  readonly widthMm: number;
  readonly headroomMm: number;
  /** Candidate dry terrain level (flat) or buried sole (embedded profile), in metres. */
  readonly bedM: number;
  /** An explicit retaining section does not offer an external terrain join.
   * Its collar keeps the original continuous substrate inside the stated band. */
  readonly embedded?: EmbeddedBearingLimits;
}

const collar = literalScale / 8;
const allY = 257 * literalScale;
const readBudget = 24_576;
/** Independent per-end cap; dense or unfamiliar material is not an empty aperture. */
const maxExcerptFaces = 256;
const streams = ["geometry", "collision"] as const;

function rectangle(
  axis: Axis,
  along: readonly [number, number],
  across: readonly [number, number],
) {
  const [x0, x1] = axis === 0 ? along : across;
  const [z0, z1] = axis === 0 ? across : along;
  return { x0, z0, x1, z1 } satisfies HorizontalPatch;
}

/** @param faces - Actual whole selected facets in the literal source basis.
 * @returns Detached stream preserving original Float32 values, ordering and
 * winding. It never creates new clipped/snap-fit evidence. */
function excerpt(faces: readonly Face[]): RouteMesh | undefined {
  if (!faces.length || faces.length > maxExcerptFaces) return;
  return {
    positions: Float32Array.from(
      faces.flatMap(({ points }) => points.flatMap((point) => point.map((v) => v / literalScale))),
    ),
    indices: Uint16Array.from({ length: 3 * faces.length }, (_v, i) => i),
  };
}

export type PavementEndProof =
  | {
      readonly kind: "Measured";
      readonly pavement: PavementStreams;
      readonly ground: PavementStreams;
      /** Complete XZ collar, in metres, with headroom above the rim. */
      readonly scope: { readonly min: Vec3; readonly max: Vec3 };
    }
  | {
      readonly kind: "Rejected";
      readonly reason:
        | "Profile"
        | "InvalidMesh"
        | "Unsupported"
        | "BudgetExceeded"
        | "NoPavement"
        | "Continues"
        | "Obstructed"
        | "NoGround";
      readonly stream?: Stream;
    };

/** Check that a specific dry surface truly ends: an indexed complete end
 * collar, an open outward collar and continuous flat terrain under both.
 * A mesh bound, centerline hit, material label or requested gap isn't proof.
 * @param profile - Candidate aperture from a separately authenticated scope.
 * @param paving - Actual visible and contact road surfaces (not decorations).
 * @param soil - Both corresponding ground streams; there is no inferred bedding.
 * @param signal - Common operation lifetime.
 * @returns Small independent terminal extracts. Check other owners/clearance
 * and all durable grant/identity rules separately. This does not check a span. */
export function measurePavementEnd(
  profile: PavementEndProfile,
  paving: PavementStreams,
  soil: PavementStreams,
  signal?: AbortSignal,
): PavementEndProof {
  signal?.throwIfAborted();
  const { rimM, bedM, axis, outward, widthMm, headroomMm, embedded } = profile;
  const [x, y, z] = rimM.map(literalTick),
    bed = literalTick(bedM);
  if (
    x === undefined ||
    y === undefined ||
    z === undefined ||
    bed === undefined ||
    bed >= y ||
    (embedded !== undefined && !readEmbeddedBearingLimits(embedded)) ||
    ![0, 2].includes(axis) ||
    ![-1, 1].includes(outward) ||
    !Number.isSafeInteger(widthMm) ||
    widthMm < 500 ||
    widthMm > 4000 ||
    widthMm % 250 ||
    !Number.isSafeInteger(headroomMm) ||
    headroomMm < 125 ||
    headroomMm > 16000 ||
    headroomMm % 125
  )
    return { kind: "Rejected", reason: "Profile" };
  const across = axis === 0 ? 2 : 0,
    centre = axis === 0 ? x : z,
    cross = axis === 0 ? z : x,
    half = (widthMm / 2000) * literalScale,
    width = [cross - half, cross + half] as const,
    full = [centre - collar, centre + collar] as const,
    footprint = rectangle(axis, full, width),
    inside = (outward > 0 ? [full[0], centre] : [centre, full[1]]) as readonly [number, number],
    outside = rectangle(axis, outward > 0 ? [centre, full[1]] : [full[0], centre], width);
  const cover = {
    normal: 1,
    sign: 1,
    u: axis,
    v: across,
    v0: width[0],
    v1: width[1],
  } as const;
  const from: Partial<Record<Stream, RouteMesh>> = {},
    ground: Partial<Record<Stream, RouteMesh>> = {};
  let remaining = readBudget;
  for (const stream of streams) {
    signal?.throwIfAborted();
    const faces = literalFaces(paving[stream], footprint, remaining);
    if (typeof faces === "string") return { kind: "Rejected", reason: faces, stream };
    remaining -= faces.examined;
    // Use the across direction as the open lateral plane for this query:
    // a genuine rim face lies exactly on the cut, a continuing face doesn't.
    if (
      faces.faces.some((f) =>
        obstructs(f, {
          alongAxis: across,
          min: [outside.x0, -allY, outside.z0],
          max: [outside.x1, allY, outside.z1],
          omitUpperX: false,
        }),
      )
    )
      return { kind: "Rejected", reason: "Continues", stream };
    if (
      faces.faces.some((f) =>
        obstructs(f, {
          alongAxis: axis,
          min: [footprint.x0, y, footprint.z0],
          max: [footprint.x1, y + (headroomMm / 1000) * literalScale, footprint.z1],
          omitUpperX: false,
        }),
      )
    )
      return { kind: "Rejected", reason: "Obstructed", stream };
    const bounds = covers(faces.faces, { ...cover, plane: y, u0: inside[0], u1: inside[1] });
    if (bounds !== "Covered")
      return {
        kind: "Rejected",
        reason: bounds === "Budget" ? "BudgetExceeded" : "NoPavement",
        stream,
      };

    const actual = literalFaces(soil[stream], footprint, remaining);
    if (typeof actual === "string") return { kind: "Rejected", reason: actual, stream };
    remaining -= actual.examined;
    if (embedded) {
      const band = observeGroundBand(actual.faces, footprint);
      if (
        typeof band === "string" ||
        !fitsEmbeddedBand(band, embedded, { soleMm: bedM * 1000, topMm: rimM[1] * 1000 })
      )
        return {
          kind: "Rejected",
          reason: band === "BudgetExceeded" ? band : "NoGround",
          stream,
        };
    } else {
      const seat = covers(actual.faces, { ...cover, plane: bed, u0: full[0], u1: full[1] });
      if (
        seat !== "Covered" ||
        actual.faces.some((f) => !respectsPatchHeight(f, footprint, bed, "atMost"))
      )
        return {
          kind: "Rejected",
          reason: seat === "Budget" ? "BudgetExceeded" : "NoGround",
          stream,
        };
    }

    const path = excerpt(faces.faces),
      support = excerpt(actual.faces);
    if (!path || !support) return { kind: "Rejected", reason: "BudgetExceeded", stream };
    from[stream] = path;
    ground[stream] = support;
  }
  if (!from.geometry || !from.collision || !ground.geometry || !ground.collision)
    return { kind: "Rejected", reason: "InvalidMesh" };
  return {
    kind: "Measured",
    pavement: { geometry: from.geometry, collision: from.collision },
    ground: { geometry: ground.geometry, collision: ground.collision },
    scope: {
      min: [footprint.x0 / literalScale, bedM, footprint.z0 / literalScale],
      max: [footprint.x1 / literalScale, rimM[1] + headroomMm / 1000, footprint.z1 / literalScale],
    },
  };
}
