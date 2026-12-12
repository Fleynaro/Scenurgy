import { canonicalJson, parseDurableId, parseLocalId, parseSymbol } from "@scenurgy/contracts";
import type { DurableId, LocalId, Vec3 } from "@scenurgy/contracts";
import type {
  AssetLod,
  AssetPart,
  AttachmentPort,
  GeometryBatch,
  SurfaceRange,
  SurfaceSlot,
} from "@scenurgy/asset-sdk";
import { covers } from "@scenurgy/generation/routes/coverage";
import { meshLimits, readFaces, respectsPatchHeight } from "@scenurgy/generation/routes/mesh";
import type { Face, RouteMesh } from "@scenurgy/generation/routes/mesh";
import type { RampLayer } from "@scenurgy/generation/routes/ramp";
import {
  exactGroundProof,
  foundationElevationMm,
  foundationRect,
  foundationTicks,
  isFineFoundation,
  readBearingFoundation,
  type FoundationProof,
  type FoundationScale,
} from "./bearing-foundation";

export { exactGroundProof } from "./bearing-foundation";

/** One pin for the regular-bearing geometry, feature map and contact interpretation. */
export const roadBearingVersion = "settlement:road-bearing/v1";

/** Serializable prescription, independent of any terrain handles or renderer state.
 * All positions use signed XYZ millimetres in one right-handed Y-up road frame. */
export interface RoadBearingRequest {
  /** The local survey and each of its three independent contributors. */
  readonly frame: DurableId;
  readonly id: DurableId;
  readonly deckId: DurableId;
  readonly foundationId: DurableId;
  /** A column narrows in both axes. An abutment retains its full lateral wall. */
  readonly kind: "column" | "abutment";
  /** Midpoints of the two transverse edges of the contact *under* the deck.
   * They are neither the pavement surface nor necessarily the whole road run. */
  readonly fromMm: Vec3;
  readonly toMm: Vec3;
  /** Full transverse width of the cap and the registered ground footprint. */
  readonly widthMm: number;
  /** Elevation of the horizontal bedding plane. This is a claim to remeasure. */
  readonly groundMm: number;
  /** Only the measured external soil requires finer exact coordinates. A legacy
   * request omits this property and keeps the original verification rule. */
  readonly foundationProof?: FoundationProof;
}

/** A reserved, open, positive-volume prism in the request's road frame.
 * Inflate externally for the required tolerance; tangency alone consumes no volume. */
export interface BearingClearance {
  readonly minMm: Vec3;
  readonly maxMm: Vec3;
}

/** A named contributor must have two real indexed realizations in the survey.
 * Extract a local patch for a large terrain; do not submit a sampled height. */
export interface BearingContributor extends RampLayer {
  readonly id: DurableId;
}

/** The planner independently admits land ownership and geotechnical permissions.
 * A verified geometry relationship here cannot mint such permission. */
export interface RoadBearingSurvey {
  readonly deck: BearingContributor;
  readonly foundation: BearingContributor & { readonly kind: "soil" | "foundation" };
  /** Already protected volumes, for example traffic below a different span. */
  readonly clearances: readonly BearingClearance[];
}

/** Native mesh pair. The visible detail changes neither physical bearing contact
 * nor the welded collision mesh. Ports describe geometry, not structural capacity. */
export interface RoadBearing extends BearingContributor {
  readonly version: typeof roadBearingVersion;
  readonly level: 0 | 1 | 2;
  readonly geometry: GeometryBatch;
  readonly parts: readonly AssetPart[];
  readonly slots: readonly SurfaceSlot[];
  readonly attachments: readonly AttachmentPort[];
  readonly lods: readonly AssetLod[];
  /** Stable associations for a load path. Never inferred from matching positions. */
  readonly deckId: DurableId;
  readonly foundationId: DurableId;
}

/** A refusal means missing physical evidence, not a proof of infeasibility. */
export type RoadBearingVerification =
  | {
      readonly kind: "Verified";
      readonly bearing: DurableId;
      readonly deck: DurableId;
      readonly foundation: DurableId;
      readonly foundationKind: "soil" | "foundation";
      readonly minHeightMm: number;
      /** Projected contact area, not the area of an inclined cap. */
      readonly footprintMm2: number;
    }
  | {
      readonly kind: "Rejected";
      readonly reason:
        | "Request"
        | "Registration"
        | "InvalidMesh"
        | "BudgetExceeded"
        | "Structure"
        | "MissingDeckContact"
        | "MissingFoundationContact"
        | "Intrusion"
        | "Clearance";
      readonly stream?: "geometry" | "collision";
    };

/** The neighbouring planar deck uses this same exact eighth-metre lattice.
 * Signed coordinates never exceed the shared route reader's ±128000 half-mm ticks. */
const aligned = (n: number) => Number.isSafeInteger(n) && n % 125 === 0 && Math.abs(n) <= 64000;
/** @param p - Deserialized tuple. @param valid - Coordinate domain for the call.
 * @returns True only for three actual measurements; mapping an array directly
 * would skip holes in a sparse request before finite lattice arithmetic. */
const triple = (p: unknown, valid: (n: number) => boolean = aligned) =>
  Array.isArray(p) &&
  p.length === 3 &&
  [0, 1, 2].every((i) => {
    const n: unknown = p[i];
    return typeof n === "number" && valid(n);
  });
const local = (id: string) => parseLocalId(id, "");
const feature = (id: string) => parseSymbol("site:" + id, "");
const origin = [0, 0, 0] as const;
const identity = [0, 0, 0, 1] as const;
const supportedFoundationProof = (value: unknown) =>
  value === undefined || value === exactGroundProof;

/** @param request - Deserialized prescription. @returns A bounded cardinal
 * basis, or no basis. Never snap an inexact footprint or move an authorized pad. */
function basis(request: RoadBearingRequest | undefined) {
  if (!request) return;
  const { frame, id, deckId, foundationId, fromMm: a, toMm: b, widthMm, groundMm } = request;
  const names = [frame, id, deckId, foundationId];
  try {
    for (const name of names) parseDurableId(name, "");
  } catch {
    return;
  }
  if (
    new Set(names).size !== 4 ||
    !triple(a) ||
    !triple(b) ||
    !aligned(widthMm) ||
    !aligned(widthMm / 2) ||
    widthMm < 750 ||
    widthMm > 16000 ||
    !aligned(groundMm) ||
    !supportedFoundationProof(request.foundationProof) ||
    !["column", "abutment"].includes(request.kind)
  )
    return;
  const along = a[2] === b[2] ? 0 : 2;
  const across = along === 0 ? 2 : 0;
  const run = b[along] - a[along],
    length = Math.abs(run),
    rise = b[1] - a[1];
  const top = Math.min(a[1], b[1]);
  // Stock limits, not an engineering rating. A 1.625 m minimum leaves
  // 125 mm between the two 750 mm shoulder assemblies. Cap length,
  // width and height bound this local edition; the topology planner can
  // impose smaller spans and grades but cannot expand its domain.
  if (
    a[across] !== b[across] ||
    length < 750 ||
    length > 12000 ||
    Math.abs(rise) > length ||
    top - groundMm < 1625 ||
    Math.max(a[1], b[1]) - groundMm > 48000 ||
    Math.abs(a[across]) + widthMm / 2 > 64000
  )
    return;
  const direction = Math.sign(run);
  // Rotate both horizontal axes, even for negative travel. Mirroring only
  // one axis reverses the normal on the foot, including its actual collider.
  const point = (u: number, h: number, v: number): Vec3 =>
    along === 0
      ? [a[0] + direction * u, h, a[2] + direction * v]
      : [a[0] - direction * v, h, a[2] + direction * u];
  return { request, along, across, direction, length, rise, top, point } as const;
}
type Basis = NonNullable<ReturnType<typeof basis>>;

type Corners = readonly [Vec3, Vec3, Vec3, Vec3];
/** A section in millimetres. Only the final one follows the registered grade. */
interface Ring {
  /** Slot of the band below this section; the first section owns the foot. */
  readonly slot: LocalId;
  readonly points: Corners;
}

/** @param b - Verified frame. @param level - Requested visual detail; physics
 * always uses the near profile. @returns Ordered cross-sections. The 125 mm
 * raised collars are visible only on the near shaft; medium retains the
 * two-stage cast haunches. Far replaces those with direct ruled transitions.
 * Every supplementary ring is on the outer side of the coarser section. */
function sections(b: Basis, level: 0 | 1 | 2): Ring[] {
  const { request: r, length, point, top } = b;
  const half = r.widthMm / 2,
    ground = r.groundMm;
  // Hold at least half the cross-section through the load path. At the
  // smallest 750 mm span this gives a 500 mm web, not a zero-width post.
  // Recess each face by one quarter of its horizontal dimension,
  // rounded down on the 125 mm grid. The cast stock limits are three
  // ticks longitudinal and six lateral; retaining walls keep both cheeks.
  const du = Math.min(375, 125 * Math.floor(length / 500));
  const dv = r.kind === "column" ? Math.min(750, 125 * Math.floor(r.widthMm / 500)) : 0;
  const rings: Ring[] = [];
  const ring = (slot: string, h: number, u = 0, v = 0, last = h) => {
    const w = half - v;
    rings.push({
      slot: local(slot),
      points: [
        point(u, h, -w),
        point(u, h, w),
        point(length - u, last, w),
        point(length - u, last, -w),
      ],
    });
  };
  // The intermediate bevel is offset toward the exterior by at most
  // 125 mm per axis from the line between the two coarse vertices.
  const bevel = (n: number) => Math.max(0, 125 * Math.floor((n - 125) / 250));
  // Each end has 250 mm of solid flange, 250 mm of transition and
  // (near only) a 250 mm relief. A single 125 mm tick at the midpoint of
  // each relief gives the collar a two-sided chamfer without extra caps.
  ring("bedding", ground);
  ring("footing", ground + 250);
  if (level < 2) ring("haunch", ground + 375, bevel(du), bevel(dv));
  ring("haunch", ground + 500, du, dv);
  if (level === 0) {
    ring(r.kind, ground + 625, du - 125, Math.max(0, dv - 125));
    ring(r.kind, ground + 750, du, dv);
    ring(r.kind, top - 750, du, dv);
    ring(r.kind, top - 625, du - 125, Math.max(0, dv - 125));
  }
  ring(r.kind, top - 500, du, dv);
  if (level < 2) ring("corbel", top - 375, bevel(du), bevel(dv));
  ring("corbel", top - 250);
  ring("cap", r.fromMm[1], 0, 0, r.toMm[1]);
  return rings;
}

/** One convex exterior panel; corners index a welded collision section. */
interface Panel {
  readonly slot: LocalId;
  readonly vertices: readonly [number, number, number, number];
}

/** @param rings - Lowest to highest. @returns All outward faces. No buried caps
 * between levels can hide a missing wall or cause an interior collision. */
function panels(rings: readonly Ring[]): Panel[] {
  const result: Panel[] = [{ slot: local("bedding"), vertices: [3, 2, 1, 0] }];
  for (const [i, ring] of rings.entries()) {
    if (!i) continue;
    for (let j = 0; j < 4; j++) {
      const lower = (i - 1) * 4,
        a = lower + j,
        b = lower + ((j + 1) % 4);
      result.push({ slot: ring.slot, vertices: [a, b, b + 4, a + 4] });
    }
  }
  const end = 4 * (rings.length - 1);
  result.push({ slot: local("soffit-seat"), vertices: [end, end + 1, end + 2, end + 3] });
  return result;
}

/** @param points - Registered coordinates. @param i - Proven construction index.
 * @returns One vertex, never a silently substituted zero. */
function vertex(points: readonly Vec3[], i: number): Vec3 {
  const p = points[i];
  if (!p) throw Error("Incomplete bearing section");
  return p;
}

/** @param p - Panel winding. @param points - Shared millimetre corners.
 * @returns Unit outward vector. Nonuniform plinth and pitch require an actual
 * cross product; the cap's normal is not world up on a sloping underside. */
function normal(p: Panel, points: readonly Vec3[]): Vec3 {
  const [i, j, k] = p.vertices;
  const a = vertex(points, i),
    b = vertex(points, j),
    c = vertex(points, k);
  const x = b[0] - a[0],
    y = b[1] - a[1],
    z = b[2] - a[2],
    u = c[0] - a[0],
    v = c[1] - a[1],
    w = c[2] - a[2];
  const nx = y * w - z * v,
    ny = z * u - x * w,
    nz = x * v - y * u,
    scale = Math.hypot(nx, ny, nz);
  return [nx / scale, ny / scale, nz / scale];
}

/** @param source - One level, in face order. @returns A minimal partition;
 * the whole index range of each material feature has exactly one owner. */
function partition(source: readonly Panel[]): SurfaceRange[] {
  const parts: SurfaceRange[] = [];
  for (const [i, p] of source.entries()) {
    const last = parts.at(-1);
    if (last?.slot === p.slot)
      parts[parts.length - 1] = { ...last, indexCount: last.indexCount + 6 };
    else parts.push({ slot: p.slot, firstIndex: i * 6, indexCount: 6 });
  }
  return parts;
}

/** @param b - Bounded approved dimensions, not a force calculation.
 * @returns Stable part names, optically opaque material bindings, physical
 * aperture references and exact per-tier upper bounds for raw draw bytes. */
function description(b: Basis) {
  const { request: r, length, along, direction, rise } = b;
  const features = [
    // ID, semantic type, physical material, parent reference frame. The
    // load-bearing core owns two cast transitions; end interfaces belong
    // to the components they touch. All use the same local survey axes.
    ["bedding", "BeddingPlane", "Grout", "footing"],
    ["footing", "SpreadFooting", "Concrete", "haunch"],
    ["haunch", "Plinth", "Concrete", r.kind],
    [r.kind, r.kind === "column" ? "Pier" : "Abutment", "Concrete", undefined],
    ["corbel", "PierHead", "Concrete", r.kind],
    ["cap", "BearingCap", "Steel", "corbel"],
    ["soffit-seat", "SoffitSeat", "Steel", "cap"],
  ] as const;
  const parts: AssetPart[] = [],
    slots: SurfaceSlot[] = [];
  for (const [key, type, material, parent] of features) {
    const id = local(key);
    parts.push({
      id,
      type: feature(type),
      ...(parent ? { parent: local(parent) } : {}),
      pose: { position: origin, rotation: identity },
    });
    slots.push({
      id,
      part: id,
      substance: feature(material),
      appearance: feature("bearing." + material),
      optical: { kind: "opaque" },
    });
  }
  // Rotate +Y towards the actual top normal. The pitch angle lies in
  // [-pi/4,pi/4], so the positive half-angle cosine is never singular.
  const theta = (direction * Math.atan2(rise, length)) / 2;
  const c = Math.cos(theta),
    s = Math.sin(theta);
  const centre = (height: number): Vec3 => {
    const p = b.point(length / 2, height, 0);
    return [p[0] / 1000, p[1] / 1000, p[2] / 1000];
  };
  const attachments: AttachmentPort[] = [
    {
      id: local("foundation"),
      part: local("bedding"),
      contract: feature("GroundSeat"),
      version: 1,
      tolerance: 0,
      required: true,
      pose: { position: centre(r.groundMm), rotation: [1, 0, 0, 0] },
    },
    {
      id: local("underside"),
      part: local("soffit-seat"),
      contract: feature("DeckSeat"),
      version: 1,
      tolerance: 0,
      required: true,
      pose: {
        position: centre((r.fromMm[1] + r.toMm[1]) / 2),
        rotation: along === 0 ? [0, 0, s, c] : [-s, 0, 0, c],
      },
    },
  ];
  // One panel is 4 XYZ + 4 normal triples (96 B) and six Uint16 indices.
  // A 125 mm deviation on each transverse axis fits inside 177 mm.
  const lods: AssetLod[] = [46, 30, 22].map((count, level) => ({
    level,
    deviation: level === 0 ? 0 : level === 1 ? 0.177 : 0.18,
    maxTriangles: count * 2,
    maxBytes: count * 108,
    exactParts: parts.map((p) => p.id),
    ports: attachments.map((p) => p.id),
  }));
  return { parts, slots, attachments, lods };
}

/** @param request - Pinned prescription. @param level - Near, medium or far.
 * @returns One draw with flat normals plus a welded, independently indexed
 * static contact mesh. No foundation witness is manufactured here. */
export function buildRoadBearing(request: RoadBearingRequest, level: 0 | 1 | 2 = 0): RoadBearing {
  const b = basis(request);
  if (!b || ![0, 1, 2].includes(level)) throw RangeError("Unsupported road bearing");
  const rings = sections(b, level),
    faces = panels(rings);
  const points = rings.flatMap((r) => r.points);
  const positions = new Float32Array(12 * faces.length),
    normals = new Float32Array(positions.length);
  const indices = new Uint16Array(6 * faces.length);
  for (const [i, panel] of faces.entries()) {
    const n = normal(panel, points),
      off = 4 * i;
    for (const [j, index] of panel.vertices.entries()) {
      const [x, y, z] = vertex(points, index);
      positions.set([x / 1000, y / 1000, z / 1000], 3 * (off + j));
      normals.set(n, 3 * (off + j));
    }
    indices.set([off, off + 1, off + 2, off, off + 2, off + 3], 6 * i);
  }
  const physical = level === 0 ? rings : sections(b, 0);
  const casing = level === 0 ? faces : panels(physical);
  const contacts = new Uint16Array(6 * casing.length);
  for (const [i, p] of casing.entries()) {
    const [a, c, d, e] = p.vertices;
    contacts.set([a, c, e, c, d, e], 6 * i);
  }
  return {
    version: roadBearingVersion,
    id: request.id,
    frame: request.frame,
    deckId: request.deckId,
    foundationId: request.foundationId,
    ...description(b),
    level,
    geometry: {
      id: local("road-bearing"),
      positions,
      normals,
      indices,
      mapping: { kind: "triplanar", metresPerUnit: 1 },
      surfaces: partition(faces),
    },
    collision: {
      positions: Float32Array.from(
        physical.flatMap((r) => r.points.flat()),
        (mm) => mm / 1000,
      ),
      indices: contacts,
    },
  };
}

/** @param mesh - Actual indexed materialization. @param data - Validated triangles in 0.5 mm ticks.
 * @param rings - Required structural envelope for this stream.
 * @param draw - When present, the real visual attribute and semantic bindings.
 * @returns Whether every exterior panel is present. Both triangle diagonals
 * are legal, but two triangles omitting adjacent corners overlap and leave
 * another part unsupported. Comparisons use exact positions, not a byte hash. */
function complete(
  mesh: RouteMesh,
  data: readonly Face[],
  rings: readonly Ring[],
  draw?: GeometryBatch,
) {
  const skin = panels(rings),
    points = rings.flatMap((r) => r.points);
  if (
    data.length !== 2 * skin.length ||
    mesh.positions.length !== 3 * (draw ? skin.length * 4 : points.length) ||
    // This stock transfers compact, owned arrays. Do not count the size
    // of a small view while actually transferring a much larger store.
    !(mesh.indices instanceof Uint16Array) ||
    mesh.indices.byteLength !== mesh.indices.buffer.byteLength ||
    mesh.positions.byteLength !== mesh.positions.buffer.byteLength ||
    new Set(mesh.indices).size * 3 !== mesh.positions.length
  )
    return false;
  if (
    draw &&
    (draw.id !== "road-bearing" ||
      !(draw.normals instanceof Float32Array) ||
      !(draw.normals.buffer instanceof ArrayBuffer) ||
      draw.normals.length !== draw.positions.length ||
      draw.normals.byteLength !== draw.normals.buffer.byteLength ||
      draw.skin !== undefined ||
      draw.colors !== undefined ||
      draw.surfaces.length !== 7 ||
      canonicalJson(draw.surfaces) !== canonicalJson(partition(skin)) ||
      draw.mapping.kind !== "triplanar" ||
      draw.mapping.metresPerUnit !== 1)
  )
    return false;
  for (const [i, p] of skin.entries()) {
    const n = normal(p, points);
    let omitted = -1;
    for (let j = 0; j < 2; j++) {
      const t = data[i * 2 + j];
      if (!t) return false;
      const corner = t.points.map((pt) =>
        p.vertices.findIndex((v) => {
          const q = vertex(points, v);
          return pt[0] === q[0] * 2 && pt[1] === q[1] * 2 && pt[2] === q[2] * 2;
        }),
      );
      const [a, b, c] = corner;
      if (a === undefined || b === undefined || c === undefined || Math.min(a, b, c) < 0)
        return false;
      // Exactly one turn through the cyclic vertex order is outward.
      if (((b - a + 4) % 4) + ((c - b + 4) % 4) + ((a - c + 4) % 4) !== 4) return false;
      const missing = 6 - a - b - c;
      if (!j) omitted = missing;
      else if (Math.abs(omitted - missing) !== 2) return false;
      if (draw)
        for (let k = 0; k < 3; k++) {
          const index = draw.indices[6 * i + 3 * j + k];
          if (index === undefined) return false;
          for (const axis of [0, 1, 2] as const) {
            const actual = draw.normals[index * 3 + axis];
            // Only unit direction storage gets a Float32 tolerance. A position
            // error of even one half-mm tick is never an acceptable air gap.
            if (
              actual === undefined ||
              !Number.isFinite(actual) ||
              Math.abs(actual - n[axis]) > 1e-6
            )
              return false;
          }
        }
    }
  }
  return true;
}

/** @param faces - A bounded road contributor, not the open terrain patch.
 * @returns True for one closed, orientable, positive-volume shell. Match
 * geometric edges, not buffer indices: the visible stock splits flat normals.
 * A detached patch under a floating lane cannot impersonate its underside. */
function closedDeck(faces: readonly Face[]) {
  const edges = new Map<string, number>(),
    used = new Set<string>();
  const next = faces.map(() => [] as number[]);
  let volume = 0n;
  for (const [i, f] of faces.entries()) {
    const [a, b, c] = f.points;
    // Six times the signed tetrahedral volume about the frame origin.
    // Individual terms at the frame limit can exceed Number's exact range.
    for (const k of [0, 1, 2] as const) volume += BigInt(a[k]) * BigInt(f.normal[k]);
    for (const [p, q] of [
      [a, b],
      [b, c],
      [c, a],
    ] as const) {
      const x = p.join(","),
        y = q.join(","),
        key = x + "/" + y,
        reverse = y + "/" + x;
      if (used.has(key)) return false;
      used.add(key);
      const other = edges.get(reverse);
      if (other === undefined) edges.set(key, i);
      else {
        edges.delete(reverse);
        next[i]?.push(other);
        next[other]?.push(i);
      }
    }
  }
  if (edges.size || volume <= 0n) return false;
  const reached = new Set([0]);
  for (const i of reached) for (const j of next[i] ?? []) reached.add(j);
  return reached.size === faces.length;
}

/** @param b - Requested shoe. @param faces - Measured external contributor.
 * @param deck - True for the sloping underside, false for the ground seat.
 * @returns Exact signed coverage plus non-penetration over the **whole**
 * footprint. No endpoint ray or coincident triangle area can substitute.
 * In the deck case Y' is proportional to (expected height − actual height).
 * Keeping the XZ determinant for winding lets coverage require the original
 * downward face, although the height predicate now reads Y' ≤ 0. */
function contact(
  b: Basis,
  faces: readonly Face[],
  deck: boolean,
  scale: FoundationScale = meshLimits.ticksPerMetre,
) {
  const { request: r, along, across, length, rise, direction } = b;
  const a = r.fromMm,
    c = r.toMm;
  const limits = (axis: 0 | 2) =>
    axis === across
      ? ([2 * a[axis] - r.widthMm, 2 * a[axis] + r.widthMm] as const)
      : ([2 * Math.min(a[axis], c[axis]), 2 * Math.max(a[axis], c[axis])] as const);
  const [left, right] = limits(0),
    [back, front] = limits(2);
  const rect = foundationRect({ x0: left, x1: right, z0: back, z1: front }, scale);
  const { x0, x1, z0, z1 } = rect;
  const plane = deck ? 0 : foundationTicks(2 * r.groundMm, scale);
  const warp = ([x, y, z]: Vec3): Vec3 => [
    x,
    (2 * a[1] - y) * length + rise * direction * ((along === 0 ? x : z) - 2 * a[along]),
    z,
  ];
  const surfaces: Face[] = [];
  for (const f of faces) {
    if (f.max[0] < x0 || f.min[0] > x1 || f.max[2] < z0 || f.min[2] > z1) continue;
    let patch = f;
    if (deck) {
      const [p, q, t] = f.points;
      const points = [warp(p), warp(q), warp(t)] as const;
      const heights = points.map((v) => v[1]);
      patch = {
        points,
        normal: f.normal,
        min: [f.min[0], Math.min(...heights), f.min[2]],
        max: [f.max[0], Math.max(...heights), f.max[2]],
      };
    }
    if (!respectsPatchHeight(patch, rect, plane, "atMost")) return "Intrusion";
    surfaces.push(patch);
  }
  return covers(surfaces, {
    normal: 1,
    sign: deck ? -1 : 1,
    plane,
    u: 0,
    v: 2,
    u0: x0,
    u1: x1,
    v0: z0,
    v1: z1,
  });
}

/** @param p - Reserved vehicle, pedestrian or utility clearance.
 * @returns Whether a strictly positive open volume can be measured in this frame.
 * Unlike construction vertices, reservations may use every integral millimetre. */
function validVolume(p: BearingClearance | undefined) {
  if (!p) return false;
  const valid = (v: Vec3) => triple(v, (n) => Number.isSafeInteger(n) && Math.abs(n) <= 64000);
  return (
    valid(p.minMm) && valid(p.maxMm) && ([0, 1, 2] as const).every((i) => p.minMm[i] < p.maxMm[i])
  );
}

/** @param b - Verified basis. @param stock - Complete measured near-profile
 * shell, independently certified before this test. @param region - Protected prism.
 * @returns True on positive-volume intersection. Testing triangles alone misses
 * a clearance entirely enclosed by the support. Conversely the outer bounding
 * box alone falsely blocks an open shoulder beside the narrower shaft.
 *
 * Adjacent horizontal rectangles are concentric and nested. The greatest
 * section within a clipped elevation interval occurs at one of its ends.
 * Evaluate the four strict inequalities there without division. At the last
 * band the vertical sides are fixed and the top is a plane; its maximum lies
 * at the higher of the two clipped longitudinal limits. */
function occupied(b: Basis, stock: readonly Ring[], region: BearingClearance) {
  const lo = region.minMm,
    hi = region.maxMm;
  const { along, across, length, rise, direction, request: r } = b;
  const span = (ring: Ring, k: 0 | 2) => {
    const a = ring.points[0][k],
      c = ring.points[2][k];
    return [Math.min(a, c), Math.max(a, c)] as const;
  };
  for (let i = 1; i < stock.length; i++) {
    const bottom = stock[i - 1],
      top = stock[i];
    if (!bottom || !top) throw Error("Incomplete bearing shell");
    const y0 = bottom.points[0][1];
    if (hi[1] <= y0) continue;
    if (i === stock.length - 1) {
      const [left, right] = span(bottom, across);
      if (hi[across] <= left || lo[across] >= right) continue;
      const [a, c] = span(bottom, along);
      const start = Math.max(a, lo[along]),
        end = Math.min(c, hi[along]);
      if (start >= end) continue;
      const x = rise * direction > 0 ? end : start;
      if ((r.fromMm[1] - lo[1]) * length + rise * direction * (x - r.fromMm[along]) > 0)
        return true;
      continue;
    }
    const y1 = top.points[0][1];
    if (lo[1] >= y1) continue;
    const size = (section: Ring) =>
      Math.abs(section.points[0][0] - section.points[2][0]) +
      Math.abs(section.points[0][2] - section.points[2][2]);
    const y = size(top) > size(bottom) ? Math.min(y1, hi[1]) : Math.max(y0, lo[1]);
    const hit = (k: 0 | 2) => {
      const [a, c] = span(bottom, k),
        [d, e] = span(top, k);
      return (
        (a - hi[k]) * (y1 - y) + (d - hi[k]) * (y - y0) < 0 &&
        (c - lo[k]) * (y1 - y) + (e - lo[k]) * (y - y0) > 0
      );
    };
    if (hit(0) && hit(2)) return true;
  }
  return false;
}

/** @param request - Independently authorized prescription. @param stock - Actual
 * support contributor, with resident render and welded contact buffers.
 * @param survey - Registered upper/lower sources and explicitly reserved volumes.
 * @returns A local geometric witness only. A terrain sample, simulated soil
 * strength, city name or a claim that the bridge exists is never an input. */
export function verifyRoadBearing(
  request: RoadBearingRequest,
  stock: RoadBearing | undefined,
  survey: RoadBearingSurvey | undefined,
): RoadBearingVerification {
  const b = basis(request);
  if (!b) return { kind: "Rejected", reason: "Request" };
  const deck = survey?.deck,
    ground = survey?.foundation;
  if (
    !stock ||
    !survey ||
    !deck ||
    !ground ||
    ![roadBearingVersion].includes(stock.version) ||
    stock.frame !== request.frame ||
    deck.frame !== request.frame ||
    ground.frame !== request.frame ||
    stock.id !== request.id ||
    deck.id !== request.deckId ||
    ground.id !== request.foundationId ||
    stock.deckId !== deck.id ||
    stock.foundationId !== ground.id ||
    !["soil", "foundation"].includes(ground.kind) ||
    ![0, 1, 2].includes(stock.level) ||
    !Array.isArray(survey.clearances)
  )
    return { kind: "Rejected", reason: "Registration" };
  if (survey.clearances.length > 64) return { kind: "Rejected", reason: "BudgetExceeded" };
  const reservations: readonly BearingClearance[] = survey.clearances;
  for (const box of reservations)
    if (!validVolume(box)) return { kind: "Rejected", reason: "Request" };
  const physical = sections(b, 0);
  try {
    const { parts, slots, lods, attachments } = stock;
    if (
      parts.length !== 7 ||
      slots.length !== 7 ||
      lods.length !== 3 ||
      attachments.length !== 2 ||
      canonicalJson({ parts, slots, attachments, lods }) !== canonicalJson(description(b))
    )
      return { kind: "Rejected", reason: "Structure" };
    let usedFine = false;
    for (const stream of ["geometry", "collision"] as const) {
      const native = readFaces(stock[stream], origin);
      if (typeof native === "string") return { kind: "Rejected", reason: native, stream };
      const draw = stream === "geometry" ? stock.geometry : undefined;
      if (!complete(stock[stream], native, draw ? sections(b, stock.level) : physical, draw))
        return { kind: "Rejected", reason: "Structure", stream };
      for (const upper of [false, true]) {
        const read = upper
          ? readFaces(deck[stream], origin)
          : readBearingFoundation(ground[stream], request.foundationProof === exactGroundProof);
        if (typeof read === "string") return { kind: "Rejected", reason: read, stream };
        const groundRead = "faces" in read;
        const faces = groundRead ? read.faces : read;
        if (groundRead && isFineFoundation(read)) usedFine = true;
        if (upper && !closedDeck(faces))
          return { kind: "Rejected", reason: "MissingDeckContact", stream };
        const evidence = contact(b, faces, upper, groundRead ? read.scale : undefined);
        if (evidence === "Budget") return { kind: "Rejected", reason: "BudgetExceeded", stream };
        if (evidence === "Intrusion") return { kind: "Rejected", reason: "Intrusion", stream };
        if (evidence !== "Covered")
          return {
            kind: "Rejected",
            reason: upper ? "MissingDeckContact" : "MissingFoundationContact",
            stream,
          };
      }
    }
    // A marked receipt must actually require the explicit proof. It is not
    // another way to interpret already representable historical witnesses.
    if (usedFine !== (request.foundationProof === exactGroundProof))
      return { kind: "Rejected", reason: "Registration" };
    if (reservations.some((p) => occupied(b, physical, p)))
      return { kind: "Rejected", reason: "Clearance" };
  } catch {
    return { kind: "Rejected", reason: "InvalidMesh" };
  }
  return {
    kind: "Verified",
    bearing: request.id,
    deck: deck.id,
    foundation: ground.id,
    foundationKind: ground.kind,
    minHeightMm: b.top - request.groundMm,
    footprintMm2: b.length * request.widthMm,
  };
}

/** The director may leave the foundation elevation unspecified. The signed
 * survey determines eligible flat seats; it does not round the soil or create
 * an artificial foundation in a hole. Sloped or wavy beds remain unsupported
 * by this version of the stock. */
export type UnfixedBearingSeat = Omit<RoadBearingRequest, "groundMm" | "foundationProof">;

export type BearingSeat =
  | { readonly kind: "Measured"; readonly request: RoadBearingRequest }
  | {
      readonly kind: "Rejected";
      readonly reason:
        | "Registration"
        | "InvalidMesh"
        | "BudgetExceeded"
        | "MissingFoundationContact";
    };

type Land = RoadBearingSurvey["foundation"];
const maxCandidateSeats = 8;

/** @param base - Bounded cardinal shoe profile with explicit footprint and cap.
 * @param land - Both independently retained meshes, already scoped by the host.
 * @returns One exact seat for existing flat-bearing stock, without running
 * the full deck verifier. Do not interpret this as a placement grant or
 * collision-ready bearing; ordinary remeasurement must still run. */
export function measureBearingSeat(
  base: UnfixedBearingSeat,
  land: Land,
  signal?: AbortSignal,
  groundRead: "legacy" | "allow-fine" | "only-fine" = "legacy",
): BearingSeat {
  signal?.throwIfAborted();
  if (
    Object.hasOwn(base, "foundationProof") ||
    land.frame !== base.frame ||
    land.id !== base.foundationId ||
    !["soil", "foundation"].includes(land.kind) ||
    !triple(base.fromMm) ||
    !triple(base.toMm) ||
    !aligned(base.widthMm / 2) ||
    base.widthMm < 750 ||
    base.widthMm > 16000
  )
    return { kind: "Rejected", reason: "Registration" };
  const g = readBearingFoundation(land.geometry, groundRead !== "legacy");
  if (typeof g === "string") return { kind: "Rejected", reason: g };
  const c = readBearingFoundation(land.collision, groundRead !== "legacy");
  if (typeof c === "string") return { kind: "Rejected", reason: c };
  const fine = isFineFoundation(g) || isFineFoundation(c);
  if (groundRead === "only-fine" && !fine)
    return { kind: "Rejected", reason: "MissingFoundationContact" };
  const x0 = 2 * Math.min(base.fromMm[0], base.toMm[0]),
    x1 = 2 * Math.max(base.fromMm[0], base.toMm[0]),
    z0 = 2 * Math.min(base.fromMm[2], base.toMm[2]),
    z1 = 2 * Math.max(base.fromMm[2], base.toMm[2]);
  const alongX = x0 !== x1;
  if (alongX === (z0 !== z1)) return { kind: "Rejected", reason: "Registration" };
  const stock = {
    x0: x0 - (alongX ? 0 : base.widthMm),
    x1: x1 + (alongX ? 0 : base.widthMm),
    z0: z0 - (alongX ? base.widthMm : 0),
    z1: z1 + (alongX ? base.widthMm : 0),
  };
  const renderRect = foundationRect(stock, g.scale);
  const nativeRect = foundationRect(stock, c.scale);
  const intersects = (f: Face, rect: typeof stock) =>
    f.max[0] > rect.x0 && f.min[0] < rect.x1 && f.max[2] > rect.z0 && f.min[2] < rect.z1;
  const heights = new Set<number>();
  // A possible horizontal seat has an upward face at exactly that plane in
  // both streams. Use physical materialization, never an inferred world height.
  for (const face of g.faces) {
    if (!intersects(face, renderRect) || face.normal[1] <= 0 || face.min[1] !== face.max[1])
      continue;
    const elevation = foundationElevationMm(face.min[1], g.scale);
    if (!aligned(elevation)) continue;
    heights.add(elevation);
    if (heights.size > maxCandidateSeats) return { kind: "Rejected", reason: "BudgetExceeded" };
  }
  const collisionHeights = new Set<number>();
  for (const face of c.faces) {
    const elevation = foundationElevationMm(face.min[1], c.scale);
    if (
      heights.has(elevation) &&
      intersects(face, nativeRect) &&
      face.normal[1] > 0 &&
      face.min[1] === face.max[1]
    )
      collisionHeights.add(elevation);
  }
  for (const groundMm of [...heights].sort((a, b) => b - a)) {
    signal?.throwIfAborted();
    if (!collisionHeights.has(groundMm)) continue;
    const request: RoadBearingRequest = {
      ...base,
      groundMm,
      ...(fine && { foundationProof: exactGroundProof }),
    };
    const frame = basis(request);
    if (!frame) continue;
    const visual = contact(frame, g.faces, false, g.scale);
    const solid = visual === "Covered" ? contact(frame, c.faces, false, c.scale) : undefined;
    if (visual === "Budget" || solid === "Budget")
      return { kind: "Rejected", reason: "BudgetExceeded" };
    if (visual === "Covered" && solid === "Covered") return { kind: "Measured", request };
  }
  return { kind: "Rejected", reason: "MissingFoundationContact" };
}
