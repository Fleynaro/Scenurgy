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
  measureIncidentSupportedCurve,
  type CurveBedLod,
} from "@scenurgy/settlement-pack/transport/swept-bed";
import type { AssetBinding, WorldJournal } from "@scenurgy/world";
import { packetHash } from "../../compute/site/packet";
import { sheetHashes } from "../../rendering/site/transport/streams";
import { readIndexedRoadSite } from "./grade-replay";
import { insideDryRoadWindow } from "./native-overpass-geometry";
import {
  readRetainedNativeRoadMesh,
  retainedNativeRoadCurrent,
  type RetainedNativeRoad,
} from "./retained-native-curve-port";

/** Portable measured static candidate. The host does not get a writer from this input. */
interface CurveProfile {
  readonly path: RoutePath;
  readonly fullWidthMm: number;
  readonly depthMm: number;
  readonly minWidthMm: number;
  readonly minInsideRadiusMm: number;
  readonly gradePermille: number;
  readonly headroomMm: number;
  readonly bed: DurableId;
  readonly road: CurvedStripSource;
}
export interface NativeCurveBedCandidate extends CurveProfile {
  readonly peers: readonly [CurvedStripSource, CurvedStripSource];
}

/** Request one physically attached old mouth. The opposite end is unbound. */
export interface RetainedNativeCurveBranch extends CurveProfile {
  readonly connectedEnd: "start" | "end";
  readonly port: RetainedNativeRoad;
}
type Attachment =
  | { readonly kind: "prepared"; readonly peers: readonly [CurvedStripSource, CurvedStripSource] }
  | {
      readonly kind: "retained";
      readonly end: "start" | "end";
      readonly token: RetainedNativeRoad;
      readonly peer: CurvedStripSource;
    };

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
  return observe(journal, kit, input, { kind: "prepared", peers: input.peers }, level, signal);
}

/** @param journal - Exact originating signed World to which the read belongs.
 * @param kit - Its pinned installation. @param input - Curve and one authenticated old owner.
 * @param level - Retaining render tier. @param signal - Operation lifetime.
 * @returns Single-ended detached proof. No second mouth, route reservation or World write. */
export async function observeRetainedNativeCurveBranch(
  journal: WorldJournal,
  kit: SiteInstallation,
  input: RetainedNativeCurveBranch,
  level: CurveBedLod,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  const peer = readRetainedNativeRoadMesh(journal, input.port);
  if (!peer || (input.connectedEnd !== "start" && input.connectedEnd !== "end")) return;
  return observe(
    journal,
    kit,
    input,
    {
      kind: "retained",
      end: input.connectedEnd,
      token: input.port,
      peer,
    },
    level,
    signal,
  );
}

/** @param journal - Immutable Site read boundary. @param kit - Exact installation.
 * @param input - Candidate dimensions and actual road. @param attachment - One retained
 * or two detached prepared mouths. @param level - Render tier. @param signal - Lifetime. */
async function observe(
  journal: WorldJournal,
  kit: SiteInstallation,
  input: CurveProfile,
  attachment: Attachment,
  level: CurveBedLod,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  if (![0, 1, 2].includes(level)) return;
  const snap = journal.snapshot();
  const { head, view } = snap;
  const current = () =>
    !signal.aborted &&
    journal.head() === head &&
    journal.read() === view &&
    (attachment.kind === "prepared" || retainedNativeRoadCurrent(journal, attachment.token));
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
  if (attachment.kind === "retained") {
    const old = view.asset(attachment.token.owner);
    if (
      !old ||
      old.frame !== binding.frame ||
      old.recipe.digest !== attachment.token.recipe ||
      !retainedNativeRoadCurrent(journal, attachment.token)
    )
      return;
    owners.add(old.owner);
  }
  if (
    occupancy.reservations.length ||
    occupancy.assets.length !== owners.size ||
    occupancy.assets.some((p) => !owners.has(p.owner))
  )
    return;

  const space = inspectCurveSite(binding, original, input, signal);
  if (!space) return;
  const { shape, curve, land, window } = space;
  const bed = buildCurveRetainingBed(shape, level);
  const available = { shape, curve, land, road: input.road, bed, obstacles: [] };
  const evidence =
    attachment.kind === "prepared"
      ? measureSupportedCurve({ ...available, peers: attachment.peers }, signal)
      : measureIncidentSupportedCurve(
          { ...available, end: attachment.end, peer: attachment.peer },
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
  const peers = attachment.kind === "prepared" ? attachment.peers : [attachment.peer];
  const connection =
    attachment.kind === "retained"
      ? {
          end: attachment.end,
          owner: attachment.token.owner,
          recipe: attachment.token.recipe,
          receipt: attachment.token.receipt,
        }
      : undefined;
  const sealed = Promise.all(
    [input.road, ...peers, bed].map(async (body) => ({
      owner: body.id,
      streams: await seal(body),
    })),
  );
  const ground = sheetHashes(original.sheets.ground);
  const witness = await canonicalHash({
    v: "measured-native-curve-bed/1",
    source,
    shape,
    curve,
    level,
    evidence,
    ...(connection && { connection }),
    soil: await ground,
    bodies: await sealed,
  });
  return current()
    ? {
        source,
        witness,
        shape,
        curve,
        window,
        land,
        bed,
        evidence,
        ...(connection && { connection }),
      }
    : undefined;
}

/** @param binding - Caller-authenticated exact original Site binding.
 * @param original - Verified original Site and both real road/soil streams.
 * @param input - Fixed proposed profile, without any authority to occupy it.
 * @param signal - Lifetime of native mesh scans.
 * @param allWidth - Include the exact wearing surface as well as the soffit in the dry scan.
 * @returns Clear conservative swept terrain window, not support or an asset grant.
 * Retained owners must separately supply their full closed bodies to the road verifier. */
export function inspectCurveSite(
  binding: AssetBinding,
  original: NonNullable<Awaited<ReturnType<typeof readIndexedRoadSite>>>,
  input: Omit<CurveProfile, "road">,
  signal: AbortSignal,
  allWidth = false,
) {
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
  const bearing = curveBearingWindow(shape);
  if (!bearing) return;
  const corners = curvePath.cuts.flat();
  const window = allWidth
    ? {
        x0: Math.min(bearing.x0, Math.floor(8 * Math.min(...corners.map((p) => p[0]))) / 8),
        z0: Math.min(bearing.z0, Math.floor(8 * Math.min(...corners.map((p) => p[2]))) / 8),
        x1: Math.max(bearing.x1, Math.ceil(8 * Math.max(...corners.map((p) => p[0]))) / 8),
        z1: Math.max(bearing.z1, Math.ceil(8 * Math.max(...corners.map((p) => p[2]))) / 8),
      }
    : bearing;
  if (!insideDryRoadWindow(plan, window)) return;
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
  return { shape, curve, land, window, high };
}
