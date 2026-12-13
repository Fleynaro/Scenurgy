import { canonicalHash, parseDurableId, type DurableId, type Vec3 } from "@scenurgy/contracts";
import { sealNumericMeshBuffer } from "@scenurgy/generation";
import { covers } from "@scenurgy/generation/routes/coverage";
import {
  obstructs,
  respectsPatchHeight,
  type Face,
  type HorizontalPatch,
} from "@scenurgy/generation/routes/mesh";
import type { BearingContributor } from "@scenurgy/settlement-pack/transport/bearing";
import {
  literalFaces,
  literalScale,
  literalTick,
} from "@scenurgy/settlement-pack/transport/literal-exact";
import {
  buildLiteralRoadTransition,
  verifyLiteralRoadTransition,
} from "@scenurgy/settlement-pack/transport/literal-transition";
import { materializeNativeBridgeDeck } from "@scenurgy/settlement-pack/transport/native-road-span";
import { measurePavementEnd } from "@scenurgy/settlement-pack/transport/pavement-end";
import type { AssetBinding } from "@scenurgy/world";
import { sheetHashes } from "../../rendering/site/transport/streams";
import type { readIndexedRoadSite } from "./grade-replay";
import type { NativeBridgeDemand } from "./native-bridge-contract";
import { nominateSitePavementEnd } from "./pavement-ends";

type Axis = 0 | 2;
type Source = NonNullable<Awaited<ReturnType<typeof readIndexedRoadSite>>>;
const streams = ["geometry", "collision"] as const;
const quantum = 125;
const allY = 257 * literalScale;
const maxFaces = 8192;
const sideOf = (axis: Axis): Axis => (axis === 0 ? 2 : 0);
const rectangle = (lo: number, hi: number, a: number, b: number, axis: Axis): HorizontalPatch =>
  axis === 0 ? { x0: lo, x1: hi, z0: a, z1: b } : { x0: a, x1: b, z0: lo, z1: hi };
const patch = (r: HorizontalPatch, plane: number, sign: -1 | 1 = 1) =>
  ({
    normal: 1,
    sign,
    plane,
    u: 0,
    v: 2,
    u0: r.x0,
    u1: r.x1,
    v0: r.z0,
    v1: r.z1,
  }) as const;

/** Project only the positive indexed fluid faces; keep their real independent
 * elevations for the clearance test. Never use water as a solid footing. */
function projection(face: Face): Face {
  const plane = ([x, , z]: Vec3) => [x, 0, z] as const;
  return {
    ...face,
    points: [plane(face.points[0]), plane(face.points[1]), plane(face.points[2])],
    min: plane(face.min),
    max: plane(face.max),
  };
}

const window = (r: HorizontalPatch, axis: Axis) => ({
  min: [r.x0, -allY, r.z0] as const,
  max: [r.x1, allY, r.z1] as const,
  alongAxis: sideOf(axis),
  omitUpperX: false,
});

function bridgeSeat(
  { profile, nextMm }: NonNullable<ReturnType<typeof nominateSitePavementEnd>>,
  topMm: number,
  grade: number,
) {
  const { rimM, axis, outward } = profile;
  const required = Math.max(1500, (Math.abs(topMm - rimM[1] * 1000) * 1000) / grade);
  const point: [number, number, number] = [...nextMm];
  point[axis] = outward * Math.ceil((outward * rimM[axis] * 1000 + required) / quantum) * quantum;
  point[1] = topMm;
  return point;
}

/**
 * Join two measured dry roads over one genuinely wet reach with a level clear
 * span. Both old roads and the wet/soil strata stay owned by the same original
 * Site. The new asset owns the native slab and its two literal approaches.
 * In this edition an absent submerged native bed is an explicit pier refusal,
 * not a reason to install invisible or unsupported feet.
 */
export async function measureNativeWetBridge(
  source: Source,
  terrain: AssetBinding,
  owner: DurableId,
  demand: NativeBridgeDemand,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  const {
    stations: [from, to],
    widthMm,
    headroomMm,
    gradePermille,
    clearanceMm,
    bearingMm,
    slabMm,
    piers,
  } = demand;
  const { plan, sheets, obstructions, wet } = source;
  const { frame } = terrain;
  if (!wet || piers !== 0) return;
  const a = nominateSitePavementEnd(plan, from, widthMm, headroomMm, gradePermille);
  const b = nominateSitePavementEnd(plan, to, widthMm, headroomMm, gradePermille);
  if (!a || !b) return;
  const p = a.profile,
    q = b.profile,
    axis = p.axis,
    side = sideOf(axis),
    base = p.bedM;
  if (
    q.axis !== axis ||
    p.outward !== -q.outward ||
    p.rimM[side] !== q.rimM[side] ||
    base !== q.bedM ||
    base * 1000 < clearanceMm
  )
    return;

  const topMm = base * 1000 + slabMm;
  const endsMm = [
    bridgeSeat(a, topMm, gradePermille),
    bridgeSeat(b, topMm, gradePermille),
  ] as const;
  const runMm = (endsMm[1][axis] - endsMm[0][axis]) * p.outward;
  if (runMm < 2 * bearingMm + 1000 || runMm > 64000) return;
  const half = widthMm / 2000;
  const rims = [p.rimM[axis], q.rimM[axis]].sort((u, v) => u - v);
  const across = [p.rimM[side] - half, p.rimM[side] + half] as const;
  const left = rims[0],
    right = rims[1];
  if (left === undefined || right === undefined) return;
  const full = rectangle(left, right, ...across, axis);
  const clearCeiling = (topMm + headroomMm) / 1000;
  if (
    obstructions.some(
      ({ span }) =>
        span.min[0] < full.x1 &&
        span.max[0] > full.x0 &&
        span.min[2] < full.z1 &&
        span.max[2] > full.z0 &&
        span.min[1] < clearCeiling &&
        span.max[1] > base - clearanceMm / 1000,
    )
  )
    return;

  // The witnessed prism must belong to the original finite survey. Nominate a
  // front-to-back wet band in one connected run, but require actual indexed
  // water coverage across all of its clear width before treating it as wet.
  const { cellSize: pitch, size, tiles } = plan;
  const toCell = (m: number) => m / pitch + size / 2;
  if (
    [full.x0, full.z0].some((n) => toCell(n) < 0) ||
    [full.x1, full.z1].some((n) => toCell(n) > size)
  )
    return;
  for (let z = Math.floor(toCell(full.z0)); z < Math.ceil(toCell(full.z1)); z++)
    for (let x = Math.floor(toCell(full.x0)); x < Math.ceil(toCell(full.x1)); x++) {
      const t = tiles[z * size + x];
      if (!t || t.excluded || t.bridge) return;
    }
  const w0 = Math.floor(toCell(left)),
    w1 = Math.ceil(toCell(right));
  const crossCell = from[side === 0 ? 0 : 1];
  const wetAt = (i: number) =>
    tiles[axis === 0 ? crossCell * size + i : i * size + crossCell]?.water === true;
  const central = Array.from({ length: w1 - w0 }, (_, i) => w0 + i).filter(wetAt);
  const first = central[0],
    last = central.at(-1);
  if (first === undefined || last === undefined || central.length !== last - first + 1) return;
  // A full 0.5 m stripe near the first deepest sample is intentionally
  // independent of the variable shoreline silhouette and remains closed.
  const waterCenter = (Math.floor((first + last) / 2) + 0.5 - size / 2) * pitch;
  const [low, high] =
    endsMm[0][axis] < endsMm[1][axis]
      ? [endsMm[0][axis] / 1000, endsMm[1][axis] / 1000]
      : [endsMm[1][axis] / 1000, endsMm[0][axis] / 1000];
  const bearing = bearingMm / 1000;
  // Keep the hydraulic proof away from both sealed bearing rectangles.
  if (waterCenter - 0.25 < low + bearing || waterCenter + 0.25 > high - bearing) return;
  const tick = (n: number) => literalTick(n);
  const lo = tick(low),
    hi = tick(high),
    l = tick(across[0]),
    r = tick(across[1]),
    groundY = tick(base),
    deckY = tick(topMm / 1000),
    gapY = tick(base - clearanceMm / 1000),
    seat = tick(bearing),
    wetLo = tick(waterCenter - 0.25),
    wetHi = tick(waterCenter + 0.25),
    fromRim = tick(left),
    toRim = tick(right);
  if (
    lo === undefined ||
    hi === undefined ||
    l === undefined ||
    r === undefined ||
    groundY === undefined ||
    deckY === undefined ||
    gapY === undefined ||
    seat === undefined ||
    wetLo === undefined ||
    wetHi === undefined ||
    fromRim === undefined ||
    toRim === undefined
  )
    return;
  const area = rectangle(lo, hi, l, r, axis);
  const footprint = rectangle(fromRim, toRim, l, r, axis);
  const seats = [rectangle(lo, lo + seat, l, r, axis), rectangle(hi - seat, hi, l, r, axis)];
  const fluid = literalFaces(wet.fluid, footprint, maxFaces);
  if (
    typeof fluid === "string" ||
    fluid.faces.some(
      (f) =>
        !respectsPatchHeight(f, area, gapY, "atMost") ||
        seats.some((place) => obstructs(f, window(place, axis))),
    ) ||
    covers(fluid.faces.map(projection), patch(rectangle(wetLo, wetHi, l, r, axis), 0)) !== "Covered"
  )
    return;

  const eyes = [a, b].map(({ profile }) =>
    measurePavementEnd(profile, sheets.path, sheets.ground, signal),
  );
  if (eyes.some((end) => end.kind !== "Measured")) return;
  const built = await materializeNativeBridgeDeck(
    { frame, fromMm: endsMm[0], toMm: endsMm[1], widthMm, depthMm: slabMm },
    signal,
  );
  if (built.kind !== "Built") return;
  const bridge = { id: owner, ...built.layer };
  for (const stream of streams) {
    signal.throwIfAborted();
    const banks = literalFaces(wet.ground[stream], area, maxFaces);
    const old = literalFaces(sheets.path[stream], footprint, maxFaces);
    const deck = literalFaces(bridge[stream], area, maxFaces);
    if (
      typeof banks === "string" ||
      typeof old === "string" ||
      typeof deck === "string" ||
      old.faces.some((f) => obstructs(f, window(footprint, axis))) ||
      banks.faces.some((f) => !respectsPatchHeight(f, area, groundY, "atMost")) ||
      deck.minM[1] !== base ||
      deck.maxM[1] !== topMm / 1000 ||
      seats.some((place) => covers(banks.faces, patch(place, groundY)) !== "Covered") ||
      covers(deck.faces, patch(area, groundY, -1)) !== "Covered" ||
      covers(deck.faces, patch(area, deckY)) !== "Covered"
    )
      return;
  }

  const soil = { id: terrain.owner, frame, ...wet.ground };
  const pavement = { id: terrain.owner, frame, ...sheets.path };
  const joins: BearingContributor[] = [];
  for (const [i, end] of [a, b].entries()) {
    const next = endsMm[i];
    if (!next) return;
    const request = {
      frame,
      owner: parseDurableId(owner + ":joint" + String(i), ""),
      fromM: end.profile.rimM,
      toMm: next,
      widthMm,
      headroomMm,
      gradePermille,
      bedM: base,
    };
    const survey = { from: pavement, to: bridge, foundation: soil, obstacles: [] };
    const join = buildLiteralRoadTransition(request, survey, signal);
    if (
      join.kind !== "Verified" ||
      verifyLiteralRoadTransition(request, survey, join.stock, signal).kind !== "Verified"
    )
      return;
    joins.push(join.stock);
  }
  const [entrance, exit] = joins;
  if (!entrance || !exit) return;
  const parts = { entrance, bridge, exit };
  const fingerprint = await canonicalHash({
    version: "native-wet-clear-span/v1",
    source: terrain.recipe.digest,
    demand,
    seats: [low, high, bearing],
    wetGeometry: await Promise.all([
      sealNumericMeshBuffer(wet.fluid.positions),
      sealNumericMeshBuffer(wet.fluid.indices),
    ]),
    ground: await sheetHashes(wet.ground),
    ends: await Promise.all(
      eyes.map(
        async (end) =>
          end.kind === "Measured" && [
            await sheetHashes(end.ground),
            await sheetHashes(end.pavement),
          ],
      ),
    ),
    bridge: built.native.recipe.digest,
    parts: await Promise.all(Object.values(parts).map(sheetHashes)),
  });
  signal.throwIfAborted();
  return { parts, fingerprint };
}
