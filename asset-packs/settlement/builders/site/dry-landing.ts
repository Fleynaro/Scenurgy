import { covers, type FacePatch } from "@scenurgy/generation/routes/coverage";
import { obstructs, type Face, type Point, type RouteMesh } from "@scenurgy/generation/routes/mesh";
import { sitePathLiftM, sitePedestrian, type SitePlan } from "../../site/model";
import { literalScale, literalTick } from "../../transport/literal-faces";
import { hasFrontage } from "./frontage";
import { siteRangeBehavior } from "./optics";
import type { SiteGeometry, SitePoint, Stock } from "./stream";
import { sitePose } from "../../site/contact";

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

/** A manifest declares only these fixed SI controls, never a World pose,
 * clearance result or external executable reader. */
export function validWalkApproach(raw: unknown): raw is DryLandingProfile {
  if (!raw || typeof raw !== "object" || Array.isArray(raw) || Object.keys(raw).length !== 3)
    return false;
  const { widthM, headroomM, runM } = raw as Record<string, unknown>;
  const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
  return (
    finite(widthM) &&
    finite(headroomM) &&
    finite(runM) &&
    widthM >=
      2 * (sitePedestrian.radius + sitePedestrian.skinMetres + sitePedestrian.lateralMarginM) &&
    widthM < 3 &&
    headroomM >= sitePedestrian.height + 2 * sitePedestrian.skinMetres &&
    headroomM <= 3 &&
    runM >= 0.4 &&
    runM <= 2
  );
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
type IndexedTriangle = readonly [SitePoint, SitePoint, SitePoint];
type PlateMatch = { readonly faces: readonly IndexedTriangle[]; readonly found: boolean[] };

/** Stable construction slot, not a semantic capability alias or a permit. */
export const walkApproachPart = "frontage.dry-landing";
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
  readonly plate?: PlateMatch;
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
const margin = 2 ** -15;
const plateOrder = [
  [0, 1, 2],
  [0, 2, 3],
] as const;

function plateCorners(u: number, y: number, v: number, half: number, p: DryLandingProfile) {
  const rim = Math.fround(v + half),
    finish = Math.fround(rim - p.runM),
    floor = Math.fround(y),
    road = Math.fround(y + sitePathLiftM);
  const left = Math.fround(u - p.widthM / 2 - margin),
    right = Math.fround(u + p.widthM / 2 + margin);
  const corners = [
    [left, floor, finish],
    [left, road, rim],
    [right, road, rim],
    [right, floor, finish],
  ] as const;
  return { corners, rim, finish, floor, road, left, right };
}

function directionsFor(dx: number, dz: number) {
  return {
    align: ([x, y, z]: SitePoint): SitePoint => [dz * x - dx * z, y, dx * x + dz * z],
    outward: ([u, y, v]: SitePoint): SitePoint => [dz * u + dx * v, y, -dx * u + dz * v],
  };
}

/** Emit only on a caller-approved dry frontage in the already verified local
 * stock frame. This is authentic construction; a separate reader must still
 * verify that it joins the actual ground/path and that nothing blocks it. */
export function emitWalkApproach(frame: Stock, depth: number, profile: DryLandingProfile) {
  const k = frame.yaw / (Math.PI / 2);
  if (!Number.isInteger(k)) throw Error("Walk approach requires cardinal frame");
  const direction = directions[((k % 4) + 4) % 4];
  if (!direction) throw Error("Unsupported walk approach frame");
  const { align, outward } = directionsFor(direction[0], direction[1]);
  const [u, y, v] = align(frame.origin);
  const { corners } = plateCorners(u, y, v, depth * 0.5, profile);
  frame.mesh.face(
    frame.owner,
    walkApproachPart,
    "stone",
    0xa5a499,
    corners.map(outward),
    undefined,
    undefined,
    true,
    { kind: "opaque" },
    true,
  );
}

/** Winding matters. Index start within one oriented triangle does not. */
function takePlate(triangle: IndexedTriangle, match: PlateMatch) {
  for (const [i, expected] of match.faces.entries()) {
    if (
      expected.some((_, j) =>
        expected.every((p, k) => {
          const q = triangle[(j + k) % 3];
          return !!q && p.every((n, axis) => n === q[axis]);
        }),
      )
    ) {
      if (match.found[i]) return "duplicate";
      match.found[i] = true;
      return "matched";
    }
  }
  return "absent";
}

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
  style: "ground" | "path" | "obstacle" | "nonrigid" | "plate" | "owner-contact" | null,
  scan: Scanned,
): Failed | undefined {
  const { indices, positions } = mesh;
  if (
    !(positions instanceof Float32Array) ||
    !(indices instanceof Uint16Array || indices instanceof Uint32Array) ||
    !(positions.buffer instanceof ArrayBuffer) ||
    !(indices.buffer instanceof ArrayBuffer) ||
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
    if (scan.plate && (style === "plate" || style === "owner-contact")) {
      const matched = takePlate([a, b, c], scan.plate);
      if (matched === "matched") continue;
      if (matched === "duplicate" || style === "plate") return "InvalidStream";
    }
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
  return inspectDryLanding(plan, source, owner, profile, false);
}

/** Require the same plate in owner-attributed near/far and independent rigid
 * delivery. A missing, retagged, offset, flipped or repeated face cannot pass.
 * Still read-only; only the host can supply the exact accepted stock recipe. */
export function verifyBuiltDryLanding(
  plan: SitePlan,
  source: DryLandingSource,
  owner: string,
  profile: DryLandingProfile,
): DryLandingResult {
  return inspectDryLanding(plan, source, owner, profile, true);
}

function inspectDryLanding(
  plan: SitePlan,
  source: DryLandingSource,
  owner: string,
  profile: DryLandingProfile,
  requireBuilt: boolean,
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

  const { align, outward } = directionsFor(direction[0], direction[1]);
  const pose = sitePose(p, step);
  const centre = plan.size * step * 0.5;
  const [u, y, v] = align([pose.x - centre, p.y, pose.z - centre]);
  const {
    corners,
    rim: rimM,
    finish: finishM,
    floor: floorM,
    road: roadM,
    left,
    right,
  } = plateCorners(u, y, v, (p.depth * step) / 2, profile);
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
    ...(requireBuilt && {
      plate: {
        faces: plateOrder.map(([a, b, c]) => [corners[a], corners[b], corners[c]]),
        found: [false, false],
      },
    }),
  };
  const owners = new Set(plan.placed.map(({ id }) => id));
  const expected = owners.size;
  const verifyCover = () =>
    (scan.plate?.found.some((found) => !found) ? "Coverage" : undefined) ??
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
          const approved = requireBuilt && part.owner === owner && part.part === walkApproachPart;
          if (approved && (!mode.solid || !mode.opaque)) return refused("InvalidStream", tier);
          const style = approved
            ? "plate"
            : part.owner === null &&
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
      scan.plate?.found.fill(false);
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
        contact.owner === null
          ? null
          : requireBuilt && contact.owner === owner
            ? "owner-contact"
            : "obstacle",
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
  const plate = {
    positions: Float32Array.from(corners.flatMap(outward)),
    indices: Uint16Array.of(0, 1, 2, 0, 2, 3),
  };
  return { kind: "Measured", owner, floorM, roadM, widthM: right - left, plate };
}
