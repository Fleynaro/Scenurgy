import type { DurableId, Vec3 } from "@scenurgy/contracts";
import { covers } from "@scenurgy/generation/routes/coverage";
import {
  obstructs,
  respectsPatchHeight,
  type HorizontalPatch,
  type Point,
  type RouteMesh,
} from "@scenurgy/generation/routes/mesh";
import type { BearingContributor } from "./bearing";
import {
  fitsEmbeddedEnvelope,
  observeGroundBand,
  readEmbeddedBearingLimits,
  type EmbeddedBearingLimits,
} from "./embedded-bearing";
import { literalFaces, literalScale, literalTick, type FaceRefusal } from "./literal-faces";

type Axis = 0 | 2;
type Stream = "geometry" | "collision";

export interface LiteralTransitionRequest {
  readonly frame: DurableId;
  /** A distinct host-reserved connector owner, never the retained road's owner. */
  readonly owner: DurableId;
  /** Exact original rim centre in metres. Confirm both indexed collars at this address. */
  readonly fromM: Vec3;
  /** Start of the independent lattice road, in exact frame millimetres. */
  readonly toMm: Vec3;
  readonly widthMm: number;
  readonly gradePermille: number;
  readonly headroomMm: number;
  /** Declared bedding plane to verify against actual signed soil (metres). */
  readonly bedM: number;
  /** Opt-in long retaining earthwork. The omitted profile is the exact historical short splice. */
  readonly profile?: "flat-retained-grade/1";
}

/**
 * Explicit two-measured-ends form. Both endpoints must be actual Float32
 * values measured from the owned indexed surfaces; no fabrication-rounding onto
 * the legacy 125 mm target grid is allowed. The narrow short-splice budgets,
 * exact wedge and separate ownership proof still apply. The explicitly
 * opted-in retaining profile keeps actual uneven terrain within the wedge.
 */
export interface MeasuredPavementJoinRequest
  extends Omit<LiteralTransitionRequest, "toMm" | "profile"> {
  readonly toM: Vec3;
  /** Independent depth ceilings for the entire actually clipped substrate. */
  readonly embedded?: EmbeddedBearingLimits;
}
type TransitionRequest = LiteralTransitionRequest | MeasuredPavementJoinRequest;
type EndpointMode = "legacy-grid" | "two-measured";

export interface LiteralTransitionSurvey {
  readonly from: BearingContributor;
  readonly to: BearingContributor;
  readonly foundation: BearingContributor;
  /** Complete independently nominated neighboring owners in the local area. Absent is not empty. */
  readonly obstacles?: readonly BearingContributor[];
}

type Refusal =
  | {
      readonly kind: "Rejected";
      readonly reason: "Profile" | "Scope" | "Grade" | "Gap" | "Overlap" | "Obstruction" | "Mesh";
      readonly stream?: Stream;
    }
  | {
      readonly kind: "Unknown";
      readonly reason: "Incomplete" | "Unsupported" | "BudgetExceeded";
      readonly stream?: Stream;
    };
interface Checked {
  readonly kind: "Verified";
  readonly from: DurableId;
  readonly to: DurableId;
  readonly foundation: DurableId;
}
export type LiteralTransitionCheck = Checked | Refusal;

const collar = literalScale / 8;
// Long approaches deliberately use the same exact eight corners and flat
// footprint test as the short splice. The broader envelope is opt-in and
// stays within the same frame, face and owner budgets; it is not a soil rating.
const splice = { min: 2 * collar, max: 8 * literalScale, height: 4 * literalScale, grade: 1000 };
const retainedGrade = {
  min: 8 * literalScale,
  max: 56 * literalScale,
  height: 6 * literalScale,
  grade: 150,
};
const scanMax = 24576;
const allY = 257 * literalScale;
const quads = [
  [0, 1, 2, 3],
  [4, 7, 6, 5],
  [0, 4, 5, 1],
  [1, 5, 6, 2],
  [2, 6, 7, 3],
  [3, 7, 4, 0],
] as const;
const streams = ["geometry", "collision"] as const;
const triple = (p: readonly number[]) => Array.isArray(p) && p.length === 3;
const aligned = (n: number) => Number.isSafeInteger(n) && Math.abs(n) <= 64000 && n % 125 === 0;
const reject = (
  reason: Extract<Refusal, { kind: "Rejected" }>["reason"],
  stream?: Stream,
): Refusal => ({ kind: "Rejected", reason, ...(stream && { stream }) });
const unknown = (
  reason: Extract<Refusal, { kind: "Unknown" }>["reason"],
  stream?: Stream,
): Refusal => ({ kind: "Unknown", reason, ...(stream && { stream }) });

interface Shape {
  readonly a: Point;
  readonly b: Point;
  readonly half: number;
  readonly axis: Axis;
  readonly transverse: Axis;
  readonly sign: number;
  readonly bed: number;
  readonly headroom: number;
  readonly footprint: HorizontalPatch;
  readonly scan: HorizontalPatch;
  readonly corners: readonly Point[];
}

/** @param a - Lower longitudinal bound in private ticks. @param b - Upper.
 * @param low - Lower lateral bound. @param high - Upper. @param axis - Exact road axis.
 * @returns A shared XZ query rectangle with no change of frame. */
function rectangle(a: number, b: number, low: number, high: number, axis: Axis): HorizontalPatch {
  return axis === 0 ? { x0: a, x1: b, z0: low, z1: high } : { x0: low, x1: high, z0: a, z1: b };
}

/** @param r - Authored candidate dimensions, not statements of physical contact.
 * @returns A local convex transition prism, or a scoped refusal. */
const isLegacyProfile = (profile: unknown) =>
  profile === undefined || profile === "flat-retained-grade/1";

function shape(r: TransitionRequest, mode: EndpointMode): Shape | Refusal {
  let exact: Vec3;
  let limit = splice;
  if (mode === "two-measured") {
    if (
      !("toM" in r) ||
      "toMm" in r ||
      (r.embedded !== undefined && !readEmbeddedBearingLimits(r.embedded)) ||
      !triple(r.toM) ||
      !r.toM.every((v) => Number.isFinite(v) && Math.abs(v) <= 64 && Math.fround(v) === v)
    )
      return reject("Profile");
    exact = r.toM;
  } else {
    if (
      !("toMm" in r) ||
      "toM" in r ||
      !isLegacyProfile(r.profile) ||
      !triple(r.toMm) ||
      !r.toMm.every(aligned)
    )
      return reject("Profile");
    if (r.profile === "flat-retained-grade/1") limit = retainedGrade;
    exact = [r.toMm[0] / 1000, r.toMm[1] / 1000, r.toMm[2] / 1000];
  }
  if (
    !r.owner ||
    !r.frame ||
    !triple(r.fromM) ||
    !r.fromM.every(
      (v) =>
        Number.isFinite(v) &&
        Math.abs(v) <= 64 &&
        (mode !== "two-measured" || Math.fround(v) === v),
    ) ||
    !aligned(r.widthMm / 2) ||
    r.widthMm < 500 ||
    r.widthMm > 16000 ||
    !Number.isSafeInteger(r.gradePermille) ||
    r.gradePermille < 1 ||
    r.gradePermille > limit.grade ||
    !aligned(r.headroomMm) ||
    r.headroomMm < 125 ||
    r.headroomMm > 16000
  )
    return reject("Profile");
  const [ax, ay, az] = r.fromM.map(literalTick);
  const [bx, by, bz] = exact.map(literalTick);
  const bed = literalTick(r.bedM);
  if (
    ax === undefined ||
    ay === undefined ||
    az === undefined ||
    bx === undefined ||
    by === undefined ||
    bz === undefined ||
    bed === undefined
  )
    return unknown("Unsupported");
  const a: Point = [ax, ay, az],
    b: Point = [bx, by, bz];
  const axis = a[2] === b[2] && a[0] !== b[0] ? 0 : a[0] === b[0] && a[2] !== b[2] ? 2 : undefined;
  if (axis === undefined) return unknown("Unsupported");
  const transverse = axis === 0 ? 2 : 0;
  const run = Math.abs(b[axis] - a[axis]);
  if (run < limit.min || run > limit.max) return unknown("Unsupported");
  if (BigInt(Math.abs(b[1] - a[1])) * 1000n > BigInt(run) * BigInt(r.gradePermille))
    return reject("Grade");
  if (bed >= Math.min(a[1], b[1]) || Math.max(a[1], b[1]) - bed > limit.height)
    return reject("Profile");
  const half = (r.widthMm / 2000) * literalScale;
  const sign = Math.sign(b[axis] - a[axis]);
  /** @param point - Top endpoint. @param side - Left (-1) or right (+1).
   * @param atBed - Use the independent horizontal substrate's elevation. */
  const corner = (point: Point, side: -1 | 1, atBed: boolean): Point => {
    const y = atBed ? bed : point[1];
    return axis === 0
      ? [point[0], y, point[2] + sign * side * half]
      : [point[0] - sign * side * half, y, point[2]];
  };
  const corners = [
    corner(a, -1, false),
    corner(a, 1, false),
    corner(b, 1, false),
    corner(b, -1, false),
    corner(a, -1, true),
    corner(a, 1, true),
    corner(b, 1, true),
    corner(b, -1, true),
  ];
  if (corners.some((p) => p.some((v) => Math.fround(v / literalScale) * literalScale !== v)))
    return unknown("Unsupported");
  const lo = Math.min(a[axis], b[axis]),
    hi = Math.max(a[axis], b[axis]);
  const across = a[transverse];
  return {
    a,
    b,
    half,
    axis,
    transverse,
    sign,
    bed,
    corners,
    headroom: (r.headroomMm / 1000) * literalScale,
    footprint: rectangle(lo, hi, across - half, across + half, axis),
    scan: rectangle(lo - collar, hi + collar, across - half, across + half, axis),
  };
}

/** @param why - Exact stream measurement refusal. @param stream - Actual failed materialization. */
function failedFaces(why: FaceRefusal, stream: Stream) {
  return why === "InvalidMesh" ? reject("Mesh", stream) : unknown(why, stream);
}

/** @param r - Requested owning frame/part. @param s - Exact supplied complete observations.
 * @param f - Candidate local shape. @param signal - Lifetime of the host's measurement.
 * @returns The free terminal, native/visible bed and corridor proof in this one frame. */
function inspect(
  r: TransitionRequest,
  s: LiteralTransitionSurvey,
  f: Shape,
  signal?: AbortSignal,
): LiteralTransitionCheck {
  signal?.throwIfAborted();
  if (!s.obstacles) return unknown("Incomplete");
  if (s.obstacles.length > 8) return unknown("BudgetExceeded");
  if (
    s.from.id === s.to.id ||
    [s.from, s.to, s.foundation, ...s.obstacles].some(
      (x) => x.frame !== r.frame || !x.id || x.id === r.owner,
    )
  )
    return reject("Scope");
  const { a, b, axis, transverse, half, sign, bed, footprint: area } = f;
  const patch = {
    normal: 1,
    sign: 1,
    u: axis,
    v: transverse,
    v0: a[transverse] - half,
    v1: a[transverse] + half,
  } as const;
  const { x0, x1, z0, z1 } = area;
  const primitive = { min: [x0, -allY, z0], max: [x1, allY, z1], omitUpperX: false } as const;
  // Use the existing exact open lateral planes along the physical road axis here.
  // The edge plane shared with a retained cap is allowed; continuing pavement is not.
  const overlap = { ...primitive, alongAxis: transverse };
  const clear = {
    ...primitive,
    alongAxis: axis,
    min: [x0, Math.min(a[1], b[1]), z0],
    max: [x1, Math.max(a[1], b[1]) + f.headroom, z1],
  } as const;
  let remaining = scanMax;
  for (const stream of streams) {
    signal?.throwIfAborted();
    for (const [owner, rim, approach] of [
      [s.from, a, -sign],
      [s.to, b, sign],
    ] as const) {
      const observed = literalFaces(owner[stream], f.scan, remaining);
      if (typeof observed === "string") return failedFaces(observed, stream);
      remaining -= observed.examined;
      if (observed.faces.some((face) => obstructs(face, overlap))) return reject("Overlap", stream);
      const terminal = rim[axis],
        shoulder = terminal + approach * collar;
      const fit = covers(observed.faces, {
        ...patch,
        plane: rim[1],
        u0: Math.min(terminal, shoulder),
        u1: Math.max(terminal, shoulder),
      });
      if (fit === "Budget") return unknown("BudgetExceeded", stream);
      if (fit !== "Covered") return reject("Gap", stream);
    }
    const ground = literalFaces(s.foundation[stream], area, remaining);
    if (typeof ground === "string") return failedFaces(ground, stream);
    remaining -= ground.examined;
    const retaining = "toM" in r && r.embedded;
    if (retaining) {
      const band = observeGroundBand(ground.faces, area);
      if (typeof band === "string")
        return unknown(band === "BudgetExceeded" ? band : "Incomplete", stream);
      if (
        !fitsEmbeddedEnvelope(
          band,
          retaining,
          bed / literalScale,
          Math.min(a[1], b[1]) / literalScale,
          Math.max(a[1], b[1]) / literalScale,
        )
      )
        return reject("Obstruction", stream);
    } else {
      if (ground.faces.some((face) => !respectsPatchHeight(face, area, bed, "atMost")))
        return reject("Obstruction", stream);
      const fit = covers(ground.faces, {
        ...patch,
        plane: bed,
        u0: Math.min(a[axis], b[axis]),
        u1: Math.max(a[axis], b[axis]),
      });
      if (fit === "Budget") return unknown("BudgetExceeded", stream);
      if (fit !== "Covered") return unknown("Incomplete", stream);
    }
    for (const other of s.obstacles) {
      signal?.throwIfAborted();
      const built = literalFaces(other[stream], area, remaining);
      if (typeof built === "string") return failedFaces(built, stream);
      remaining -= built.examined;
      // Restrict the entire solid plus conservative top clearance. A foreign object
      // wholly enclosed in the wedge is an overlap, even when its surface is below travel.
      const envelope = { ...clear, min: [x0, bed, z0] as const };
      if (built.faces.some((face) => obstructs(face, envelope)))
        return reject("Obstruction", stream);
      // Even with no intersecting face, do not assume free space inside a
      // closed larger owner. Another adapter could independently prove a void
      // in that scope; observing its shell alone cannot prove one.
      if (
        ([0, 1, 2] as const).every(
          (k) =>
            built.minM[k] < envelope.max[k] / literalScale &&
            built.maxM[k] > envelope.min[k] / literalScale,
        )
      )
        return unknown("Incomplete", stream);
    }
  }
  return { kind: "Verified", from: s.from.id, to: s.to.id, foundation: s.foundation.id };
}

/** @param mesh - Final indexed output. @param f - Expected eight corner locations.
 * @returns Whether all six independent facets contain exactly one complete outward
 * triangulation. No labels, duplicate, missing triangle, flipped face or extra stock. */
function exactWedge(mesh: RouteMesh, f: Shape) {
  if (
    !(mesh.positions instanceof Float32Array) ||
    !(mesh.indices instanceof Uint16Array || mesh.indices instanceof Uint32Array) ||
    mesh.indices.length !== 36 ||
    mesh.positions.length % 3 ||
    mesh.positions.length < 24 ||
    mesh.positions.length > 108
  )
    return false;
  const keys = new Map(f.corners.map((p, i) => [p.join(","), i]));
  const ids: number[] = [];
  for (let i = 0; i < mesh.positions.length; i += 3) {
    const key = [...mesh.positions.subarray(i, i + 3)].map((x) => literalTick(x)).join(",");
    const id = keys.get(key);
    if (id === undefined) return false;
    ids.push(id);
  }
  const masks = new Uint8Array(quads.length);
  for (let i = 0; i < mesh.indices.length; i += 3) {
    const a = ids[Number(mesh.indices[i])],
      b = ids[Number(mesh.indices[i + 1])],
      c = ids[Number(mesh.indices[i + 2])];
    if (a === undefined || b === undefined || c === undefined || a === b || b === c || a === c)
      return false;
    const tag = quads.findIndex(
      (face) => face.some((j) => j === a) && face.some((j) => j === b) && face.some((j) => j === c),
    );
    const quad = quads[tag];
    if (!quad) return false;
    const at = (k: number) => quad.findIndex((j) => j === k);
    const p = at(a),
      q = at(b),
      r = at(c);
    if (((q - p + 4) % 4) + ((r - q + 4) % 4) + ((p - r + 4) % 4) !== 4) return false;
    const missing = 1 << (6 - p - q - r),
      seen = masks[tag] ?? 0;
    if (seen & missing) return false;
    masks[tag] = seen | missing;
  }
  return masks.every((m) => m === 5 || m === 10);
}

/** @param request - Fixed requested faces. @param survey - Current independently measured owners.
 * @param stock - Actual prepared connector draw and collider (not its recipe).
 * @param signal - Host read lifetime. @returns Independent seam/ground/clearance proof, not new rights.
 * Does not use the builder to verify final indexed geometry. */
export function verifyLiteralRoadTransition(
  request: LiteralTransitionRequest,
  survey: LiteralTransitionSurvey,
  stock: BearingContributor,
  signal?: AbortSignal,
): LiteralTransitionCheck {
  return verifyTransition(request, survey, stock, "legacy-grid", signal);
}

/** Independently confirm joins between two already authenticated indexed
 * physical rims, including a non-quantized facade sill. */
export function verifyMeasuredPavementJoin(
  request: MeasuredPavementJoinRequest,
  survey: LiteralTransitionSurvey,
  stock: BearingContributor,
  signal?: AbortSignal,
): LiteralTransitionCheck {
  return verifyTransition(request, survey, stock, "two-measured", signal);
}

function verifyTransition(
  request: TransitionRequest,
  survey: LiteralTransitionSurvey,
  stock: BearingContributor,
  mode: EndpointMode,
  signal?: AbortSignal,
): LiteralTransitionCheck {
  const f = shape(request, mode);
  if ("kind" in f) return f;
  if (stock.id !== request.owner || stock.frame !== request.frame) return reject("Scope");
  for (const stream of streams) if (!exactWedge(stock[stream], f)) return reject("Mesh", stream);
  return inspect(request, survey, f, signal);
}

/** @param request - Fixed candidate between a free literal end and a separately owned lattice landing.
 * @param survey - Authenticated full local inputs; independent observation still needed at publication.
 * @param signal - Owning operation lifetime. @returns A detached, exactly graded stock on a
 * horizontal bed, or a bounded refusal. No remeshing of old pavement, curves, lateral shift,
 * floating support or permission to occupy a page is implied. */
export function buildLiteralRoadTransition(
  request: LiteralTransitionRequest,
  survey: LiteralTransitionSurvey,
  signal?: AbortSignal,
): (Checked & { readonly stock: BearingContributor }) | Refusal {
  return buildTransition(request, survey, "legacy-grid", signal);
}

/** Prepare the same independently checked rigid wedge with two measured
 * source-format ends. This is not an alternate route writer or an inferred
 * postcondition about actor clearance beyond the verified collars. */
export function buildMeasuredPavementJoin(
  request: MeasuredPavementJoinRequest,
  survey: LiteralTransitionSurvey,
  signal?: AbortSignal,
): (Checked & { readonly stock: BearingContributor }) | Refusal {
  return buildTransition(request, survey, "two-measured", signal);
}

function buildTransition(
  request: TransitionRequest,
  survey: LiteralTransitionSurvey,
  mode: EndpointMode,
  signal?: AbortSignal,
): (Checked & { readonly stock: BearingContributor }) | Refusal {
  const f = shape(request, mode);
  if ("kind" in f) return f;
  const proof = inspect(request, survey, f, signal);
  if (proof.kind !== "Verified") return proof;
  const vertices = f.corners.flatMap((p) => p.map((x) => x / literalScale));
  return {
    ...proof,
    stock: {
      id: request.owner,
      frame: request.frame,
      geometry: {
        positions: Float32Array.from(vertices),
        indices: Uint16Array.from(quads.flatMap(([a, b, c, d]) => [a, b, c, a, c, d])),
      },
      collision: {
        positions: Float32Array.from(vertices),
        indices: Uint16Array.from(quads.flatMap(([a, b, c, d]) => [a, b, d, b, c, d])),
      },
    },
  };
}
