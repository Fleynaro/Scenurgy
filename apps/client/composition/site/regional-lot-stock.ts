import {
  canonicalHash,
  parseDurableId,
  type DurableId,
  type PlanarBounds,
  type Vec3,
} from "@scenurgy/contracts";
import { covers } from "@scenurgy/generation/routes/coverage";
import {
  respectsPatchHeight,
  type HorizontalPatch,
  type RouteMesh,
} from "@scenurgy/generation/routes/mesh";
import { siteRangeBehavior, type Cell, type SiteGeometry } from "@scenurgy/settlement-pack";
import {
  frontierPacketBytes,
  frontierSide,
  materializeMeasuredPlacedStock,
  siteChartPointMm,
} from "@scenurgy/settlement-pack/frontier";
import type { SiteInstallation } from "@scenurgy/settlement-pack/specialists";
import {
  literalFaces,
  literalScale,
  literalTick,
} from "@scenurgy/settlement-pack/transport/literal-exact";
import {
  buildMeasuredPavementJoin,
  verifyMeasuredPavementJoin,
} from "@scenurgy/settlement-pack/transport/literal-transition";
import type { AssetBinding, WorldJournal } from "@scenurgy/world";
import { fingerprint } from "../../rendering/site/display-hash";
import { readPlacedStockSurfaces } from "../../rendering/site/physical-surfaces";
import { sheetBytes, sheetHashes, type Sheet } from "../../rendering/site/transport/streams";
import type {
  inspectRegionalCandidateBearing,
  RegionalBearingServices,
  VerifiedRegionalFrontage,
} from "./regional-bearing";
import { restoreRaisedFrontageForLot, restoreRegionalFrontage } from "./regional-frontage";
import {
  measureLotSole,
  prepareRetainedLotSeat,
  sameLotSole,
  type RaisedLotLimits,
} from "./regional-lot-bearing";

const streams = ["geometry", "collision"] as const;
const levels = ["near", "far"] as const;
const award = 1_800_000;
const walkPart = "frontage.walk";
const windowMetres = 4;
type Turn = 0 | 1 | 2 | 3;
const axes = [0, 1, 2] as const;
type Rot = (x: number, z: number) => Cell;
const forward: readonly [Rot, Rot, Rot, Rot] = [
  (x, z) => [x, z],
  (x, z) => [z, -x],
  (x, z) => [-x, -z],
  (x, z) => [-z, x],
];
const inverse = [0, 3, 2, 1] as const;
const reason = (
  why:
    | "IncompleteContext"
    | "Unsupported"
    | "Stale"
    | "SiteStock"
    | "Ground"
    | "Aperture"
    | "Overlap"
    | "BudgetExceeded",
) => ({ kind: "Unresolved", reason: why }) as const;

/** Quarter-turn sign/swizzle in small metric frames only. The old World
 * origin and destination are subtracted in exact signed millimetres first. */
function localShift(source: Cell, target: Cell, turn: Turn) {
  const t = forward[inverse[turn]];
  const dx = (source[0] - target[0]) / 1000;
  const dz = (source[1] - target[1]) / 1000;
  return (x: number, z: number) => t(x + dx, z + dz);
}

function reframe(m: RouteMesh, t: Rot): RouteMesh {
  const positions = m.positions.slice();
  for (let i = 0; i < positions.length; i += 3) {
    const [x, z] = t(Number(m.positions[i]), Number(m.positions[i + 2]));
    positions[i] = x;
    positions[i + 2] = z;
  }
  return { positions, indices: m.indices };
}

function rebase(s: Sheet, t: Rot): Sheet {
  return { geometry: reframe(s.geometry, t), collision: reframe(s.collision, t) };
}

/** For a side attachment first inspect the assigned, already independently
 * verified native building apron. A model front datum is not a surface. */
function apron(geometry: SiteGeometry) {
  let height: number | undefined,
    rim = -Infinity,
    faces = 0;
  for (const batch of geometry.batches)
    for (const run of batch.parts) {
      if (run.part !== walkPart) continue;
      faces += run.faceCount;
      for (let j = 3 * run.firstFace; j < 3 * (run.firstFace + run.faceCount); j++) {
        const i = 3 * Number(batch.indices[j]);
        const z = batch.positions[i + 2],
          y = batch.positions[i + 1];
        if (z === undefined || y === undefined || !Number.isFinite(z + y)) return;
        height ??= y;
        if (height !== y) return;
        rim = Math.max(rim, z);
      }
    }
  if (faces !== 2 || height === undefined || !Number.isFinite(rim)) return;
  return [0, height, rim] as const;
}

/** Extract only the six original indexed apron corners while checking their
 * actual solid attribution. The complete visible stock keeps its original
 * provider arrays; the bounded splice does not need a second copy of a house.
 * Source Z extrema are independently read from every complete stock mesh. */
function actualApron(geometry: SiteGeometry, contact: RouteMesh, owner: string): Sheet | undefined {
  const fromDraw: number[] = [],
    fromSolid: number[] = [];
  let native = 0;
  for (const b of geometry.batches)
    for (const part of b.parts) {
      if (part.owner !== owner) return;
      const solid = siteRangeBehavior(b, part).solid;
      const corners = 3 * part.faceCount;
      if (part.part === walkPart) {
        if (!solid || corners + fromDraw.length / 3 > 6) return;
        for (let i = 0; i < corners; i++) {
          const opt = 3 * Number(b.indices[3 * part.firstFace + i]);
          const nativeAt = 3 * Number(contact.indices[native + i]);
          for (const axis of axes) {
            const value = b.positions[opt + axis],
              physical = contact.positions[nativeAt + axis];
            if (value === undefined || value !== physical || !Number.isFinite(value)) return;
            fromDraw.push(value);
            fromSolid.push(physical);
          }
        }
      }
      if (solid) native += corners;
    }
  if (native !== contact.indices.length || fromDraw.length !== 18) return;
  return {
    geometry: {
      positions: Float32Array.from(fromDraw),
      indices: Uint16Array.from([0, 1, 2, 3, 4, 5]),
    },
    collision: {
      positions: Float32Array.from(fromSolid),
      indices: Uint16Array.from([0, 1, 2, 3, 4, 5]),
    },
  };
}

function aabb(meshes: readonly RouteMesh[]) {
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (const mesh of meshes)
    for (const v of mesh.indices)
      for (const i of axes) {
        const p = Number(mesh.positions[v * 3 + i]);
        if (!Number.isFinite(p) || Math.abs(p) > 48) return;
        min[i] = Math.min(min[i], p);
        max[i] = Math.max(max[i], p);
      }
  if (![...min, ...max].every(Number.isFinite) || !axes.every((i) => min[i] < max[i])) return;
  return { min, max };
}

function box2(x0: number, z0: number, x1: number, z1: number): HorizontalPatch | undefined {
  const keys = [x0, z0, x1, z1].map(literalTick);
  const [a, b, c, d] = keys;
  if (a === undefined || b === undefined || c === undefined || d === undefined || a >= c || b >= d)
    return;
  return { x0: a, z0: b, x1: c, z1: d };
}

/** Compare the entire actual foundation extent and connector against both
 * retained streams. Splitting keeps the common exact coverage cap in place;
 * no holes can be hidden by a bounding box, individual ray, or nearby pad. */
function supportsLot(surface: Sheet, b: NonNullable<ReturnType<typeof aabb>>, signal: AbortSignal) {
  const whole = box2(b.min[0], b.min[2], b.max[0], b.max[2]);
  if (!whole) return false;
  for (const stream of streams) {
    const observed = literalFaces(surface[stream], whole, 8192);
    if (typeof observed === "string") return false;
    for (let x = b.min[0]; x < b.max[0]; x += windowMetres)
      for (let z = b.min[2]; z < b.max[2]; z += windowMetres) {
        signal.throwIfAborted();
        const box = box2(
          x,
          z,
          Math.min(b.max[0], x + windowMetres),
          Math.min(b.max[2], z + windowMetres),
        );
        if (
          !box ||
          observed.faces.some((f) => !respectsPatchHeight(f, box, 0, "level")) ||
          covers(observed.faces, {
            normal: 1,
            sign: 1,
            plane: 0,
            u: 0,
            v: 2,
            u0: box.x0,
            u1: box.x1,
            v0: box.z0,
            v1: box.z1,
          }) !== "Covered"
        )
          return false;
      }
  }
  return true;
}

type RetainedRoad = NonNullable<Awaited<ReturnType<typeof restoreRegionalFrontage>>>;
const reopenedRoad = new WeakMap<object, RetainedRoad>();

/** The same authenticated source already measured by a cold lot read.
 * Normal authoring never caches a candidate as retained road evidence. */
export const retainedRoadForLot = (checked: object) => reopenedRoad.get(checked);

/**
 * Reopen the exact committed edge, select only its authenticated held plot,
 * instantiate the actual installed supplier and meet that port with an
 * independently supported two-measured-end ramp. No old cutter is used.
 * This measurement output is not authoring authority or a claimed interior.
 */
export async function measureRegionalLot(
  world: WorldJournal,
  kit: SiteInstallation,
  road: DurableId,
  services: RegionalBearingServices,
  signal: AbortSignal,
  recovered?: AssetBinding,
  retaining?: RaisedLotLimits,
) {
  const { head, view } = world.snapshot();
  const current = () => !signal.aborted && world.head() === head && world.read() === view;
  const retained = retaining
    ? await restoreRaisedFrontageForLot(world, kit, road, services, signal, recovered)
    : await restoreRegionalFrontage(world, kit, road, services, signal, true, recovered);
  signal.throwIfAborted();
  if (!current()) return reason("Stale");
  if (!retained?.lotSource || !retained.roadTiers || !retained.roadOriginMm || !retained.liveClaims)
    return reason("IncompleteContext");
  const { lotSource: ground, liveClaims, frontage, roadTiers, roadOriginMm } = retained;
  const keys = await canonicalHash({
    road,
    plot: ground.lot.item.id,
    hold: retained.used.obligation,
  });
  const result = await measureLotConstruction(
    kit,
    {
      ground,
      frontage,
      roadTiers,
      roadOriginMm,
      road,
      terrainOwner: retained.witness.owner,
      frame: retained.asset.frame,
      roadDigest: retained.asset.recipe.digest,
      lot: parseDurableId("regionparcel:" + keys, ""),
      approach: parseDurableId("regionparcel-ramp:" + keys, ""),
      allowance: ground.holdBudget,
      ...(retaining && { retaining }),
    },
    current,
    signal,
  );
  if (result.kind !== "Measured") return result;
  const measured = { ...result, road: retained.asset, old: retained.used, claims: liveClaims };
  if (recovered && current()) reopenedRoad.set(measured, retained);
  return measured;
}

/** Exact independently verified footprint of the regional walkway receiver. */
export const regionalLotWalkEnvelope = Object.freeze({ widthMm: 1000, headroomMm: 2000 });

type ProposedBearing = Extract<
  Awaited<ReturnType<typeof inspectRegionalCandidateBearing>>,
  { kind: "BearingCandidate" }
>;

/** Prepare the genuine same registered lot, ramp and aperture before any
 * durable owner exists. Trial identifiers only keep the separation of
 * indexed structures in the independent geometry verifier.
 * @param kit - Exact signed edition. @param bearing - Checked detached road/soil.
 * @param current - Original read still live. @param signal - Trial lifetime.
 * @param allowance - Bytes remaining after metering the road.
 * @param retaining - Optional exact raised profile matching the already measured road.
 * @returns Physical proof, never a valid SDK binding or World request. */
export async function measureRegionalCandidateLot(
  kit: SiteInstallation,
  bearing: ProposedBearing,
  current: () => boolean,
  signal: AbortSignal,
  allowance: number,
  retaining?: RaisedLotLimits,
) {
  const { candidate, tract, frontage, lotSource: ground, evidence } = bearing;
  const [near, far] = bearing.layouts;
  if (!tract || !frontage || !ground || !near || !far || !!retaining !== !!bearing.embedded)
    return reason("IncompleteContext");
  const keys = await canonicalHash({ bearing: bearing.digest, plot: ground.lot.item.id });
  return measureLotConstruction(
    kit,
    {
      ground,
      frontage,
      roadTiers: [near.stock.layer, far.stock.layer],
      roadOriginMm: evidence.originMm,
      road: candidate,
      terrainOwner: tract,
      frame: ground.frame,
      roadDigest: bearing.digest,
      lot: parseDurableId("regiontrial-parcel:" + keys, ""),
      approach: parseDurableId("regiontrial-ramp:" + keys, ""),
      allowance,
      ...(retaining && { retaining }),
    },
    current,
    signal,
  );
}

/**
 * Prepare the same real raised Buildings stock against checked but not yet
 * published pavement. The geometric-seal input uses the verified shape
 * digest (not a recipe digest derived from an as-yet unadmitted command).
 * No proposed road is ever inserted into a temporary World.
 */
export async function measureRaisedPairLot(
  kit: SiteInstallation,
  hold: DurableId,
  road: DurableId,
  bearing: Pick<
    ProposedBearing,
    "tract" | "frontage" | "lotSource" | "layouts" | "digest" | "embedded"
  > & { readonly evidence: Pick<ProposedBearing["evidence"], "originMm"> },
  limits: RaisedLotLimits,
  current: () => boolean,
  signal: AbortSignal,
  allowance: number,
) {
  const { tract, frontage, lotSource: ground, evidence } = bearing;
  const [near, far] = bearing.layouts;
  if (!bearing.embedded || !tract || !frontage || !ground || !near || !far)
    return reason("IncompleteContext");
  const keys = await canonicalHash({ road, plot: ground.lot.item.id, hold });
  return measureLotConstruction(
    kit,
    {
      ground,
      frontage,
      roadTiers: [near.stock.layer, far.stock.layer],
      roadOriginMm: evidence.originMm,
      terrainOwner: tract,
      frame: ground.frame,
      road,
      roadDigest: bearing.digest,
      lot: parseDurableId("regionparcel:" + keys, ""),
      approach: parseDurableId("regionparcel-ramp:" + keys, ""),
      allowance,
      retaining: limits,
    },
    current,
    signal,
  );
}

interface DryLotConstructionInput {
  readonly ground: NonNullable<ProposedBearing["lotSource"]>;
  readonly frontage: VerifiedRegionalFrontage;
  readonly roadTiers: readonly [Sheet, Sheet];
  readonly roadOriginMm: Cell;
  readonly road: DurableId;
  readonly terrainOwner: DurableId;
  readonly frame: DurableId;
  readonly roadDigest: string;
  readonly lot: DurableId;
  readonly approach: DurableId;
  readonly allowance: number;
  readonly retaining?: RaisedLotLimits;
}

/** Use identical stock, tolerances and immutable source checks in authoring
 * and in bounded qualification. No occupancy or grant is issued here.
 * @param kit - Exact installed native recipes. @param input - Already measured inputs.
 * @param current - Source fence. @param signal - Preparation lifetime. */
async function measureLotConstruction(
  kit: SiteInstallation,
  {
    ground,
    frontage,
    roadTiers,
    roadOriginMm,
    road,
    terrainOwner,
    frame,
    roadDigest,
    lot,
    approach,
    allowance,
    retaining,
  }: DryLotConstructionInput,
  current: () => boolean,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  if (!current()) return reason("Stale");
  // Historical lot delivery still certifies only the original level ground.
  // The independently opted-in retaining path has no terrain edit authority.
  if (!retaining && ground.flatLevelM !== 0) return reason("Unsupported");
  const item = ground.lot.item;
  const row = kit.stock.form(item.form);
  if (!row?.verify || !row.entrance)
    return { ...reason("SiteStock"), stage: "registered", form: item.form };
  const turn = item.turn;
  const chart = ground.chart;
  const originMm = siteChartPointMm(chart, [2 * item.at[0] + 1, 2 * item.at[1] + 1]);
  if (!originMm) return reason("Unsupported");
  const rotate = forward[turn];
  const routeOut = rotate(0, -1);
  if (routeOut[0] !== frontage.outward[0] || routeOut[1] !== frontage.outward[1])
    return reason("Aperture");
  const roadFrame = localShift(roadOriginMm, originMm, turn);
  const [nearX, nearZ] = localShift(
    [frontage.worldMm[0], frontage.worldMm[2]],
    originMm,
    turn,
  )(0, 0);
  // Normalize signed zero from the quarter-turn before sealing an endpoint
  // that must survive canonical JSON byte for byte.
  const from: Vec3 = [nearX || 0, frontage.worldMm[1] / 1000, nearZ || 0];
  if (from[0] !== 0 || from[2] <= (item.depth * chart.pitchMm) / 2000) return reason("Aperture");
  const soilFrame = localShift(ground.nativeMm, originMm, turn);
  const soil = rebase(ground.ground, soilFrame);
  const pitch = chart.pitchMm / 1000;
  const pageLow = (0.5 - frontierSide / 2) * pitch;
  const pageHigh = pageLow + frontierSide * pitch;
  const materialBudget = Math.min(ground.holdBudget, award, allowance);
  const raw = [];
  let charge = sheetBytes(soil) + sheetBytes(ground.ground);
  for (const detail of levels) {
    const delivered = materializeMeasuredPlacedStock(
      item,
      pitch,
      ground.seed,
      kit.stock,
      detail,
      materialBudget - charge,
    );
    if (delivered === "BudgetExceeded")
      return { ...reason("BudgetExceeded"), stage: "emitted", detail, charge };
    if (!delivered) return { ...reason("SiteStock"), stage: "emitted", form: item.form, detail };
    const { geometry, slotBytes } = delivered;
    const target = apron(geometry);
    if (!target) return reason("Aperture");
    const read = await readPlacedStockSurfaces(geometry, item, signal, materialBudget - charge);
    if (!current()) return reason("Stale");
    const hit = read?.contacts[0];
    if (!hit || hit.owner !== item.id)
      return { ...reason("SiteStock"), stage: "indexed", form: item.form, detail };
    const door = actualApron(geometry, hit, item.id);
    const body = aabb([...geometry.batches, hit]);
    if (!door || !body || body.max[2] !== target[2]) return reason("Aperture");
    charge +=
      frontierPacketBytes(geometry) +
      slotBytes +
      hit.positions.byteLength +
      hit.indices.byteLength +
      sheetBytes(door);
    if (charge > materialBudget) return reason("BudgetExceeded");
    raw.push({ detail, target, geometry, hit, door, body });
  }
  const [close, distant] = raw;
  if (!close || !distant || close.target.some((n, i) => n !== distant.target[i]))
    return reason("Aperture");
  let support: Extract<ReturnType<typeof prepareRetainedLotSeat>, { kind: "Seated" }> | undefined;
  if (retaining) {
    // Freeze the recipient's actual downward base independently in both
    // representations and both streams before moving it vertically.
    const base = measureLotSole(close.geometry.batches, close.body.min[1]);
    if (
      !base ||
      raw.some(({ geometry, hit, body }) => {
        const visible = measureLotSole(geometry.batches, body.min[1]);
        const native = measureLotSole([hit], body.min[1]);
        return !visible || !native || !sameLotSole(base, visible) || !sameLotSole(base, native);
      })
    )
      return { ...reason("Ground"), stage: "native-sole" };
    const [a, b] = soilFrame(pageLow, pageLow);
    const [c, d] = soilFrame(pageHigh, pageHigh);
    const page = box2(Math.min(a, c), Math.min(b, d), Math.max(a, c), Math.max(b, d));
    if (!page) return reason("IncompleteContext");
    const seated = prepareRetainedLotSeat(
      frame,
      base,
      close.target,
      from,
      soil,
      page,
      retaining,
      signal,
    );
    if (seated.kind === "Unresolved")
      return {
        ...reason(seated.stage === "original-coverage" ? "IncompleteContext" : "Ground"),
        stage: "retained-seat",
        diagnostics: seated,
      };
    support = seated;
    charge += sheetBytes(support.plate);
    if (charge > materialBudget) return reason("BudgetExceeded");
  }
  const built = [];
  for (const [i, source] of raw.entries()) {
    const approachStock = roadTiers[i];
    if (!approachStock) return reason("Aperture");
    const { detail, hit } = source;
    let geometry = source.geometry;
    if (support) {
      // These are freshly emitted private stock buffers, not old signed
      // page data or an installed immutable provider asset. Translate both
      // independent outputs identically without another full native copy.
      for (const mesh of [...geometry.batches, hit])
        for (let j = 1; j < mesh.positions.length; j += 3)
          mesh.positions[j] = Number(mesh.positions[j]) + support.shift;
      const at = ([x, y, z]: Vec3): Vec3 => [x, Math.fround(y + support.shift), z];
      const extent = ({ min, max }: SiteGeometry["bounds"]) => ({ min: at(min), max: at(max) });
      geometry = {
        ...geometry,
        bounds: extent(geometry.bounds),
        owners: geometry.owners.map((owner) => ({ ...owner, bounds: extent(owner.bounds) })),
      };
    }
    const target = support ? apron(geometry) : source.target;
    const door = support ? actualApron(geometry, hit, item.id) : source.door;
    if (!target || !door) return reason("Aperture");
    if (support) {
      const level = support.section.topMm / 1000;
      const expected = { ...support.bearing, level: level * literalScale };
      const visible = measureLotSole(geometry.batches, level);
      const native = measureLotSole([hit], level);
      if (
        target[1] !== support.targetY ||
        !visible ||
        !native ||
        !sameLotSole(expected, visible) ||
        !sameLotSole(expected, native)
      )
        return { ...reason("Ground"), stage: "retained-contact" };
    }
    const request = {
      frame,
      owner: approach,
      bedM: (support?.bedMm ?? 0) / 1000,
      fromM: from,
      toM: target,
      ...regionalLotWalkEnvelope,
      gradePermille: retaining?.gradePermille ?? 150,
      ...(support &&
        retaining && {
          embedded: {
            maxExposedMm: retaining.maxExposedMm,
            maxBuriedMm: retaining.maxBuriedMm,
          },
        }),
    };
    const survey = {
      from: { id: road, frame: request.frame, ...rebase(approachStock, roadFrame) },
      to: { id: lot, frame: request.frame, ...door },
      foundation: { id: terrainOwner, frame: request.frame, ...soil },
      obstacles: [],
    };
    const join = buildMeasuredPavementJoin(request, survey, signal);
    if (join.kind !== "Verified")
      return { ...reason("Aperture"), evidence: { from, target, joint: join } };
    const checked = verifyMeasuredPavementJoin(request, survey, join.stock, signal);
    if (checked.kind !== "Verified")
      return { ...reason("Aperture"), evidence: { from, target, joint: checked } };
    charge += sheetBytes(join.stock) + (support ? sheetBytes(door) : 0);
    if (charge > materialBudget) return reason("BudgetExceeded");
    built.push({
      detail,
      target,
      geometry,
      contact: hit,
      apron: door,
      join: join.stock,
      hash: await canonicalHash({
        draw: await fingerprint(geometry),
        native: await sheetHashes({ geometry: door.geometry, collision: hit }),
        joint: await sheetHashes(join.stock),
      }),
    });
  }
  const [near, far] = built;
  if (!near || !far || !current()) return reason("IncompleteContext");
  // Different visible tiers may simplify shape, but must expose the exact
  // same local apron at the far end of this single authoritative contact.
  if (near.target.some((n, i) => n !== far.target[i])) return reason("Aperture");
  const bounds = aabb(
    built.flatMap(({ geometry, contact, join }) => [
      ...geometry.batches,
      contact,
      join.geometry,
      join.collision,
      ...(support ? [support.plate.geometry, support.plate.collision] : []),
    ]),
  );
  if (!bounds || (!support && !supportsLot(soil, bounds, signal))) return reason("Ground");
  // Check continuous occupation against every other visible or solid object
  // in the actual authenticated ownerless page. The explicitly mated road is
  // separate. Objects or missing pages never impersonate vacant land.
  const xs = [bounds.min[0], bounds.max[0]],
    zs = [bounds.min[2], bounds.max[2]];
  const corners = xs.flatMap((x) => zs.map((z) => rotate(x, z)));
  const nativeX = (originMm[0] - ground.nativeMm[0]) / 1000;
  const nativeZ = (originMm[1] - ground.nativeMm[1]) / 1000;
  const x0 = nativeX + Math.min(...corners.map((p) => p[0]));
  const z0 = nativeZ + Math.min(...corners.map((p) => p[1]));
  const x1 = nativeX + Math.max(...corners.map((p) => p[0]));
  const z1 = nativeZ + Math.max(...corners.map((p) => p[1]));
  if (Math.min(x0, z0) < pageLow || Math.max(x1, z1) > pageHigh)
    return support ? { ...reason("Ground"), stage: "delivery-bounds" } : reason("Ground");
  if (
    ground.obstacles.some(
      ({ span, preserveProjection }) =>
        span.min[0] < x1 &&
        span.max[0] > x0 &&
        span.min[2] < z1 &&
        span.max[2] > z0 &&
        (preserveProjection ||
          (span.min[1] < Math.max(2, bounds.max[1]) &&
            span.max[1] > (support ? bounds.min[1] : 0))),
    )
  )
    return reason("Overlap");
  // Outward integer rounding is relative to the small native frame, then
  // added to exact World millimetres. Touching the road's precise side is
  // permitted; a positive overlap is not.
  const outward = (i: 0 | 1, edge: "min" | "max") => {
    const offset = Math[edge](...corners.map((p) => p[i])) * 1000;
    return (originMm[i] + (edge === "min" ? Math.floor(offset) : Math.ceil(offset))) / 1000;
  };
  const use: PlanarBounds = {
    min: [outward(0, "min"), outward(1, "min")],
    max: [outward(0, "max"), outward(1, "max")],
  };
  const seal = await canonicalHash({
    old: roadDigest,
    port: frontage.digest,
    originMm,
    use,
    turn,
    lot,
    shape: built.map(({ hash }) => hash),
    land: await sheetHashes(soil),
    from,
    to: near.target,
    ...(support &&
      retaining && {
        retaining: {
          limits: retaining,
          section: support.section,
          shift: support.shift,
          bearing: support.bearing,
          plate: await sheetHashes(support.plate),
        },
      }),
  });
  if (!current()) return reason("Stale");
  return {
    kind: "Measured" as const,
    lot,
    item,
    row,
    originMm,
    turn,
    bounds,
    use,
    near,
    far,
    soil,
    roadContact: reframe(roadTiers[0].collision, roadFrame),
    port: frontage,
    from,
    seal,
    charge,
    ...(support && retaining && { retaining: { ...support, limits: retaining } }),
  };
}
