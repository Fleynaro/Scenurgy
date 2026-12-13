import type { SiteInstallation } from "@scenurgy/settlement-pack/specialists/input";
import { pairedReaches, reachPacket } from "./reaches";
import { canonicalHash, type GenerationIR } from "@scenurgy/contracts";
import { decodeAssetRecipeRecord, type AssetRecipeRecord } from "@scenurgy/asset-sdk";
import {
  validPromenadeWalks,
  siteBuilder,
  siteType,
  validSiteMeasurements,
} from "@scenurgy/settlement-pack";
import {
  densePageBytes,
  frontierHeaderBytes,
  frontierPacketBytes,
  geometryBytes,
  frontierSide,
  densePageOwnerLimit,
  insideFrontier,
  issuedDensePages,
  verifyFrontierStock,
  installedStreetFronts,
  installedStreetLanes,
  installedStreetJunctions,
  installedSharedGrade,
  installedPageSeam,
  installedSideSeam,
  exactSeamPitch,
  installedUrbanPairs,
  installedUrbanRims,
  installedPromenade,
  installedPromenadeWalk,
  installedUrbanContinuity,
  installedUrbanWallShare,
  installedUrbanBearing,
  installedUrbanGap,
  installedUrbanLink,
  installedPublicLead,
  validPublicLead,
  crossLinks,
  fitsCollectorLane,
  isStreetNormal,
  promenadeFrame,
  installedUrbanBlocks,
  installedBlockStreets,
  blockPremisesLimit,
  frontageGroupLimit,
  blockStreetShape,
  collectorAgreement,
  installedConnector,
  siteFrontierVersion,
  tributaryShape,
  needsTributary,
  installedTributary,
  supportsTributary,
  supportsValleyCourse,
  type SiteFrontier,
  type FrontierBlock,
} from "@scenurgy/settlement-pack/frontier";
import type {
  Cell,
  SiteBatch,
  SiteBounds,
  SiteGeometry,
  SiteItem,
  SiteObservation,
  SitePlan,
  SiteRequest,
  SiteResult,
} from "@scenurgy/settlement-pack";
import {
  record,
  regionalPageProfile,
  regionalPageSourceLimits,
  regionalWindowProfile,
} from "./wire";
import { readRegionalPageIntent, type RegionalPageIntent } from "./regional-page-intent";
import { needsSiteSource } from "@scenurgy/settlement-pack/specialists";
import { readRegionalWindowIntent, type RegionalWindowIntent } from "./regional-window-intent";
import type { CapturedRegionalWindows } from "./regional-window-plan";
import type { DiscoveryAnchor } from "@scenurgy/settlement-pack/regional-discovery";
import { readCrossingIntent, type CrossingIntent } from "./crossing-intent";
export {
  densePageBytes,
  frontierHeaderBytes,
  frontierOwnerHeaderBytes,
  frontierPacketBytes,
  geometryBytes,
} from "@scenurgy/settlement-pack/frontier";
/** The input and retained reply fit a single shared-pool admission (8 MiB). */
export const siteOutputBytes = 5 * 1024 * 1024;
/** One standalone, portable read of a pinned terrain owner. Neither the
 * journal nor an existing Worker memo is part of this message. */
export interface CrossingWork {
  readonly op: "frontier.crossing";
  readonly version: typeof siteFrontierVersion;
  readonly recipe: AssetRecipeRecord;
  readonly review: CrossingIntent["document"];
  readonly reviewHash: string;
}
type DecodedCrossing = CrossingWork & {
  readonly intent: CrossingIntent;
  readonly request: SiteRequest;
  readonly plan: SitePlan;
};
/** One separately admitted native page, without a realm-local source token. */
export interface RegionalPageWork {
  readonly op: "frontier.regional-page";
  readonly version: typeof regionalPageProfile;
  readonly recipe: AssetRecipeRecord;
  readonly intent: RegionalPageIntent;
  readonly intentHash: string;
}
type PortableTerrain = {
  readonly recipe: AssetRecipeRecord;
  readonly request: SiteRequest;
  readonly plan: SitePlan;
  readonly ir?: GenerationIR;
};
type DecodedRegionalPage = RegionalPageWork & PortableTerrain;
/** A portable field-only plan under the same authenticated small source contract. */
export interface RegionalWindowWork {
  readonly op: "frontier.regional-window";
  readonly version: typeof regionalWindowProfile;
  readonly recipe: AssetRecipeRecord;
  readonly intent: RegionalWindowIntent;
  readonly intentHash: string;
}
type DecodedRegionalWindow = RegionalWindowWork &
  PortableTerrain & { readonly window: CapturedRegionalWindows };

/** @param catalog - Worker-resolved immutable installation. @param request - All
 * admitted roles, edits and obligations. @param plan - Their complete checked witness.
 * @returns A content address, not a certificate. Only the exact verified value
 * retained in this worker can service a compact read at this address. */
export function frontierSource(catalog: string, request: SiteRequest, plan: SitePlan) {
  return canonicalHash([siteFrontierVersion, catalog, request, plan]);
}
export type SitePayload =
  | CrossingWork
  | RegionalPageWork
  | RegionalWindowWork
  | {
      readonly op: "frontier.group";
      readonly source: string;
      readonly version: typeof siteFrontierVersion;
      readonly cells: readonly Cell[];
    }
  | {
      readonly op: "frontier.read";
      readonly source: string;
      readonly version: typeof siteFrontierVersion;
      readonly cell: Cell;
    }
  | {
      readonly op: "frontier";
      readonly request: SiteRequest;
      readonly plan: SitePlan;
      readonly version: typeof siteFrontierVersion;
      readonly cell: Cell;
    }
  | { readonly op: "plan"; readonly request: SiteRequest; readonly observation?: SiteObservation }
  | {
      readonly op: "geometry";
      /** Ephemeral binding to one host-issued physical survey, never a grant. */
      readonly passage?: string;
      readonly request: SiteRequest;
      readonly plan: SitePlan;
      readonly detail: "near" | "far";
      readonly begin: number;
      readonly firstSurface: number;
      readonly end: number;
    };
export type GeometryReply = SiteGeometry | "split";
const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const vec = (v: unknown, n: number): boolean =>
  Array.isArray(v) && v.length === n && v.every(finite);
const style = (v: unknown) => record(v) && finite(v.period) && finite(v.richness) && finite(v.hue);
const array = (v: unknown, max: number): v is unknown[] => Array.isArray(v) && v.length <= max;
const integer = (v: unknown, low: number, high: number): v is number =>
  finite(v) && Number.isSafeInteger(v) && v >= low && v <= high;
const text = (v: unknown): v is string => typeof v === "string" && v.length > 0 && v.length <= 512;
/** @param v - Role in a bounded packet. @returns Whether the bounded wire fields have the required shape; trusted linkage is realm-local. */
function item(v: unknown): v is SiteItem {
  return (
    record(v) &&
    text(v.id) &&
    text(v.form) &&
    finite(v.width) &&
    finite(v.depth) &&
    finite(v.floors) &&
    style(v.style) &&
    typeof v.entrance === "boolean" &&
    // A packet can describe the joined service, not opt another body in
    // through a truthy lookalike. Placement and replay check the linkage.
    (v.pavedEntry === undefined || v.pavedEntry === true) &&
    (v.bay === undefined ||
      (record(v.bay) && text(v.bay.owner) && text(v.bay.parent) && text(v.bay.dependency))) &&
    (v.support === "land" || v.support === "water") &&
    (v.pin === undefined || vec(v.pin, 2)) &&
    (v.region === undefined || vec(v.region, 4)) &&
    (v.joint === undefined || (record(v.joint) && text(v.joint.peer) && finite(v.joint.inset))) &&
    (v.allowedCells === undefined || (array(v.allowedCells, 2304) && v.allowedCells.every(finite)))
  );
}
/** @param v - Decoded packet data. @returns Structural request, for exact numeric admission in the pack. */
function request(v: unknown): v is SiteRequest {
  return (
    record(v) &&
    !Object.hasOwn(v, "siteSource") &&
    integer(v.size, 5, 48) &&
    finite(v.seed) &&
    finite(v.cellSize) &&
    finite(v.vegetation) &&
    finite(v.relief) &&
    finite(v.rivers) &&
    finite(v.lakes) &&
    style(v.style) &&
    (v.measurements === undefined || validSiteMeasurements(v.measurements)) &&
    (v.frontages === undefined ||
      (array(v.frontages, 16) &&
        v.frontages.length > 0 &&
        v.frontages.every(
          (f) =>
            record(f) &&
            text(f.id) &&
            text(f.type) &&
            signedCell(f.min) &&
            signedCell(f.end) &&
            vec(f.count, 2) &&
            (f.publicLead === undefined || validPublicLead(f.publicLead)) &&
            (f.crossLink === undefined || validPublicLead(f.crossLink)) &&
            (f.continuity === undefined || f.continuity === true) &&
            (f.maxWallGap === undefined ||
              (finite(f.maxWallGap) &&
                f.maxWallGap > 0 &&
                f.maxWallGap <= Number.MAX_SAFE_INTEGER)) &&
            (f.wallShare === undefined ||
              (finite(f.wallShare) && f.wallShare > 0 && f.wallShare <= 1)) &&
            (f.walkWidth === undefined ||
              (typeof f.walkWidth === "number" && f.walkWidth >= 0.9 && f.walkWidth < 2.5)) &&
            (f.promenade === undefined ||
              (array(f.promenade, 2) &&
                f.promenade.length === 2 &&
                f.promenade.every(signedCell))) &&
            (f.outline === undefined ||
              (array(f.outline, 24) && f.outline.length >= 3 && f.outline.every(signedCell))) &&
            (f.sharedGrade === undefined || (f.sharedGrade === true && f.subdivide === true)) &&
            (f.sideSeam === undefined || (f.sideSeam === true && f.pageSeam === true)) &&
            (f.pageSeam === undefined ||
              (f.pageSeam === true && f.subdivide === true && exactSeamPitch(v.cellSize))) &&
            (f.subdivide === undefined || f.subdivide === true) &&
            (f.collectorLane === undefined ||
              (typeof v.cellSize === "number" && fitsCollectorLane(v.cellSize, f.collectorLane))) &&
            (f.transverseLane === undefined ||
              (typeof v.cellSize === "number" &&
                fitsCollectorLane(v.cellSize, f.transverseLane))) &&
            (f.floors === undefined || vec(f.floors, 2)) &&
            (f.style === undefined || style(f.style)),
        ))) &&
    array(v.samples, v.size * v.size * 7) &&
    v.samples.every((s) => record(s) && vec(s.at, 2) && text(s.layer) && finite(s.value)) &&
    array(v.items, 80) &&
    v.items.every(item) &&
    array(v.links, 8192) &&
    v.links.every(
      (l) => record(l) && text(l.kind) && text(l.from) && text(l.to) && finite(l.distance),
    ) &&
    reachPacket(v, v.size, v.links)
  );
}
/** @param v - World recipe or proposed result.
 * @param linked - Derived locally from the exact installed receiver, never a packet flag.
 * @param bearing - Whether this receiver can decode signed survey normals.
 * @returns Structural plan, before independent verification. */
function plan(v: unknown, linked = false, bearing = false): v is SitePlan {
  return (
    record(v) &&
    !Object.hasOwn(v, "siteSource") &&
    integer(v.size, 5, 48) &&
    finite(v.seed) &&
    finite(v.cellSize) &&
    style(v.style) &&
    (v.blockStreets === undefined ||
      (v.districts !== undefined &&
        v.avenue === undefined &&
        v.tributary === undefined &&
        blockStreetShape(v.blockStreets, bearing))) &&
    (v.avenue === undefined ||
      (v.districts !== undefined &&
        record(v.avenue) &&
        (v.feeders === undefined ||
          (linked &&
            array(v.feeders, 1) &&
            v.feeders.length === 1 &&
            record(v.feeders[0]) &&
            Object.keys(v.feeders[0]).length === 2 &&
            v.feeders[0].port === v.avenue.port)) &&
        Object.keys(v.avenue).length === 3 &&
        text(v.avenue.zone) &&
        text(v.avenue.port) &&
        array(v.avenue.cells, 256) &&
        v.avenue.cells.length >= 5 &&
        v.avenue.cells.every(signedCell))) &&
    (v.feeders === undefined ||
      (array(v.feeders, 4) &&
        v.feeders.length > 0 &&
        v.feeders.every(
          (f) =>
            record(f) &&
            text(f.port) &&
            array(f.cells, 2304) &&
            f.cells.length >= 2 &&
            f.cells.every((i) => integer(i, 0, 2303)),
        ))) &&
    (v.tributary === undefined ||
      (v.avenue === undefined &&
        v.districts === undefined &&
        v.feeders === undefined &&
        tributaryShape(v.tributary))) &&
    (v.districts === undefined ||
      (array(v.districts, v.blockStreets === undefined ? frontageGroupLimit : blockPremisesLimit) &&
        v.districts.length > 0 &&
        v.districts.every(
          (d) =>
            record(d) &&
            text(d.zone) &&
            text(d.port) &&
            signedCell(d.front) &&
            (d.advanceMm === undefined ||
              (d.frontNormal !== undefined && integer(d.advanceMm, 50, 6000))) &&
            (d.frontNormal === undefined ||
              (v.blockStreets !== undefined && isStreetNormal(d.frontNormal, bearing))) &&
            record(d.item) &&
            signedCell(d.item.at) &&
            integer(d.item.turn, 0, 3) &&
            finite(d.item.y) &&
            item(d.item),
        ))) &&
    array(v.tiles, 2304) &&
    v.tiles.length === v.size * v.size &&
    v.tiles.every(
      (t) =>
        record(t) &&
        finite(t.y) &&
        finite(t.vegetation) &&
        finite(t.rock) &&
        ["road", "bridge", "excluded", "water"].every((k) => typeof t[k] === "boolean"),
    ) &&
    (v.preparedWater === undefined ||
      (array(v.preparedWater, 80) && v.preparedWater.every(text))) &&
    array(v.placed, 80) &&
    v.placed.every(
      (p) => record(p) && item(p) && vec(p.at, 2) && integer(p.turn, 0, 3) && finite(p.y),
    ) &&
    [v.rivers, v.lakes].every(
      (groups) =>
        array(groups, 3) && groups.every((g) => array(g, 2304) && g.every((c) => vec(c, 2))),
    )
  );
}
function signedCell(v: unknown): v is Cell {
  return (
    Array.isArray(v) &&
    v.length === 2 &&
    integer(v[0], -2147483647, 2147483647) &&
    integer(v[1], -2147483647, 2147483647)
  );
}
/** @param candidate - Already structurally checked proposal.
 * @param kit - Host's actual local installation. @param catalog - Explicit
 * correlated lock of the packet. @returns Exclusive spring admission:
 * neither historic sources nor sealed spring recipients may silently
 * cross the edition boundary. Full geometry still has to be proved. */
function permittedSpring(candidate: SitePlan, kit?: SiteInstallation, catalog?: unknown) {
  if (
    (candidate.districts?.length ?? 0) > frontageGroupLimit &&
    !installedUrbanBlocks(kit, catalog)
  )
    return false;
  if (candidate.blockStreets !== undefined && !installedBlockStreets(kit, catalog)) return false;
  if (
    candidate.districts?.some((p) => p.advanceMm !== undefined) &&
    (!installedPromenadeWalk(kit, catalog) ||
      !candidate.blockStreets?.some((g) => g.walkWidth !== undefined))
  )
    return false;
  if (
    candidate.districts?.some((p) => p.frontNormal !== undefined) &&
    !installedStreetFronts(kit, catalog)
  )
    return false;
  if (
    candidate.blockStreets?.some((g) => g.collectorLane !== undefined) &&
    !installedStreetLanes(kit, catalog)
  )
    return false;
  if (
    candidate.blockStreets?.some((g) => g.transverseLane !== undefined) &&
    !installedStreetJunctions(kit, catalog)
  )
    return false;
  if (candidate.blockStreets?.some((g) => g.subdivide) && !installedUrbanPairs(kit, catalog))
    return false;
  if (
    candidate.blockStreets?.some((g) => g.walkWidth !== undefined) &&
    !installedPromenadeWalk(kit, catalog)
  )
    return false;
  if (candidate.blockStreets?.some((g) => g.crossLink) && !installedUrbanLink(kit, catalog))
    return false;
  if (candidate.blockStreets?.some((g) => g.publicLead) && !installedPublicLead(kit, catalog))
    return false;
  if (candidate.blockStreets?.some((g) => g.promenade) && !installedPromenade(kit, catalog))
    return false;
  if (candidate.blockStreets?.some((g) => g.spans) && !installedUrbanRims(kit, catalog))
    return false;
  const run = candidate.tributary;
  return run
    ? run.catalog === catalog && installedTributary(kit, catalog)
    : !needsTributary(kit?.stock);
}
/** One independently linked small retained terrain recipe; never a World archive or an owner directory. */
function portableTerrain(
  raw: unknown,
  kit: SiteInstallation,
  origin: DiscoveryAnchor,
  timeline: string,
  uncharteredSurvey = false,
): PortableTerrain {
  const recipe = decodeAssetRecipeRecord(raw);
  const { construction } = recipe;
  const provider = kit.stock.landscape?.provider ?? siteBuilder("surface");
  const pin = kit.metadata.packPin(provider.split(":")[0] ?? "");
  if (
    recipe.catalog !== kit.metadata.lock ||
    recipe.recipeVersion !== 1 ||
    recipe.provider !== provider ||
    recipe.packageDigest !== pin?.digest ||
    recipe.outputType !== siteType("surface") ||
    !record(construction) ||
    !request(construction.request) ||
    !plan(construction.plan) ||
    !Array.isArray(construction.edges) ||
    construction.edges.length !== 0 ||
    !Array.isArray(construction.decisions) ||
    construction.decisions.length !== 0
  )
    throw Error("Unlinked portable terrain recipe");
  const { request: original, plan: field, siteSource } = construction;
  // Only the original small, simple carrier fits this profile. Stock poses,
  // new owners, authored frontage volumes and measured/district plans still
  // require the original general Site read path.
  if (
    original.size > regionalPageSourceLimits.size ||
    original.samples.length > regionalPageSourceLimits.samples ||
    original.items.length ||
    original.links.length ||
    original.measurements !== undefined ||
    original.crossings !== undefined ||
    original.frontages !== undefined ||
    original.populations !== undefined ||
    field.placed.length ||
    field.districts !== undefined ||
    field.blockStreets !== undefined ||
    field.avenue !== undefined ||
    field.tributary !== undefined ||
    field.crossings !== undefined ||
    field.feeders !== undefined
  )
    throw Error("Portable read requires a bounded original terrain carrier");
  // Simple Standard surveys normally omit typed intent. Allow precisely
  // that original shape for nonpublishing terrain evidence only; stripping
  // a required archived charter/source cannot obtain this compatibility.
  if (uncharteredSurvey && siteSource === undefined && !needsSiteSource(original, kit, true))
    return { recipe, request: original, plan: field };
  if (
    !record(siteSource) ||
    siteSource.priorRevision !== 0 ||
    Object.keys(siteSource).length !== 3 ||
    !record(siteSource.ir)
  )
    throw Error("Portable read requires a bounded original terrain carrier");
  const ir = siteSource.ir;
  if (
    ir.schemaVersion !== 1 ||
    ir.op !== "World.Generate" ||
    ir.world !== origin.world ||
    ir.timeline !== timeline ||
    ir.catalog !== origin.catalog ||
    ir.effectiveSeed !== origin.seed ||
    !record(ir.scope) ||
    ir.scope.frame !== origin.frame ||
    !Array.isArray(ir.constraints) ||
    !Array.isArray(ir.rules) ||
    !Array.isArray(ir.overrides)
  )
    throw Error("Regional page does not match the retained charter origin");
  return {
    recipe,
    request: original,
    plan: field,
    // These are bounded retained data, not a live admission: executeSiteWork
    // rechecks their digest and uses the installed, typed charter projection.
    ir: ir as unknown as GenerationIR,
  };
}

/** Authenticate the detached packet's profile before mapping to a typed observer. */
function portablePayload(
  v: Record<string, unknown>,
  kit: SiteInstallation | undefined,
  op: "frontier.regional-page" | "frontier.regional-window",
): DecodedRegionalPage | DecodedRegionalWindow {
  const version = op === "frontier.regional-page" ? regionalPageProfile : regionalWindowProfile;
  if (
    !kit ||
    v.catalog !== kit.metadata.lock ||
    v.version !== version ||
    Object.keys(v).length !== 6 ||
    typeof v.intentHash !== "string" ||
    !/^[a-f0-9]{64}$/u.test(v.intentHash)
  )
    throw Error(
      op === "frontier.regional-page"
        ? "Invalid portable regional page packet"
        : "Invalid portable regional window packet",
    );
  if (op === "frontier.regional-page") {
    const intent = readRegionalPageIntent(v.intent, kit.metadata.lock);
    return {
      ...portableTerrain(v.recipe, kit, intent.scope.origin, intent.head.timeline),
      op,
      version: regionalPageProfile,
      intent,
      intentHash: v.intentHash,
    };
  }
  const { intent, window } = readRegionalWindowIntent(v.intent, kit.metadata.lock);
  return {
    ...portableTerrain(v.recipe, kit, intent.origin, intent.head.timeline, !!window.reconnaissance),
    op,
    version: regionalWindowProfile,
    intent,
    intentHash: v.intentHash,
    window,
  };
}

/** @param v - Input after byte-budget check and canonical JSON decoding.
 * @param installation - Worker-local stock selected before decoding, not part of the input.
 * @returns Typed worker operation. */
export function payload(
  v: unknown,
  installation?: SiteInstallation,
):
  | Exclude<SitePayload, CrossingWork | RegionalPageWork | RegionalWindowWork>
  | DecodedCrossing
  | DecodedRegionalPage
  | DecodedRegionalWindow {
  if (!record(v)) throw Error("Invalid site request packet");
  const linked = installedConnector(installation, v.catalog);
  const bearing = installedUrbanBearing(installation, v.catalog);
  if (
    (installation?.connectors && !linked) ||
    Object.hasOwn(v, "connectors") ||
    Object.hasOwn(v, "tributary") ||
    Object.hasOwn(v, "installation")
  )
    throw Error("Unlinked connector packet");
  if (v.passage !== undefined && v.op !== "geometry") throw Error("Misplaced course binding");
  if (v.op === "frontier.regional-page" || v.op === "frontier.regional-window")
    return portablePayload(v, installation, v.op);
  if (v.op === "frontier.crossing") {
    if (
      !installation ||
      !Object.hasOwn(v, "catalog") ||
      v.catalog !== installation.metadata.lock ||
      v.version !== siteFrontierVersion ||
      Object.keys(v).length !== 6 ||
      typeof v.reviewHash !== "string" ||
      !/^[0-9a-f]{64}$/u.test(v.reviewHash)
    )
      throw Error("Invalid regional crossing packet");
    const intent = readCrossingIntent(v.review, installation.metadata.lock);
    const recipe = decodeAssetRecipeRecord(v.recipe);
    const { construction } = recipe;
    const provider = installation.stock.landscape?.provider ?? siteBuilder("surface");
    const pin = installation.metadata.packPin(provider.split(":")[0] ?? "");
    if (
      recipe.catalog !== installation.metadata.lock ||
      recipe.recipeVersion !== 1 ||
      recipe.provider !== provider ||
      recipe.packageDigest !== pin?.digest ||
      recipe.outputType !== siteType("surface") ||
      !record(construction) ||
      construction.siteSource !== undefined ||
      !request(construction.request) ||
      construction.request.items.length !== 0 ||
      construction.request.frontages !== undefined ||
      construction.request.crossings !== undefined ||
      !plan(construction.plan) ||
      construction.plan.rivers.length === 0 ||
      construction.plan.placed.length !== 0 ||
      construction.plan.districts !== undefined ||
      construction.plan.avenue !== undefined ||
      construction.plan.tributary !== undefined ||
      construction.plan.feeders !== undefined
    )
      throw Error("Regional preview requires the original unoccupied Standard terrain carrier");
    return {
      op: v.op,
      version: v.version,
      recipe,
      review: intent.document,
      reviewHash: v.reviewHash,
      intent,
      request: construction.request,
      plan: construction.plan,
    };
  }
  if (v.op === "frontier.read" || v.op === "frontier.group") {
    // A read cannot attach a replacement plan, changed role, altered terrain or
    // partial dependency list. A new source must use the full admission route.
    if (
      v.version !== siteFrontierVersion ||
      typeof v.catalog !== "string" ||
      typeof v.source !== "string" ||
      !/^[0-9a-f]{64}$/.test(v.source) ||
      Object.keys(v).length !== 5
    )
      throw Error("Invalid continuation read");
    if (v.op === "frontier.group") {
      if (
        !Array.isArray(v.cells) ||
        v.cells.length < 2 ||
        v.cells.length > 3 ||
        !v.cells.every(signedCell) ||
        new Set(v.cells.map((c) => c.join(":"))).size !== v.cells.length
      )
        throw Error("Invalid continuation addresses");
      return { op: v.op, version: v.version, cells: v.cells, source: v.source };
    }
    if (!signedCell(v.cell)) throw Error("Invalid continuation read");
    return { op: v.op, version: v.version, cell: v.cell, source: v.source };
  }
  if (!request(v.request)) throw Error("Invalid site request packet");
  if (
    v.request.frontages?.some((z) => z.crossLink) &&
    (!installedUrbanLink(installation, v.catalog) || !crossLinks(v.request.frontages))
  )
    throw Error("Unlinked or missing opposite public crossing");
  if (
    v.request.frontages?.some((z) => z.publicLead) &&
    !installedPublicLead(installation, v.catalog)
  )
    throw Error("Unlinked public alignment");
  if (
    v.request.frontages?.some((z) => z.continuity) &&
    !installedUrbanContinuity(installation, v.catalog)
  )
    throw Error("Unlinked promenade continuity preference");
  if (
    v.request.frontages?.some((z) => z.wallShare !== undefined) &&
    !installedUrbanWallShare(installation, v.catalog)
  )
    throw Error("Unlinked measured wall share");
  if (
    v.request.frontages?.some((z) => z.maxWallGap !== undefined) &&
    !installedUrbanGap(installation, v.catalog)
  )
    throw Error("Unlinked street wall gap");
  if (
    v.request.frontages?.some((z) => z.sharedGrade) &&
    !installedSharedGrade(installation, v.catalog)
  )
    throw Error("Unlinked shared grade");
  if (v.request.frontages?.some((z) => z.sideSeam) && !installedSideSeam(installation, v.catalog))
    throw Error("Unlinked lateral split");
  if (v.request.frontages?.some((z) => z.pageSeam) && !installedPageSeam(installation, v.catalog))
    throw Error("Unlinked split foundation");
  if (v.request.frontages?.some((z) => z.promenade && !promenadeFrame(z.promenade, bearing)))
    throw Error("Invalid signed street bearing");
  if (v.request.frontages && !validPromenadeWalks(v.request.frontages, v.request.cellSize, bearing))
    throw Error("Invalid sidewalk profile");
  if (
    v.request.frontages?.some((z) => z.walkWidth !== undefined) &&
    !installedPromenadeWalk(installation, v.catalog)
  )
    throw Error("Unlinked promenade sidewalk");
  if (v.request.frontages?.some((z) => z.promenade) && !installedPromenade(installation, v.catalog))
    throw Error("Unlinked signed promenade");
  if (v.request.frontages?.some((z) => z.outline) && !installedUrbanRims(installation, v.catalog))
    throw Error("Unlinked signed district outline");
  if (
    v.request.frontages?.some((f) => f.collectorLane !== undefined) &&
    !installedStreetLanes(installation, v.catalog)
  )
    throw Error("Unlinked signed road profile");
  if (
    v.request.frontages?.some((z) => z.transverseLane !== undefined) &&
    !installedStreetJunctions(installation, v.catalog)
  )
    throw Error("Unlinked signed motor junction");
  if (
    v.request.frontages?.some((z) => z.subdivide) &&
    !installedUrbanPairs(installation, v.catalog)
  )
    throw Error("Unlinked signed subdivision");
  if (v.op === "plan") {
    const observed = v.observation;
    if (observed === undefined) return { op: "plan", request: v.request };
    const maxCell = v.request.size ** 2 - 1;
    if (
      !record(observed) ||
      !plan(observed.plan) ||
      observed.plan.blockStreets !== undefined ||
      observed.plan.avenue !== undefined ||
      observed.plan.tributary !== undefined ||
      !pairedReaches(v.request, observed.plan) ||
      !array(observed.blocked, 2304) ||
      !observed.blocked.every((i): i is number => integer(i, 0, maxCell))
    )
      throw Error("Invalid site observation packet");
    return {
      op: "plan",
      request: v.request,
      observation: { plan: observed.plan, blocked: observed.blocked },
    };
  }
  if (
    v.op === "frontier" &&
    plan(v.plan, linked, bearing) &&
    permittedSpring(v.plan, installation, v.catalog) &&
    collectorAgreement(v.request.frontages, v.plan.blockStreets) &&
    pairedReaches(v.request, v.plan) &&
    v.version === siteFrontierVersion &&
    signedCell(v.cell)
  )
    return {
      op: "frontier",
      request: v.request,
      plan: v.plan,
      version: v.version,
      cell: [v.cell[0], v.cell[1]],
    };
  if (
    v.op === "geometry" &&
    plan(v.plan, linked, bearing) &&
    collectorAgreement(v.request.frontages, v.plan.blockStreets) &&
    permittedSpring(v.plan, installation, v.catalog) &&
    pairedReaches(v.request, v.plan) &&
    (v.detail === "near" || v.detail === "far") &&
    integer(v.begin, 0, v.plan.size - 1) &&
    integer(v.end, v.begin + 1, v.plan.size) &&
    integer(v.firstSurface, 0, 20_000_000) &&
    (v.passage === undefined ||
      (!(v.plan.feeders && v.plan.avenue) &&
        typeof v.passage === "string" &&
        /^[0-9a-f]{64}$/.test(v.passage) &&
        v.detail === "near" &&
        v.begin === 0 &&
        v.firstSurface === 0 &&
        v.end === v.plan.size &&
        v.plan.size <= 32))
  )
    return {
      op: "geometry",
      ...(v.passage !== undefined && { passage: v.passage }),
      request: v.request,
      plan: v.plan,
      begin: v.begin,
      firstSurface: v.firstSurface,
      end: v.end,
      detail: v.detail,
    };
  throw Error("Invalid site materialization packet");
}
/** @param v - Worker result. @param expected - Original request, mandatory for named decks.
 * @param connector - Client-local receiver, not supplied by the worker.
 * @param catalog - Sender lock covered by the verified packet and trace correlation.
 * @returns Classified proposal before authoritative verification. */
export function siteReply(
  v: unknown,
  expected?: SiteRequest,
  connector?: SiteInstallation,
  catalog?: string,
): SiteResult {
  if (!record(v) || Object.hasOwn(v, "connectors") || Object.hasOwn(v, "installation"))
    throw Error("Invalid site solve reply");
  if (
    v.kind === "Witness" &&
    plan(
      v.plan,
      installedConnector(connector, catalog),
      installedUrbanBearing(connector, catalog),
    ) &&
    permittedSpring(v.plan, connector, catalog) &&
    collectorAgreement(expected?.frontages, v.plan.blockStreets) &&
    pairedReaches(expected, v.plan) &&
    (!(v.plan.avenue || v.plan.blockStreets) || !!expected?.frontages?.length) &&
    integer(v.work, 0, 20000000)
  )
    return { kind: "Witness", plan: v.plan, work: v.work };
  if (
    v.kind === "Unresolved" &&
    typeof v.detail === "string" &&
    v.detail.length <= 8192 &&
    (v.reason === "Unsupported" ||
      v.reason === "RejectedAssignment" ||
      v.reason === "BudgetExceeded" ||
      v.reason === "IncompleteContext" ||
      v.reason === "SearchExhausted")
  )
    return { kind: "Unresolved", reason: v.reason, detail: v.detail };
  throw Error("Unclassified site solve reply");
}
const bounds = (v: unknown): v is SiteBounds => record(v) && vec(v.min, 3) && vec(v.max, 3);
const mats = new Set([
  "earth",
  "stone",
  "wood",
  "roof",
  "leaf",
  "cloth",
  "metal",
  "glass",
  "water",
  "light",
]);
/** Check proportional allocation, attributed coverage and index ownership before upload.
 * @param v - One transferred draw. @returns Structurally valid batch. */
function batch(v: unknown, maxBytes: number): v is SiteBatch {
  if (
    !record(v) ||
    typeof v.material !== "string" ||
    !mats.has(v.material) ||
    !(v.positions instanceof Float32Array) ||
    !(v.normals instanceof Float32Array) ||
    !(v.colors instanceof Float32Array) ||
    !(v.indices instanceof Uint16Array || v.indices instanceof Uint32Array) ||
    !array(v.parts, Math.min(131072, Math.floor(maxBytes / 40)))
  )
    return false;
  const n = v.positions.length / 3,
    faces = v.indices.length / 3;
  if (
    !Number.isInteger(n) ||
    !Number.isInteger(faces) ||
    faces <= 0 ||
    v.normals.length !== 3 * n ||
    v.colors.length !== 4 * n
  )
    return false;
  // Reject backings larger than the nominated slices before inspecting their contents:
  // a tiny view can otherwise retain an arbitrarily large transferred allocation.
  const streams = [v.positions, v.normals, v.colors, v.indices];
  if (
    streams.some(
      (a) =>
        !(a.buffer instanceof ArrayBuffer) ||
        a.byteOffset !== 0 ||
        a.byteLength !== a.buffer.byteLength,
    ) ||
    streams.reduce((bytes, a) => bytes + a.byteLength, 0) > maxBytes
  )
    return false;
  for (const index of v.indices) if (index >= n) return false;
  for (const f of v.positions) if (!Number.isFinite(f)) return false;
  for (const f of v.normals) if (!Number.isFinite(f)) return false;
  for (const f of v.colors) if (!(f >= 0 && f <= 1)) return false;
  let end = 0;
  for (const r of v.parts) {
    if (
      !record(r) ||
      (r.owner !== null && !text(r.owner)) ||
      !text(r.part) ||
      r.firstFace !== end ||
      !integer(r.faceCount, 1, faces - end)
    )
      return false;
    end += r.faceCount;
  }
  return end === faces;
}
/** @param v - Untrusted result for a strip. @returns Attributed data or a narrower strip request. */
export function geometryReply(v: unknown, maxBytes = siteOutputBytes): GeometryReply {
  if (v === "split") return v;
  if (
    !record(v) ||
    (v.detail !== "near" && v.detail !== "far") ||
    !bounds(v.bounds) ||
    !array(v.owners, 80) ||
    !array(v.batches, 10) ||
    !v.batches.every((b) => batch(b, maxBytes)) ||
    geometryBytes(v.batches) > maxBytes
  )
    throw Error("Invalid site geometry reply");
  const owners = v.owners.map((o) => {
    if (!record(o) || !text(o.id) || !bounds(o.bounds)) throw Error("Invalid site owner");
    return { id: o.id, bounds: o.bounds };
  });
  const c = v.coverage;
  if (
    (v.nextSurface !== undefined && !integer(v.nextSurface, 1, 20_000_000)) ||
    !record(c) ||
    !integer(c.size, 5, 48) ||
    !finite(c.cellSize) ||
    !integer(c.firstRow, 0, c.size - 1) ||
    !integer(c.endRow, c.firstRow + 1, c.size)
  )
    throw Error("Invalid site strip coverage");
  return {
    ...(v.nextSurface === undefined ? {} : { nextSurface: v.nextSurface }),
    detail: v.detail,
    bounds: v.bounds,
    owners,
    batches: v.batches,
    coverage: { size: c.size, cellSize: c.cellSize, firstRow: c.firstRow, endRow: c.endRow },
  };
}
/** @param packet - Exact owned UTF-8 bytes, containing operation, LOD and strip identity.
 * @returns SHA-256 correlation key independently recomputed after ownership transfer. */
export async function packetHash(packet: ArrayBuffer): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", packet);
  return Array.from(new Uint8Array(hash), (v) => v.toString(16).padStart(2, "0")).join("");
}

function ownedBounds({ min, max }: SiteBounds): SiteBounds {
  // Do not keep an array with unrelated properties alive via the lease.
  if (![min[0], min[1], min[2], max[0], max[1], max[2]].every(finite))
    throw Error("Incomplete signed bounds");
  return { min: [min[0], min[1], min[2]], max: [max[0], max[1], max[2]] };
}

/** @param raw - Correlated output. @param frontier - Host-verified signed field.
 * @param cell - Exact requested block, independent of worker claims.
 * @param maxBytes - Partition of the original dispatch reservation, including its header.
 * @returns A position-bounded complete strip or a verified all-retained block. */
export function frontierReply(
  raw: unknown,
  frontier: SiteFrontier,
  cell: Cell,
  maxBytes = siteOutputBytes,
): FrontierBlock {
  if (
    !Number.isSafeInteger(maxBytes) ||
    maxBytes < frontierHeaderBytes ||
    maxBytes > siteOutputBytes
  )
    throw RangeError("Invalid signed envelope allowance");
  if (
    !record(raw) ||
    !Array.isArray(raw.cell) ||
    raw.cell.length !== 2 ||
    raw.cell[0] !== cell[0] ||
    raw.cell[1] !== cell[1]
  )
    throw Error("Uncorrelated continuation block");
  if (insideFrontier(frontier, cell)) {
    if (raw.geometry !== undefined) throw Error("Unexpected geometry over retained survey");
    return { cell: [cell[0], cell[1]] };
  }
  const owners = frontier.growth?.plots(cell),
    count = owners?.length ?? 0;
  const dense = issuedDensePages(frontier);
  if (count > 1 && !dense) throw Error("Legacy signed packet requires a single owner");
  if (count > densePageOwnerLimit) throw Error("Signed page owner allowance exceeded");
  const geometry = geometryReply(raw.geometry, maxBytes);
  if (
    geometry === "split" ||
    geometry.nextSurface !== undefined ||
    geometry.detail !== "near" ||
    geometry.coverage.size !== frontierSide ||
    geometry.coverage.firstRow !== 0 ||
    geometry.coverage.endRow !== frontierSide ||
    geometry.coverage.cellSize !== frontier.plan.cellSize ||
    geometry.owners.length !== count ||
    !geometry.owners.every((o, i) => o.id === owners?.[i]?.item.id) ||
    !geometry.batches.length
  )
    throw Error("Incomplete continuation block");
  if (frontierPacketBytes(geometry) > (dense ? Math.min(maxBytes, densePageBytes) : maxBytes))
    throw Error("Signed envelope exceeds its allowance");
  // Only exact granted owners can be staged. One pitch of slack covers the
  // last half quad, signed collar arms and scatter crowns at a station edge.
  const reach = (frontierSide / 2 + 1) * frontier.plan.cellSize;
  const contains = (id: string) => owners?.some(({ item }) => item.id === id) ?? false;
  for (const b of geometry.batches) {
    if (
      b.parts.some((p) => (p.owner !== null && !contains(p.owner)) || p.part === "geologic-section")
    )
      throw Error("Undeclared continuation owner");
    for (let i = 0; i < b.positions.length; i++) {
      const v = b.positions[i] ?? NaN;
      if (i % 3 === 1 ? v < -64 || v > 256 : Math.abs(v) > reach)
        throw Error("Continuation exceeds its frame");
    }
  }
  if (dense && !verifyFrontierStock(frontier, cell, geometry))
    throw Error("Unverified plural signed stock geometry");
  // A missing channel mesh also gives a negative solid ray. Require an actual
  // indexed wet vertex at each declared station independently of native readback.
  const wet = new Map<number, number>(),
    pitch = frontier.plan.cellSize;
  const station = (x: number) => {
    const i = Math.round(x / pitch + frontierSide / 2 - 0.5);
    return i >= 0 && i < frontierSide && Math.fround((i + 0.5 - frontierSide / 2) * pitch) === x
      ? i
      : -1;
  };
  for (const batch of geometry.batches)
    if (batch.material === "water") {
      for (const part of batch.parts)
        if (
          part.owner === null &&
          (part.part === "water" || part.part === "shallows" || part.part === "cascade")
        ) {
          for (let t = part.firstFace * 3; t < (part.firstFace + part.faceCount) * 3; t++) {
            const k = Number(batch.indices[t]) * 3;
            const i = station(Number(batch.positions[k])),
              j = station(Number(batch.positions[k + 2]));
            if (i >= 0 && j >= 0) {
              const index = j * frontierSide + i;
              const h = Number(batch.positions[k + 1]);
              if (wet.has(index) && wet.get(index) !== h)
                throw Error("Contradictory channel stage");
              wet.set(index, h);
            }
          }
        }
    }
  for (let j = 0; j < frontierSide; j++)
    for (let i = 0; i < frontierSide; i++) {
      const t = frontier.sample(cell[0] * frontierSide + i, cell[1] * frontierSide + j);
      if (t.port && t.water && wet.get(j * frontierSide + i) !== Math.fround(t.y))
        throw Error("Missing channel station");
    }
  if (frontier.plan.tributary && !supportsTributary(frontier, cell, geometry))
    throw Error("Broken signed tributary section");
  if (frontier.valleyCourse === "guides/v1" && !supportsValleyCourse(frontier, cell, geometry))
    throw Error("Broken signed valley section");
  // Rebuild only the admitted metadata columns. Keeping even one raw part
  // object could pin extensions or the rest of the payload behind an
  // evicted sibling. The tightly validated numeric streams stay zero-copy.
  return {
    cell: [cell[0], cell[1]],
    geometry: {
      detail: geometry.detail,
      coverage: geometry.coverage,
      bounds: ownedBounds(geometry.bounds),
      owners: geometry.owners.map(({ id, bounds }) => ({ id, bounds: ownedBounds(bounds) })),
      batches: geometry.batches.map(({ material, positions, normals, indices, colors, parts }) => ({
        material,
        positions,
        normals,
        indices,
        colors,
        parts: parts.map(({ owner, part, firstFace, faceCount }) => ({
          owner,
          part,
          firstFace,
          faceCount,
        })),
      })),
    },
  };
}

/** Validate the entire ordered receipt before making even its first page
 * available to a caller. Independently charged siblings cannot alias their
 * transferred backing stores, even with different cells or typed views.
 * @param raw - Correlated worker payload. @param source - Complete retained fingerprint.
 * @param field - Host-verified signed survey. @param cells - Ordered caller addresses.
 * @returns Complete independent page set, or a typed pre-construction refusal. */
export function frontierGroupReply(
  raw: unknown,
  source: string,
  field: SiteFrontier,
  cells: readonly Cell[],
): readonly FrontierBlock[] | "source-missing" | "split" {
  if (raw === "source-missing" || raw === "split") return raw;
  if (!Array.isArray(raw) || raw.length !== cells.length || cells.length < 2 || cells.length > 3)
    throw Error("Incomplete signed group");
  const allowance = Math.floor(siteOutputBytes / cells.length);
  const buffers = new Set<ArrayBuffer>();
  return cells.map((cell, i) => {
    const value: unknown = raw[i];
    if (!record(value) || value.source !== source) throw Error("Foreign grouped source");
    const page = frontierReply(value, field, cell, allowance);
    if (page.geometry) {
      for (const batch of page.geometry.batches)
        for (const view of [batch.positions, batch.normals, batch.indices, batch.colors]) {
          const buffer = view.buffer;
          if (
            !(buffer instanceof ArrayBuffer) ||
            buffer.byteLength !== view.byteLength ||
            buffers.has(buffer)
          )
            throw Error("Aliased grouped storage");
          buffers.add(buffer);
        }
    }
    return page;
  });
}
