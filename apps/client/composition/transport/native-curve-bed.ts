import { canonicalHash, type DurableId } from "@scenurgy/contracts";
import type { CurvedStripSource } from "@scenurgy/generation/routes/curved-strip";
import { obstructs, type RouteMesh } from "@scenurgy/generation/routes/mesh";
import { surveyRouteCurve } from "@scenurgy/routes-pack/roadway/curve-survey";
import type { RoutePath } from "@scenurgy/routes-pack/core";
import { siteRoot } from "@scenurgy/settlement-pack";
import type { SiteInstallation } from "@scenurgy/settlement-pack/specialists/input";
import { literalFaces, literalScale } from "@scenurgy/settlement-pack/transport/literal-exact";
import {
  buildCurveRetainingBed,
  curveBearingWindow,
  measureSupportedCurve,
  type CurveBedLod,
} from "@scenurgy/settlement-pack/transport/swept-bed";
import type { WorldJournal } from "@scenurgy/world";
import { packetHash } from "../../compute/site/packet";
import { sheetHashes } from "../../rendering/site/transport/streams";
import { readIndexedRoadSite } from "./grade-replay";
import { insideDryRoadWindow } from "./native-overpass-geometry";

/** Portable measured static candidate. The host does not get a writer from this input. */
export interface NativeCurveBedCandidate {
  readonly path: RoutePath;
  readonly fullWidthMm: number;
  readonly depthMm: number;
  readonly minWidthMm: number;
  readonly minInsideRadiusMm: number;
  readonly gradePermille: number;
  readonly headroomMm: number;
  readonly bed: DurableId;
  readonly road: CurvedStripSource;
  readonly peers: readonly [CurvedStripSource, CurvedStripSource];
}

/** @param source - Detached named stock. @returns SHA-256 of actual position/index
 * slices in stream order. Hashing copies prevents mutation after yielding. */
function seal(source: CurvedStripSource) {
  return Promise.all(
    [source.geometry, source.collision].map((parts) =>
      Promise.all(
        parts.map((mesh) =>
          Promise.all(
            [mesh.positions, mesh.indices].map((array) => {
              const owned = new Uint8Array(array.byteLength);
              owned.set(new Uint8Array(array.buffer, array.byteOffset, array.byteLength));
              return packetHash(owned.buffer);
            }),
          ),
        ),
      ),
    ),
  );
}

/** @param journal - Live or read-only recovered signed Site.
 * @param kit - Exact linked installation. @param input - Independently prepared native candidate.
 * @param level - Retaining view tier. @param signal - Read lifetime.
 * @returns A source-bound detached exact proof, or no candidate. The function never publishes,
 * fills unobserved land, or signs a new regional owner. Already retained roads stay immutable. */
export async function observeSupportedNativeCurve(
  journal: WorldJournal,
  kit: SiteInstallation,
  input: NativeCurveBedCandidate,
  level: CurveBedLod,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  if (![0, 1, 2].includes(level)) return;
  const snap = journal.snapshot();
  const { head, view } = snap;
  const current = () => !signal.aborted && journal.head() === head && journal.read() === view;
  const roots = view.byType(siteRoot, undefined, 2);
  const root = roots[0];
  const binding = root && view.asset(root.id);
  if (
    head.catalog !== kit.metadata.lock ||
    !root ||
    roots.length !== 1 ||
    root.status !== "live" ||
    !binding ||
    binding.recipe.catalog !== head.catalog ||
    binding.frame !== input.road.frame
  )
    return;
  const original = await readIndexedRoadSite(journal, kit, current, signal, true, true);
  if (!original || !current() || original.plan.districts?.length) return;
  const occupancy = view.occupancy(binding.frame, 100);
  const owners = new Set([binding.owner, ...original.plan.placed.map(({ id }) => "site:" + id)]);
  if (
    occupancy.reservations.length ||
    occupancy.assets.length !== owners.size ||
    occupancy.assets.some((p) => !owners.has(p.owner))
  )
    return;

  const forecast = surveyRouteCurve(input.path, input.fullWidthMm / 1000, input.depthMm / 1000);
  if (!forecast?.soffit) return;
  const { soffit, ...curvePath } = forecast;
  const { plan, sheets, obstructions } = original;
  const a = soffit[0]?.[0];
  if (!a) return;
  const cellX = Math.floor(a[0] / plan.cellSize + plan.size / 2);
  const cellZ = Math.floor(a[2] / plan.cellSize + plan.size / 2);
  if (Math.min(cellX, cellZ) < 0 || Math.max(cellX, cellZ) >= plan.size) return;
  const selected = plan.tiles[cellZ * plan.size + cellX];
  if (!selected) return;
  const shape = { frame: binding.frame, id: input.bed, bedM: selected.y, soffit };
  const window = curveBearingWindow(shape);
  if (!window || !insideDryRoadWindow(plan, window)) return;
  const high = Math.max(...curvePath.cuts.map(([p]) => p[1])) + input.headroomMm / 1000;
  if (
    obstructions.some(
      ({ span }) =>
        span.min[0] < window.x1 &&
        span.max[0] > window.x0 &&
        span.min[2] < window.z1 &&
        span.max[2] > window.z0 &&
        span.min[1] < high &&
        span.max[1] > shape.bedM,
    )
  )
    return;
  const rect = {
    x0: window.x0 * literalScale,
    x1: window.x1 * literalScale,
    z0: window.z0 * literalScale,
    z1: window.z1 * literalScale,
  };
  const unavailable = (mesh: RouteMesh) => {
    signal.throwIfAborted();
    const rows = literalFaces(mesh, rect, 8192);
    return (
      typeof rows === "string" ||
      rows.faces.some((f) =>
        obstructs(f, {
          min: [rect.x0, -257 * literalScale, rect.z0],
          max: [rect.x1, 257 * literalScale, rect.z1],
          omitUpperX: false,
        }),
      )
    );
  };
  if (
    unavailable(sheets.path.geometry) ||
    unavailable(sheets.path.collision) ||
    (original.wet && unavailable(original.wet.fluid))
  )
    return;
  const land = { id: binding.owner, frame: binding.frame, ...sheets.ground };
  const curve = {
    frame: binding.frame,
    ...curvePath,
    minWidthMm: input.minWidthMm,
    minInsideRadiusMm: input.minInsideRadiusMm,
    gradePermille: input.gradePermille,
    headroomMm: input.headroomMm,
  };
  const bed = buildCurveRetainingBed(shape, level);
  const evidence = measureSupportedCurve(
    { shape, curve, land, road: input.road, peers: input.peers, bed, obstacles: [] },
    signal,
  );
  if (evidence.kind !== "Measured" || !current()) return;
  const source = {
    world: head.world,
    timeline: head.timeline,
    revision: head.revision,
    catalog: head.catalog,
    owner: binding.owner,
    recipe: binding.recipe.digest,
    frame: binding.frame,
  };
  // Copy all private mesh slices before the first await; evidence cannot be
  // rebound onto a neighboring worker's mutation of the same typed arrays.
  const sealed = Promise.all(
    [input.road, ...input.peers, bed].map(async (body) => ({
      owner: body.id,
      streams: await seal(body),
    })),
  );
  const ground = sheetHashes(sheets.ground);
  const witness = await canonicalHash({
    v: "measured-native-curve-bed/1",
    source,
    shape,
    curve,
    level,
    evidence,
    soil: await ground,
    bodies: await sealed,
  });
  return current() ? { source, witness, shape, curve, window, land, bed, evidence } : undefined;
}
