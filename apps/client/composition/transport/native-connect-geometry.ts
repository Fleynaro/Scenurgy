import { canonicalHash, parseDurableId, type DurableId } from "@scenurgy/contracts";
import { covers } from "@scenurgy/generation/routes/coverage";
import {
  obstructs,
  respectsPatchHeight,
  type Face,
  type HorizontalPatch,
} from "@scenurgy/generation/routes/mesh";
import type { BearingContributor } from "@scenurgy/settlement-pack/transport/bearing";
import { measurePavementEnd } from "@scenurgy/settlement-pack/transport/pavement-end";
import {
  buildLiteralRoadTransition,
  verifyLiteralRoadTransition,
} from "@scenurgy/settlement-pack/transport/literal-transition";
import {
  literalFaces,
  literalScale,
  literalTick,
} from "@scenurgy/settlement-pack/transport/literal-exact";
import { materializeNativeRoadStrip } from "@scenurgy/settlement-pack/transport/native-road-span";
import type { AssetBinding } from "@scenurgy/world";
import { sheetHashes } from "../../rendering/site/transport/streams";
import type { IndexedRoadTraffic } from "./grade-replay";
import { nominateSitePavementEnd, type SitePavementEndDemand } from "./pavement-ends";

export type NativeConnectDemand = SitePavementEndDemand & { readonly gradePermille: number };
const thicknessMm = 125;
const allY = 257 * literalScale;
const maxSpanM = 64;

/** Measure the entire flat bed and both deck faces on the source's EXACT
 * Float32 lattice, not just endpoints of the authored 125 mm section. Native
 * Routes may split a long slab at non-lattice longitudinal station vertices.
 * Never snap those indexed vertices or replace a missing face with a box. */
export function supportedNativeDeck(
  candidate: BearingContributor,
  soil: BearingContributor,
  rect: HorizontalPatch,
  bedM: number,
  signal: AbortSignal,
) {
  const plane = literalTick(bedM),
    level = literalTick(bedM + thicknessMm / 1000);
  if (plane === undefined || level === undefined) return false;
  const patch = {
    normal: 1,
    u: 0,
    v: 2,
    u0: rect.x0,
    u1: rect.x1,
    v0: rect.z0,
    v1: rect.z1,
  } as const;
  const flip = ([x, y, z]: Face["points"][0]) => [x, -y, z] as const;
  const reverseY = (f: Face): Face => ({
    ...f,
    points: [flip(f.points[0]), flip(f.points[1]), flip(f.points[2])],
    min: [f.min[0], -f.max[1], f.min[2]],
    max: [f.max[0], -f.min[1], f.max[2]],
  });
  for (const stream of ["geometry", "collision"] as const) {
    signal.throwIfAborted();
    const ground = literalFaces(soil[stream], rect, 8192),
      road = literalFaces(candidate[stream], rect, 8192);
    if (
      typeof ground === "string" ||
      typeof road === "string" ||
      ground.faces.some((f) => !respectsPatchHeight(f, rect, plane, "atMost")) ||
      road.faces.some((f) => !respectsPatchHeight(reverseY(f), rect, -plane, "atMost")) ||
      covers(ground.faces, { ...patch, sign: 1, plane }) !== "Covered" ||
      covers(road.faces, { ...patch, sign: -1, plane }) !== "Covered" ||
      covers(road.faces, { ...patch, sign: 1, plane: level }) !== "Covered"
    )
      return false;
  }
  return true;
}

/** Build the bounded actual Routes body and two exact (non-snapped) approach
 * joints. The two survey apertures retain the real root owner. The temporary
 * part keys below identify candidate pieces, never separate retained people,
 * lane entities, applications, or placement grants. */
export async function measureNativeConnection(
  source: IndexedRoadTraffic,
  terrain: AssetBinding,
  owner: DurableId,
  demand: NativeConnectDemand,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  const {
      stations: [from, to],
      widthMm,
      headroomMm,
      gradePermille,
    } = demand,
    { plan, sheets, obstructions } = source,
    { frame } = terrain;
  const a = nominateSitePavementEnd(plan, from, widthMm, headroomMm, gradePermille),
    b = nominateSitePavementEnd(plan, to, widthMm, headroomMm, gradePermille);
  if (!a || !b) return;
  const p = a.profile,
    q = b.profile,
    along = p.axis,
    side = along === 0 ? 2 : 0;
  if (
    q.axis !== along ||
    p.outward !== -q.outward ||
    p.rimM[side] !== q.rimM[side] ||
    p.bedM !== q.bedM ||
    (b.nextMm[along] - a.nextMm[along]) * p.outward < 2000 ||
    Math.abs(q.rimM[along] - p.rimM[along]) > maxSpanM
  )
    return;
  const width = widthMm / 2000,
    bounds = [
      Math.min(p.rimM[along], q.rimM[along]),
      Math.max(p.rimM[along], q.rimM[along]),
    ] as const,
    across = [p.rimM[side] - width, p.rimM[side] + width] as const;
  const [left, right] = along === 0 ? bounds : across,
    [back, front] = along === 0 ? across : bounds;
  const base = p.bedM,
    top = p.bedM + thicknessMm / 1000 + headroomMm / 1000;
  if (
    obstructions.some(
      ({ span }) =>
        span.min[0] < right &&
        span.max[0] > left &&
        span.min[2] < front &&
        span.max[2] > back &&
        span.min[1] < top &&
        span.max[1] > base,
    )
  )
    return;
  // A dry supported road is not an implicit bridge, permission to fill a
  // lake, or a way to occupy an excluded station. Check the entire rectangle.
  const cs = plan.cellSize,
    shift = plan.size / 2;
  for (let z = Math.floor(back / cs + shift); z < Math.ceil(front / cs + shift); z++)
    for (let x = Math.floor(left / cs + shift); x < Math.ceil(right / cs + shift); x++) {
      if (x < 0 || z < 0 || x >= plan.size || z >= plan.size) return;
      const tile = plan.tiles[z * plan.size + x];
      if (!tile || tile.water || tile.bridge || tile.excluded) return;
    }
  const x0 = literalTick(left),
    x1 = literalTick(right),
    z0 = literalTick(back),
    z1 = literalTick(front);
  if (x0 === undefined || x1 === undefined || z0 === undefined || z1 === undefined) return;
  const box = { x0, x1, z0, z1 };
  for (const kind of ["geometry", "collision"] as const) {
    const old = literalFaces(sheets.path[kind], box, 8192);
    if (
      typeof old === "string" ||
      old.faces.some((face) =>
        obstructs(face, {
          min: [x0, -allY, z0],
          max: [x1, allY, z1],
          alongAxis: side,
          omitUpperX: false,
        }),
      )
    )
      return;
  }
  const ends = [a, b].map(({ profile }) =>
    measurePavementEnd(profile, sheets.path, sheets.ground, signal),
  );
  if (ends.some((end) => end.kind !== "Measured")) return;
  const built = await materializeNativeRoadStrip(
    {
      frame,
      fromMm: a.nextMm,
      toMm: b.nextMm,
      widthMm,
      lod: 0,
      section: { thickness: thicknessMm / 1000, lanes: 1 },
    },
    signal,
  );
  if (built.kind !== "Built") return;
  const pavement = { id: terrain.owner, frame, ...sheets.path };
  const soil = { id: terrain.owner, frame, kind: "soil" as const, ...sheets.ground };
  const road = { id: owner, ...built.layer };
  const ticks = [a.nextMm[along], b.nextMm[along]].map((v) => literalTick(v / 1000));
  const [start, finish] = ticks;
  if (start === undefined || finish === undefined) return;
  const limits = [Math.min(start, finish), Math.max(start, finish)] as const;
  const deck =
    along === 0
      ? { ...box, x0: limits[0], x1: limits[1] }
      : { ...box, z0: limits[0], z1: limits[1] };
  if (!supportedNativeDeck(road, soil, deck, p.bedM, signal)) return;

  const joins: BearingContributor[] = [];
  for (const [i, { profile, nextMm }] of [a, b].entries()) {
    const request = {
      frame,
      owner: parseDurableId(owner + ":joint" + String(i), ""),
      fromM: profile.rimM,
      toMm: nextMm,
      widthMm,
      headroomMm,
      gradePermille,
      bedM: profile.bedM,
    };
    // The complete obstruction read above protects the continuous footprint
    // and headroom. No unobserved or foreign owner is filtered from this proof.
    const survey = { from: pavement, to: road, foundation: soil, obstacles: [] };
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
  const parts = { entrance, road, exit };
  const fingerprint = await canonicalHash({
    profile: "native-level-road/v1",
    source: terrain.recipe.digest,
    demand,
    terminalMeshes: await Promise.all(
      ends.map(
        async (end) =>
          end.kind === "Measured" && {
            pavement: await sheetHashes(end.pavement),
            ground: await sheetHashes(end.ground),
          },
      ),
    ),
    mesh: await Promise.all(Object.values(parts).map(sheetHashes)),
    native: built.native.recipe.digest,
  });
  signal.throwIfAborted();
  return { parts, fingerprint };
}
