import { canonicalHash, parseDurableId, type Vec3 } from "@scenurgy/contracts";
import type { RouteMesh } from "@scenurgy/generation/routes/mesh";
import type { CurvedStripSource } from "@scenurgy/generation/routes/curved-strip";
import type { RoutePath } from "@scenurgy/routes-pack/core";
import { buildRoadway } from "@scenurgy/routes-pack/roadway";
import {
  buildCurveRetainingBed,
  measureMatedSupportedCurve,
  type CurveBedLod,
} from "@scenurgy/settlement-pack/transport/swept-bed";
import type { Proposal, WorldHead } from "@scenurgy/world";
import { sheetHashes } from "../../../rendering/site/transport/streams";
import { bindNativeConnection } from "../native-connect-stock";
import { inspectCurveSite } from "../native-curve-bed";
import type { nativePortalRoster } from "../retained-portals/custody";
import type { StagedDeckCut } from "../retained-portals/deck";
import { nativeCurve, nativeCurveOwner, type NativeCurveDemand } from "./contract";

type Roster = Pick<
  NonNullable<Awaited<ReturnType<typeof nativePortalRoster>>>,
  "terrain" | "source" | "decks"
>;

/** @param from - Exact surveyed outward start. @param into - Exact surveyed receiving direction.
 * @returns The unique circular quarter turn, or no compatible arc. For
 * perpendicular tangent directions u,v a quarter arc advances one equal
 * positive radius along each. An unequal offset is not snapped or truncated:
 * it needs a separate compound curve provider, not the same physical evidence. */
export function deriveQuarterArc(from: StagedDeckCut, into: StagedDeckCut): RoutePath | undefined {
  if (from.axis === into.axis || from.widthMm !== into.widthMm) return;
  const a = from.center,
    b = into.center;
  const run = (b[from.axis] - a[from.axis]) * from.outward;
  const cross = (b[into.axis] - a[into.axis]) * -into.outward;
  if (run !== cross || run < 4 || run > 36) return;
  const angle = (axis: 0 | 2, sign: number) =>
    axis === 0 ? (sign > 0 ? 90 : 270) : sign > 0 ? 0 : 180;
  const heading = angle(from.axis, from.outward);
  const endHeading = angle(into.axis, -into.outward),
    bend = ((endHeading - heading + 540) % 360) - 180;
  if (Math.abs(bend) !== 90) return;
  return { origin: a, heading, bend, length: (run * Math.PI) / 2, rise: b[1] - a[1], easing: 1 };
}

/** @param batches - Independent SDK render batches from Routes or retaining stock.
 * @returns One bounded packed draw stream for this construction part. The native
 * contact soup is never obtained from this path. Vertex data is copied verbatim. */
function pack(batches: readonly RouteMesh[]): RouteMesh | undefined {
  const vertices = batches.reduce((n, m) => n + m.positions.length / 3, 0);
  const count = batches.reduce((n, m) => n + m.indices.length, 0);
  if (!vertices || !count || vertices > 8192 || count > 12_288) return;
  const positions = new Float32Array(vertices * 3),
    indices = new Uint16Array(count);
  let v = 0,
    f = 0;
  for (const mesh of batches) {
    positions.set(mesh.positions, 3 * v);
    for (const i of mesh.indices) {
      if (3 * i >= mesh.positions.length) return;
      indices[f++] = v + i;
    }
    v += mesh.positions.length / 3;
  }
  return { positions, indices };
}

/** @param bounds - Admitted closed scope in metres. @param min - Actual lower extents.
 * @param max - Actual upper extents including required free headroom.
 * @returns True only for the complete outer enclosure, including outward rounding. */
const within = (bounds: NativeCurveDemand["bounds"], min: Vec3, max: Vec3) =>
  ([0, 1, 2] as const).every((i) => min[i] >= bounds.min[i] && max[i] <= bounds.max[i]);

/** @param roster - Exact original measured Site and two independently rebuilt old owner solids.
 * @param head - Exact edition catalog, not the authoring command's arbitrary pin.
 * @param pin - Installed connector asset stock supplier. @param intent - Canonical request identity.
 * @param demand - Exact applicable profile. @param level - Native Routes render tier.
 * @param signal - Shared revision lease.
 * @param owner - Graph-role scoped owner if already granted; standalone preserves its own.
 * @returns Full actual supported body and a scoped mated candidate; no changes to old deck or terrain. */
export async function buildMatedCurve(
  roster: Roster,
  head: Pick<WorldHead, "catalog">,
  pin: string,
  intent: string,
  demand: NativeCurveDemand,
  level: CurveBedLod,
  signal: AbortSignal,
  owner = nativeCurveOwner(intent),
) {
  signal.throwIfAborted();
  const { terrain, source } = roster;
  const { ends, depthMm, headroomMm, gradePermille, minInsideRadiusMm, bounds } = demand;
  const stage = ends.map((p) =>
    roster.decks.find((row) => row.owner === p.owner && row.asset.recipe.digest === p.recipe),
  );
  const [a, b] = stage;
  if (!a || !b || a.owner === b.owner) return;
  const [selectA, selectB] = ends;
  const cutA = a.cuts[selectA.end],
    cutB = b.cuts[selectB.end];
  if (headroomMm > Math.min(cutA.headroomMm, cutB.headroomMm)) return;
  const path = deriveQuarterArc(cutA, cutB);
  if (!path || path.rise === undefined || Math.abs(path.rise) * 1000 > path.length * gradePermille)
    return;
  const frame = terrain.frame;
  const bedOwner = parseDurableId(owner + ":bearing", "");
  const fullWidthMm = cutA.widthMm;
  const settings = {
    path,
    fullWidthMm,
    depthMm,
    gradePermille,
    minInsideRadiusMm,
    headroomMm,
    // A single millimetre tolerance is below Nav/physics precision and accounts
    // for native diagonal binary32 packing. The two whole mating cuts stay exact.
    minWidthMm: fullWidthMm - 1,
    bed: bedOwner,
  };
  const surveyed = inspectCurveSite(terrain, source, settings, signal, true);
  if (!surveyed) return;
  const { shape, land, curve, window, high } = surveyed;
  if (!within(bounds, [window.x0, shape.bedM, window.z0], [window.x1, high, window.z1])) return;
  const native = await buildRoadway(
    path,
    {
      lanes: 1,
      laneWidth: fullWidthMm / 1000,
      thickness: depthMm / 1000,
      walkLeft: 0,
      walkRight: 0,
      shoulder: 0,
      stripe: 0,
      edgeLine: 0,
      doubleLine: 0,
      reflectorPitch: 0,
      crackDensity: 0,
    },
    level,
    signal,
  );
  const strip = pack(native.meshes);
  if (!strip || native.contact.length / 3 > 8192) return;
  const solid = {
    positions: native.contact,
    indices: Uint16Array.from({ length: native.contact.length / 3 }, (_, i) => i),
  };
  const old = (deck: typeof a): CurvedStripSource => ({
    id: deck.owner,
    frame: deck.asset.frame,
    geometry: deck.geometry,
    collision: deck.contacts,
  });
  const road = { id: owner, frame, geometry: [strip], collision: [solid] };
  const bed = buildCurveRetainingBed(shape, level);
  const result = measureMatedSupportedCurve(
    {
      curve,
      shape,
      road,
      land,
      bed,
      peers: [old(a), old(b)],
      obstacles: [],
    },
    signal,
  );
  if (result.kind !== "Measured") return;
  const parts = {
    wearing: { id: owner, frame, geometry: strip, collision: solid },
    retaining: { id: bed.id, frame, geometry: bed.geometry[0], collision: bed.collision[0] },
  };
  const witness = await canonicalHash({
    policy: "ordinary-mated-swept-curve/1",
    ends,
    cuts: [cutA, cutB],
    stock: [a.witness, b.witness],
    land: terrain.recipe.digest,
    scope: bounds,
    window,
    native: native.recipe.digest,
    result,
    level,
    soil: await sheetHashes(land),
    parts: await Promise.all(Object.values(parts).map(sheetHashes)),
  });
  signal.throwIfAborted();
  // The archival binding always records the reference near construction. A
  // separately measured far representation does not rewrite its collider bytes.
  const mesh =
    level === 0
      ? await bindNativeConnection(
          head,
          intent,
          pin,
          owner,
          { parts, fingerprint: witness },
          {
            version: 1,
            source: terrain.owner,
            sourceRecipe: terrain.recipe.digest,
            demand,
            witness,
          },
          nativeCurve,
        )
      : undefined;
  const proposal: Proposal | undefined = mesh && {
    bindings: {
      [nativeCurve.role]: owner,
      [nativeCurve.first]: a.owner,
      [nativeCurve.second]: b.owner,
    },
    events: [
      { kind: "Entity.Genesis", entity: { id: owner, types: [nativeCurve.type] } },
      { kind: "Asset.Bind", binding: mesh.asset },
    ],
  };
  return {
    mesh,
    proposal,
    road,
    bed,
    curve,
    path,
    result,
    witness,
    window,
    terrain,
    original: source,
    old: [old(a), old(b)] as const,
  };
}
