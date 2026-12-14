import { canonicalHash, parseDurableId } from "@scenurgy/contracts";
import { type Cell, type SiteGeometry } from "@scenurgy/settlement-pack";
import {
  blockPremisesLimit,
  buildFrontierBlock,
  densePageBytes,
  frontageGroupLimit,
  frontierDisplayKeyBytes,
  frontierOrigin,
  frontierPacketBytes,
  frontierSide,
  issuedCollector,
  planSiteFrontier,
  supportsDryApproaches,
  supportsFrontierArms,
  verifyFrontierStock,
  visitPad,
  type SiteFrontier,
} from "@scenurgy/settlement-pack/frontier";
import { restoreSite } from "@scenurgy/settlement-pack/specialists";
import type { WorldJournal } from "@scenurgy/world";
import { readSiteSurfaces, type SiteContactSource } from "../../rendering/site/physical-surfaces";
import { observeRoadObstructions } from "../../rendering/site/transport/clearance";
import {
  sheetBytes,
  sheetHashes,
  splitCollectorSheets,
} from "../../rendering/site/transport/streams";
import { siteForLock } from "../site-installation";
import { readOverpassParameters, type NativeOverpassDemand } from "./native-overpass-contract";
import { measureNativeOverpass } from "./native-overpass-geometry";
import { fixtureSitePrefix } from "./sidewalk-fixtures/custody";

/** A request for evidence, not a GenerationIR, permission, or new pose.
 * Keep the existing lower road's full measured sidewalks in either case. */
export interface CollectorCrossing
  extends Pick<
    NativeOverpassDemand,
    | "station"
    | "lowerHeadroomMm"
    | "upperWidthMm"
    | "upperHeadroomMm"
    | "spanMm"
    | "riseMm"
    | "slabMm"
  > {
  readonly zone: string;
  /** Lower bound per direction, not permission to narrow an existing lane. */
  readonly minimumLaneMm: number;
}

function candidate(field: SiteFrontier, d: CollectorCrossing) {
  const { plan, growth } = field;
  const { station: at, zone } = d,
    { cellSize, blockStreets, districts } = plan;
  if (
    !growth ||
    !blockStreets ||
    !districts ||
    districts.length >= blockPremisesLimit ||
    !at.every((n) => Number.isSafeInteger(n) && Math.abs(n) < 2 ** 24)
  )
    return;
  const section = issuedCollector(field, ...at);
  const grid = blockStreets.find((r) => r.zone === zone);
  if (
    !grid ||
    !section ||
    section.junction ||
    section.crosswalk ||
    section.lane !== grid.collectorLane
  )
    return;
  const a = section.axis,
    b = a === 0 ? 1 : 0;
  const addressed = districts.filter((p) => p.zone === zone && p.port === grid.port);
  if (
    !addressed.length ||
    addressed.length >= frontageGroupLimit ||
    !grid.columns.includes(at[b]) ||
    grid.rows.includes(at[a]) ||
    at[a] <= section.first ||
    at[a] >= section.last
  )
    return;
  const page: Cell = [Math.floor(at[0] / frontierSide), Math.floor(at[1] / frontierSide)];
  const local: Cell = [at[0] - page[0] * frontierSide, at[1] - page[1] * frontierSide];
  if (
    !page.some((n) => (n + 1) * frontierSide <= 0 || n * frontierSide >= plan.size) ||
    growth.plots(page).length ||
    local.some((n) => n < 1 || n >= frontierSide - 1)
  )
    return;
  const pitchMm = cellSize * 1000;
  const checked = readOverpassParameters([
    ...local,
    a,
    d.minimumLaneMm,
    d.lowerHeadroomMm,
    pitchMm / 2,
    d.upperWidthMm,
    d.upperHeadroomMm,
    d.spanMm,
    d.riseMm,
    d.slabMm,
  ]);
  if (
    !checked ||
    section.lane * 1000 < checked.lowerWidthMm ||
    checked.spanMm / 2 >= cellSize * 1000 * (Math.min(local[b], frontierSide - 1 - local[b]) + 0.5)
  )
    return;

  // Reserve the entire cross-street span, not only the two feet. No roof
  // eave or grading collar from a neighbouring owner may be assumed clear.
  const offset = Math.ceil((checked.spanMm - pitchMm) / (2 * pitchMm));
  const touched = (x: number, z: number) =>
    a === 0
      ? x === at[0] && Math.abs(z - at[1]) <= offset
      : z === at[1] && Math.abs(x - at[0]) <= offset;
  if (districts.some((p) => touched(...p.front) || !visitPad(p.item, (x, z) => !touched(x, z))))
    return;
  const hub = field.sample(...at);
  if (!hub.road || hub.port !== grid.port || hub.water || hub.excluded || hub.bridge) return;
  const tiles = Array.from({ length: frontierSide ** 2 }, (_, i) =>
    field.sample(
      page[0] * frontierSide + (i % frontierSide),
      page[1] * frontierSide + Math.floor(i / frontierSide),
    ),
  );
  // The shared geometry checker measures the entire occupied station square
  // (opposed lanes + both kerbs and footways), not the smaller requested
  // minimum. Nothing here rewrites or extends the old local wire contract.
  return {
    page,
    local: { size: frontierSide, cellSize, tiles },
    section,
    at,
    port: grid.port,
    prism: { ...checked, lowerWidthMm: pitchMm },
  };
}

function readTier(mesh: SiteGeometry, body: SiteContactSource, at: Cell, signal: AbortSignal) {
  const split = splitCollectorSheets(mesh, body, at);
  if (!split) return;
  const obstructions = observeRoadObstructions(mesh, [body], signal, false, true, split.selected);
  if (!obstructions || typeof obstructions === "string") return;
  return { sheets: split.sheets, obstructions };
}

/** One complete signed page, held to its own source journal. The original
 * World could be recovered from disk; these ephemeral parts do not permit
 * a subsequent write, and page-local coordinates are not world poses.
 * @param journal - Authenticated original first survey, no other occupants.
 * @param request - Existing street address and explicit metric requirements.
 * @param signal - Stop before starting any further physical work.
 * @returns The independently measured candidate or no proof. */
export async function inspectCollectorCrossing(
  journal: WorldJournal,
  request: CollectorCrossing,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  const before = journal.snapshot(),
    { head, view } = before;
  const current = () => !signal.aborted && journal.head() === head && journal.read() === view;
  const root = fixtureSitePrefix(journal, before);
  if (!root) return;
  const raw: unknown = request.station;
  if (!Array.isArray(raw) || raw.length !== 2 || typeof request.zone !== "string") return;
  const d: CollectorCrossing = { ...request, station: [request.station[0], request.station[1]] };
  const kit = await siteForLock(head.catalog);
  if (!current()) return;
  const original = await restoreSite(root.source, undefined, kit);
  const field = planSiteFrontier(original.request, original.plan, kit.stock, kit);
  if (field.kind !== "Planned" || !current()) return;
  const location = candidate(field, d);
  if (!location) return;
  const { page, at, local, section, port, prism } = location;
  const near = buildFrontierBlock(field, page).geometry,
    far = buildFrontierBlock(field, page, "far").geometry;
  if (
    !near ||
    !far ||
    near.owners.length ||
    far.owners.length ||
    !verifyFrontierStock(field, page, near) ||
    !verifyFrontierStock(field, page, far) ||
    !supportsFrontierArms(field, page, near)
  )
    return;
  const native = await readSiteSurfaces(
    near,
    { ...local, placed: [] },
    signal,
    undefined,
    densePageBytes,
  );
  const body = native?.contacts[0];
  if (
    !body ||
    body.owner !== null ||
    native.contacts.length !== 1 ||
    !supportsDryApproaches(field, near, body, page) ||
    !current()
  )
    return;
  const close = readTier(near, body, at, signal),
    distant = readTier(far, body, at, signal);
  if (!close || !distant) return;
  // Keep unrelated paths, every other collector and all opaque or solid
  // bodies as blockers in BOTH renditions. One old, immutable solid cook
  // must match all indexed paving and bearing triangles in either view.
  const placeholder = parseDurableId("crossing:unpublished", "");
  const snapshots = [];
  for (const observed of [close, distant]) {
    const profile = await measureNativeOverpass(
      { ...observed, plan: local },
      root.surface,
      placeholder,
      prism,
      signal,
    );
    if (!profile || !current()) return;
    snapshots.push(profile);
  }
  const [bridge, coarse] = snapshots;
  if (!bridge || !coarse || bridge.fingerprint !== coarse.fingerprint) return;
  const bytes =
    Math.max(frontierPacketBytes(near), frontierPacketBytes(far)) +
    frontierDisplayKeyBytes(near) +
    body.positions.byteLength +
    body.indices.byteLength +
    Object.values(bridge.parts).reduce((sum, part) => sum + sheetBytes(part), 0);
  if (bytes > densePageBytes) return;
  const pageOrigin = frontierOrigin(field.plan, page),
    owner = root.surface.owner;
  const fingerprint = await canonicalHash({
    policy: "collector-survey/1",
    lock: head.catalog,
    world: head.world,
    timeline: head.timeline,
    owner,
    source: root.surface.recipe.digest,
    port,
    zone: d.zone,
    at,
    page,
    pageOrigin,
    minimumLaneMm: d.minimumLaneMm,
    lane: section.lane,
    kerb: section.kerb,
    soil: await sheetHashes(close.sheets.ground),
    bridge: bridge.fingerprint,
  });
  if (!current()) return;
  return {
    page,
    pageOrigin,
    owner,
    profile: section,
    prism,
    bytes,
    fingerprint,
    road: close.sheets.path,
    ground: close.sheets.ground,
    parts: bridge.parts,
    current,
  };
}
