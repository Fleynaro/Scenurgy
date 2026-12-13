import { covers, type FacePatch } from "@scenurgy/generation/routes/coverage";
import { obstructs, type Face, type Point, type RouteMesh } from "@scenurgy/generation/routes/mesh";
import { sitePathLiftM, sitePedestrian, type SitePlan } from "../../site/model";
import { literalScale, literalTick } from "../../transport/literal-faces";
import { hasFrontage } from "./frontage";
import { siteRangeBehavior } from "./optics";
import type { SiteGeometry, SitePoint } from "./stream";

/** A requested dry approach, in metres. The stock's local +Z front determines
 * the frame; a Director cannot nominate an unrelated road rim or a new owner. */
export interface DryLandingProfile {
  /** Full unobstructed width inside the actual road rim, not centreline radius. */
  readonly widthM: number;
  /** Clear height above the worst (higher) road entrance. */
  readonly headroomM: number;
  /** Descent distance inward from the road, entirely inside the graded parcel. */
  readonly runM: number;
}

export interface DryLandingContact extends RouteMesh {
  /** Local, accepted Site owner, including null for the survey ground. */
  readonly owner: string | null;
}
export interface DryLandingSource {
  /** Independently verified indexed optical input at each existing Site LOD. */
  readonly near: SiteGeometry;
  readonly far: SiteGeometry;
  /** Independently prepared near rigid input, not a list of visible triangles. */
  readonly contacts: readonly DryLandingContact[];
}
export type DryLandingResult =
  | {
      readonly kind: "Measured";
      readonly owner: string;
      readonly floorM: number;
      readonly roadM: number;
      readonly widthM: number;
      /** Candidate draw/contact plate in the exact original survey frame.
       * No installed construction pin, native body or permission to place. */
      readonly plate: RouteMesh;
    }
  | {
      readonly kind: "Refused";
      readonly reason: "Scope" | "Coverage" | "Obstruction" | "InvalidStream" | "Budget";
      readonly stream?: "near" | "far" | "contact";
    };

type Failed = Extract<DryLandingResult, { kind: "Refused" }>["reason"];
type Scanned = {
  readonly ground: Face[];
  readonly paved: Face[];
  readonly bounds: {
    readonly min: Point;
    readonly max: Point;
  };
  readonly road: number;
  readonly soil: number;
  readonly rim: number;
  readonly framePoint: (p: SitePoint) => SitePoint;
  count: number;
};

const metreLimit = 24;
// Shared examination quota across three actual streams. Overfull local meshes
// return Budget rather than dropping a possible blocking neighbor.
const maxFaces = 220000;
const directions = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
] as const;
const roadCollarM = 0.14;
const insideBeyondRestM = 0.06;

/** @param p - Exact XYZ coordinates (no approximate metre→tick snapping). */
function tickPoint(p: SitePoint): Point | undefined {
  const [x, y, z] = p.map(literalTick);
  return x !== undefined && y !== undefined && z !== undefined ? [x, y, z] : undefined;
}

/** Read each triangle's actual semantic/rigid membership and independently
 * test the projected full width. Tick positions are exact finite binary
 * coordinates; the bounded rectangle cover works over rational edge tracks.
 * @param mesh - A complete indexed range on one inspected stream.
 * @param from - Inclusive index ordinal. @param to - Exclusive index ordinal.
 * @param style - Null denotes verified native contact. For draws, one actual
 * run names ground/path or reports another possibly solid/opaque occurrence.
 * @param scan - Shared local coordinate and compact surface accumulator. */
function examine(
  mesh: RouteMesh,
  from: number,
  to: number,
  style: "ground" | "path" | "obstacle" | "nonrigid" | null,
  scan: Scanned,
): Failed | undefined {
  const { indices, positions } = mesh;
  if (
    !(positions instanceof Float32Array) ||
    !(indices instanceof Uint16Array || indices instanceof Uint32Array) ||
    !Number.isInteger(from) ||
    !Number.isInteger(to) ||
    from < 0 ||
    to > indices.length ||
    (to - from) % 3 ||
    from >= to ||
    positions.length % 3
  )
    return "InvalidStream";
  scan.count += (to - from) / 3;
  if (scan.count > maxFaces || positions.length > maxFaces * 9) return "Budget";
  if (style === "nonrigid") return;
  const { bounds, framePoint } = scan;
  const decode = (i: number): SitePoint | undefined => {
    const at = Number(indices[i]) * 3;
    const point: SitePoint = [
      Number(positions[at]),
      Number(positions[at + 1]),
      Number(positions[at + 2]),
    ];
    return point.every(Number.isFinite) ? framePoint(point) : undefined;
  };
  for (let i = from; i < to; i += 3) {
    const a = decode(i),
      b = decode(i + 1),
      c = decode(i + 2);
    if (!a || !b || !c) return "InvalidStream";
    const lo = [
      Math.min(a[0], b[0], c[0]),
      Math.min(a[1], b[1], c[1]),
      Math.min(a[2], b[2], c[2]),
    ] as const;
    const hi = [
      Math.max(a[0], b[0], c[0]),
      Math.max(a[1], b[1], c[1]),
      Math.max(a[2], b[2], c[2]),
    ] as const;
    // Bound conversion and exact clipping only to triangles that can
    // contribute here. Distant/water faces cannot increase the proof budget.
    if (
      !([0, 1, 2] as const).every((k) =>
        literalAxisOverlap(lo[k], hi[k], bounds.min[k], bounds.max[k]),
      )
    )
      continue;
    const p = tickPoint(a),
      q = tickPoint(b),
      r = tickPoint(c),
      min = tickPoint(lo),
      max = tickPoint(hi);
    if (!p || !q || !r || !min || !max) return "InvalidStream";
    const ny =
      BigInt(q[2] - p[2]) * BigInt(r[0] - p[0]) - BigInt(q[0] - p[0]) * BigInt(r[2] - p[2]);
    const face: Face = {
      points: [p, q, r],
      min,
      max,
      normal: [0, ny > 0n ? 1 : ny < 0n ? -1 : 0, 0],
    };
    if (
      (style === null || style === "ground") &&
      min[1] === scan.soil &&
      max[1] === scan.soil &&
      ny > 0n
    )
      scan.ground.push(face);
    else if (
      (style === null || style === "path") &&
      min[1] === scan.road &&
      max[1] === scan.road &&
      min[2] >= scan.rim &&
      ny > 0n
    )
      scan.paved.push(face);
    else if (obstructs(face, { ...bounds, alongAxis: 2, omitUpperX: false })) return "Obstruction";
    if (scan.ground.length + scan.paved.length > 96) return "Budget";
  }
  return undefined;
}

/** Filter in floating point before exact integer work, without rounding input. */
function literalAxisOverlap(lo: number, hi: number, min: number, max: number) {
  // literalTick's scale is also the inverse conversion in literal mesh inputs.
  // Compare at this exact binary scale before integer representability checks.
  return hi * literalScale >= min && lo * literalScale <= max;
}

function coverage(
  scan: Scanned,
  y: number,
  from: number,
  to: number,
  stream: Face[],
): Failed | undefined {
  const area: FacePatch = {
    normal: 1,
    sign: 1,
    plane: y,
    u: 0,
    v: 2,
    u0: scan.bounds.min[0],
    u1: scan.bounds.max[0],
    v0: from,
    v1: to,
  };
  const checked = covers(stream, area);
  return checked === "Budget" ? "Budget" : checked === "Missing" ? "Coverage" : undefined;
}

/** Propose a single freestanding access plate from exact existing local Site
 * sources. Both old surfaces and all neighboring owners remain unchanged.
 * This detached measurement does not authorize construction or accept a
 * renderer's bounds, a road paint, or a couple of sample rays as floor proof.
 * @param plan - Accepted local Site plan in its centred metre frame.
 * @param source - Both actual draw tiers plus a complete independent native
 * contact view. Caller retains source authentication and commit authority.
 * @param owner - Existing measured local stock identity, not a builder ID.
 * @param profile - Positive width, clearance, and linear descent inside its own parcel.
 * @returns Measured plate only if every full support rectangle is covered and
 * there is no conflicting solid or opaque face in the clear approach. */
export function measureDryLanding(
  plan: SitePlan,
  source: DryLandingSource,
  owner: string,
  profile: DryLandingProfile,
): DryLandingResult {
  const refused = (reason: Failed, stream?: "near" | "far" | "contact"): DryLandingResult => ({
    kind: "Refused",
    reason,
    ...(stream && { stream }),
  });
  const p = plan.placed.find((row) => row.id === owner),
    direction = p && directions[p.turn],
    step = plan.cellSize,
    { widthM, headroomM, runM } = profile;
  if (
    !p ||
    !direction ||
    p.support !== "land" ||
    p.bay ||
    p.joint ||
    !hasFrontage(p, plan) ||
    ![widthM, headroomM, runM, step].every(Number.isFinite) ||
    step < 1 ||
    step > 10 ||
    plan.size > 48 ||
    widthM <
      2 * (sitePedestrian.radius + sitePedestrian.skinMetres + sitePedestrian.lateralMarginM) ||
    widthM > Math.min(3, p.width * step) ||
    headroomM < sitePedestrian.height + 2 * sitePedestrian.skinMetres ||
    headroomM > 3 ||
    runM < 0.4 ||
    runM > 2 ||
    runM > step / 2 ||
    (p.depth * step) / 2 > metreLimit
  )
    return refused("Scope");

  const [dx, dz] = direction;
  const align = ([x, y, z]: SitePoint): SitePoint => [dz * x - dx * z, y, dx * x + dz * z];
  const outward = ([u, y, v]: SitePoint): SitePoint => [dz * u + dx * v, y, -dx * u + dz * v];
  const metre = (i: number) => (i + 0.5 - plan.size * 0.5) * step;
  const [u, , v] = align([metre(p.at[0]), p.y, metre(p.at[1])]);
  const rimM = Math.fround(v + (p.depth * step) / 2);
  const finishM = Math.fround(rimM - runM);
  const floorM = Math.fround(p.y),
    roadM = Math.fround(p.y + sitePathLiftM);
  // Pad the two limits outward by one worst-case local Float32 allowance.
  // We test this actual width, not a bound rounded inward to fit the patch.
  const margin = 2 ** -15;
  const left = Math.fround(u - widthM / 2 - margin),
    right = Math.fround(u + widthM / 2 + margin);
  const start = tickPoint([left, floorM, Math.fround(v - insideBeyondRestM)]),
    stop = tickPoint([
      right,
      Math.fround(roadM + headroomM + margin),
      Math.fround(rimM + roadCollarM),
    ]);
  const rim = literalTick(rimM),
    road = literalTick(roadM);
  // Ground capsules see local surface angle as well as wheel/base grade.
  const grade = (roadM - floorM) / (rimM - finishM),
    stride = sitePedestrian.stepMetres / 2;
  if (
    !start ||
    !stop ||
    rim === undefined ||
    road === undefined ||
    !(roadM > floorM) ||
    !(finishM > v) ||
    !(right - left >= widthM) ||
    stride * grade + sitePedestrian.radius * (Math.hypot(1, grade) - 1) >
      stride * sitePedestrian.maxGrade
  )
    return refused("Scope");
  const scan: Scanned = {
    bounds: { min: start, max: stop },
    framePoint: align,
    soil: start[1],
    rim,
    road,
    ground: [],
    paved: [],
    count: 0,
  };
  const owners = new Set(plan.placed.map(({ id }) => id));
  const expected = owners.size;
  const verifyCover = () =>
    coverage(scan, start[1], start[2], rim, scan.ground) ??
    coverage(scan, road, rim, stop[2], scan.paved);
  try {
    for (const [tier, mesh] of [
      ["near", source.near],
      ["far", source.far],
    ] as const) {
      if (
        mesh.detail !== tier ||
        mesh.coverage.firstRow !== 0 ||
        mesh.coverage.endRow !== plan.size ||
        mesh.coverage.size !== plan.size ||
        mesh.coverage.cellSize !== step ||
        mesh.owners.length !== expected ||
        new Set(mesh.owners.map(({ id }) => id)).size !== expected ||
        !mesh.owners.every(({ id }) => owners.has(id))
      )
        return refused("InvalidStream", tier);
      for (const batch of mesh.batches) {
        let cursor = 0;
        for (const part of batch.parts) {
          const from = 3 * part.firstFace;
          const to = from + 3 * part.faceCount;
          if (from !== cursor || (part.owner !== null && !owners.has(part.owner)))
            return refused("InvalidStream", tier);
          const mode = siteRangeBehavior(batch, part);
          const style =
            part.owner === null &&
            mode.solid &&
            mode.opaque &&
            (part.part === "ground" || part.part === "path")
              ? part.part
              : mode.solid || mode.opaque
                ? "obstacle"
                : "nonrigid";
          const issue = examine(batch, from, to, style, scan);
          if (issue) return refused(issue, tier);
          cursor = to;
        }
        if (cursor !== batch.indices.length) return refused("InvalidStream", tier);
      }
      const issue = verifyCover();
      if (issue) return refused(issue, tier);
      scan.ground.length = scan.paved.length = 0;
    }
    if (
      source.contacts.length !== expected + 1 ||
      new Set(source.contacts.map(({ owner: id }) => id)).size !== expected + 1
    )
      return refused("InvalidStream", "contact");
    for (const contact of source.contacts) {
      if (contact.owner !== null && !owners.has(contact.owner))
        return refused("InvalidStream", "contact");
      const issue = examine(
        contact,
        0,
        contact.indices.length,
        contact.owner === null ? null : "obstacle",
        scan,
      );
      if (issue) return refused(issue, "contact");
    }
    const issue = verifyCover();
    if (issue) return refused(issue, "contact");
  } catch {
    return refused("InvalidStream");
  }
  // Upward winding and both boundary edges are explicit. Like the existing
  // building frontage surface, this is an open static panel, not terrain fill.
  const corners: readonly SitePoint[] = [
    [left, floorM, finishM],
    [left, roadM, rimM],
    [right, roadM, rimM],
    [right, floorM, finishM],
  ];
  const plate = {
    positions: Float32Array.from(corners.flatMap(outward)),
    indices: Uint16Array.of(0, 1, 2, 0, 2, 3),
  };
  return { kind: "Measured", owner, floorM, roadM, widthM: right - left, plate };
}
