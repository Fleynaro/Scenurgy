import {
  canonicalHash,
  ContractFault,
  freezeData,
  planarOverlaps,
  planarTicks,
  type PlanarBounds,
} from "@scenurgy/contracts";
import { latticeBounds, latticeFootprint, type GenerationSnapshot } from "@scenurgy/generation";
import type { Cell } from "@scenurgy/settlement-pack";
import { centeredSiteClaimChart } from "@scenurgy/settlement-pack/frontier";
import {
  captureSettlementDemand,
  discoverySide,
  inactiveRegionalSettlementRole,
  planRegionalDiscoveryScope,
  regionalSettlementCapability,
  regionalSettlementFootprint,
  trialRegionalSettlement,
  verifyRegionalSettlement,
  type DiscoveryAnchor,
  type DiscoveryEdgeInput,
  type DiscoveryScope,
  type RegionalDiscoveryPolicy,
  type RegionalSettlementDemand,
} from "@scenurgy/settlement-pack/regional-discovery";
import { siteFrame, type SiteInstallation } from "@scenurgy/settlement-pack/specialists";
import { coveredByExclusiveClaims, type WorldJournal } from "@scenurgy/world";
import { openFrontierReader } from "../../compute/site";
import { readRegionalSettlementSource } from "../settlement-hold";
import { routeConnect } from "../transport/native-connect-contract";
import {
  inspectRegionalCandidateBearing,
  regionalBearingPageBytes,
  regionalStripBounds,
  type RegionalBearingServices,
  type RegionalTerrainReader,
} from "./regional-bearing";
import { hasEmbeddedBearing } from "./regional-grade";
import {
  readRetainingSelection,
  regionalPairOutput,
  type RegionalRetainingSelection,
} from "./regional-pair-profile";
export type { RegionalRetainingSelection } from "./regional-pair-profile";
import { certifyRegionalLotShape } from "./regional-lot-binding";
import { measureRegionalCandidateLot, regionalLotWalkEnvelope } from "./regional-lot-stock";
import { hasRegionalSequence } from "./regional-sequence-contract";
import type { readSingleRegionalPair } from "./regional-pair-occupancy";
import { measureWindowCrossing } from "./regional-window-evidence";
import type { ScopedRegionalNativeCensus } from "./regional-native-census";

const edition = "site:regional-dry-selection/v1";
const retainingEdition = "site:regional-retaining-selection/v1";
const maxContributingClaims = 8; // Same held-road and held-lot reservation use envelopes.
const addressLimit = 2 ** 27;
const absent = { kind: "Unresolved", reason: "IncompleteContext" } as const;
const stale = { kind: "Unresolved", reason: "Stale" } as const;
const denied = { kind: "Refused", reason: "Scope" } as const;
const unsupported = { kind: "Unresolved", reason: "Unsupported" } as const;
const maxScoutWork = 4 * discoverySide ** 2; // one two-region search plus its independent readback

/** Explicit host-owned scope for a detached decision. A stream/camera can
 * read the result only after this policy has narrowed the capability. */
export interface RegionalSelectionPolicy {
  readonly discovery: RegionalDiscoveryPolicy;
  /** Supported construction role/ranges without any plot or object locations. */
  readonly demand: RegionalSettlementDemand;
  /** Hard exact strip width in millimetres (2,000–4,000 in 250 mm steps). */
  readonly pavementWidthMm: number;
  /** Explicit separate depth and grade ceilings; never inferred from rough terrain. */
  readonly retaining?: RegionalRetainingSelection;
}
/** Regional demand can share the normal Worker without dropping a contender
 * on a busy realm. Pass the application pool's deferred credit admission,
 * not an eager submission that allocates packets before space is reserved. */
export type RegionalSelectionServices = Omit<RegionalBearingServices, "pool"> & {
  readonly pool: Extract<
    RegionalBearingServices["pool"],
    { readonly prepareAfterAdmission: unknown }
  >;
};

type OriginalGround = Extract<
  Awaited<ReturnType<typeof readRegionalSettlementSource>>,
  { kind: "Source" }
>;
interface ReadOnlyGround {
  readonly source: OriginalGround;
  current(): boolean;
}
const readers = new WeakMap<
  WorldJournal,
  {
    readonly before: GenerationSnapshot;
    readonly pool: RegionalSelectionServices["pool"]["prepareAfterAdmission"];
    readonly pinned: string;
    readonly read: Promise<RegionalTerrainReader>;
  }
>();

/** Borrow the ordinary two-order signed delivery for one exact World capture.
 * Two independent regional calls must not both pay an eager cold admission
 * against the single stateful realm. No second pool or resident geometry cache
 * is created; both borrow the existing two-demand coordinator. Its lifetime
 * follows this original head, while each demand retains its own cancellation.
 * @param journal - Live World. @param before - Exact snapshot being borrowed.
 * @param original - Exact unmodified carrier surveyed by each caller.
 * @param services - Existing persistent Worker. @returns Signed page channel. */
function borrowGround(
  journal: WorldJournal,
  before: GenerationSnapshot,
  original: OriginalGround,
  services: RegionalSelectionServices,
) {
  const pool = services.pool.prepareAfterAdmission;
  const pinned = original.carrier.recipe.digest;
  const prior = readers.get(journal);
  const { head, view } = before;
  if (
    prior?.before.head === head &&
    prior.before.view === view &&
    prior.pool === pool &&
    prior.pinned === pinned
  )
    return prior.read;
  const { request, source } = original;
  const read = openFrontierReader(
    services.pool,
    request,
    source,
    services.telemetry,
    services.trace,
    head.catalog,
    { slots: 2, width: 2, maxPageBytes: regionalBearingPageBytes, onDispatch: () => {} },
    undefined,
    () => journal.head() === head && journal.read() === view,
  );
  readers.set(journal, { before, pool, pinned, read });
  return read;
}

/** @param raw - Untrusted coarse address. @returns Whether it fits this partition. */
function validRegion(raw: unknown): raw is Cell {
  return (
    Array.isArray(raw) &&
    raw.length === 2 &&
    raw.every((i) => typeof i === "number" && Number.isSafeInteger(i) && Math.abs(i) < addressLimit)
  );
}

/** Select one pairing for this entire 2×2 coarse tile. Only the seed and
 * tile influence it, so opposite visitors agree without shared mutable state.
 * @param tile - Signed tile indices (floor divided, including negative).
 * @param seed - Retained World seed. @returns Shared pairing direction. */
async function pairAxis(tile: Cell, seed: RegionalDiscoveryPolicy["seed"]) {
  const hex = await canonicalHash({ edition, seed, tile, purpose: "adjacent-coarse-regions" });
  return Number.parseInt(hex.slice(-1), 16) & 1;
}

/** @param discovery - Explicit authored region policy.
 * @param anchor - Exact current World identity (not a camera position).
 * @param region - One incident coarse address. @param signal - Lifetime.
 * @returns The same canonical pair for either independently requested side. */
export async function pairedRegionalScope(
  discovery: RegionalDiscoveryPolicy,
  anchor: DiscoveryAnchor,
  region: Cell,
  signal: AbortSignal,
) {
  // Capture policy and region before the first asynchronous handoff. The two
  // possible adjacent edges are cheap to scope and cannot issue readings.
  // Checking afterwards could accept a mutable widening while awaiting the seed.
  if (!validRegion(region)) return denied;
  const unit: Cell = [region[0] || 0, region[1] || 0];
  const mate = (i: 0 | 1) => 4 * Math.floor(unit[i] / 2) + 1 - unit[i];
  const pairs = [
    [unit, [mate(0), unit[1]]],
    [unit, [unit[0], mate(1)]],
  ] as const;
  const scopes = pairs.map((edge) =>
    planRegionalDiscoveryScope(discovery, anchor, regionalSettlementCapability, edge),
  );
  // A paired edge cut by a policy boundary is denied for both recipients;
  // it cannot become a noncanonical edge to a third region.
  const axis = await pairAxis([Math.floor(unit[0] / 2), Math.floor(unit[1] / 2)], anchor.seed);
  signal.throwIfAborted();
  const scope = scopes[axis];
  return scope ?? denied;
}

interface Attempt {
  readonly choice: string;
  readonly outcome:
    | "Occupied"
    | "NeedsEarthworks"
    | "NoNativeMate"
    | "LotOutsideDelivery"
    | "OutsideProspectiveHold"
    | "NoAssetEnvelope"
    | "Qualified";
  /** Conservative per-alternative memory reservation, including refused trials. */
  readonly allowance: number;
  /** Classified physical raised refusal, with no raw geometry or untrusted payload. */
  readonly failedCheck?: string;
  /** Exact changed triangle proof; extrema are conservative touching-face heights. */
  readonly earthworks?: {
    readonly datumM: number;
    readonly lowerM: number;
    readonly upperM: number;
    readonly pages: number;
  };
}

/** Propose the first seeded ranked alternative with *actual* supported pavement,
 * an indexed apron and the whole-width transition at both output tiers.
 * @param journal - The live original World, not a scratch writer.
 * @param kit - Exact installed native Stock and Routes capabilities.
 * @param policy - Authored role, width and limited read scope; no exact geometry.
 * @param region - One coarse address, not a plot, page index, or camera grant.
 * @param services - World application's existing bounded Site ComputePool.
 * @param signal - Observation lifetime; changed/cancelled Worlds cannot select.
 * @returns Detached decision or classified evidence gap; issues no commands. */
export function selectRegionalSettlement(
  journal: WorldJournal,
  kit: SiteInstallation,
  policy: RegionalSelectionPolicy,
  region: Cell,
  services: RegionalSelectionServices,
  signal: AbortSignal,
) {
  return measureSelection(journal, kit, policy, region, services, signal);
}

/** The scoped planner's native read must remain detached from existing hold
 * admission. Edge is exact; its original observed lateral station is not. */
export interface ScopedNativeEdge {
  readonly edge: DiscoveryEdgeInput;
  readonly cutMm: number;
  readonly terrain: string;
  readonly witness: string;
  readonly transverseStation?: number;
  current(): boolean;
}

/** Measure a named canonical edge rather than re-pairing it from an address.
 * @param census - Optional original prior-native observation for this exact
 * World and edge; neither a detached resident list nor a hold brand. */
export async function inspectScopedNativeSettlement(
  journal: WorldJournal,
  kit: SiteInstallation,
  policy: RegionalSelectionPolicy,
  scoped: ScopedNativeEdge,
  services: RegionalSelectionServices,
  signal: AbortSignal,
  census?: ScopedRegionalNativeCensus,
) {
  const ground =
    census &&
    (await import("./regional-native-census")).readScopedCensusSource(
      journal,
      kit,
      census,
      scoped.edge,
      policy,
    );
  if (ground && ground.kind !== "Ground") return ground;
  return measureSelection(journal, kit, policy, scoped.edge[0], services, signal, ground, scoped);
}

async function measureSelection(
  journal: WorldJournal,
  kit: SiteInstallation,
  policy: RegionalSelectionPolicy,
  region: Cell,
  services: RegionalSelectionServices,
  signal: AbortSignal,
  surveyed?: ReadOnlyGround,
  scoped?: ScopedNativeEdge,
) {
  const { telemetry, trace } = services;
  const span = telemetry.start("site.regional.selection", {}, telemetry.extract(trace));
  let status: "ok" | "error" = "error";
  try {
    const result = await select(
      journal,
      kit,
      policy,
      region,
      { ...services, trace: telemetry.inject(span) },
      signal,
      surveyed,
      scoped,
    );
    span.setAttribute(
      "site.region.selection.mode",
      scoped ? "window-preview" : surveyed ? "repeat-preview" : "original",
    );
    span.setAttribute("site.region.selection.outcome", result.kind);
    if (result.kind === "Qualified")
      span.setAttributes({
        "site.region.selection.rank": result.rank,
        "site.region.selection.pages": result.budget.candidatePages,
        "site.region.selection.bytes": result.budget.qualifiedCharge,
      });
    else span.setAttribute("site.region.selection.reason", result.reason);
    telemetry.log("debug", "site.regional.selection.checked", span);
    status = "ok";
    return result;
  } finally {
    telemetry.finish(span, signal.aborted ? "cancelled" : status);
  }
}

interface AdditionalRegionalSelection {
  readonly kind: "MeasuredReadOnly";
  readonly prior: Extract<
    Awaited<ReturnType<typeof readSingleRegionalPair>>,
    { kind: "Measured" }
  >["roster"];
  readonly candidate: QualifiedRegionalSettlement;
}
const additionalScopes = new WeakMap<
  AdditionalRegionalSelection,
  {
    readonly journal: WorldJournal;
    readonly kit: SiteInstallation;
    readonly policy: RegionalSelectionPolicy;
    readonly scope: DiscoveryScope;
    current(): boolean;
  }
>();

/** Only the matching host's fresh explicit review can borrow these source
 * facts. This is not a write grant and never registers the raw candidate. */
export function readAdditionalSelectionScope(
  journal: WorldJournal,
  kit: SiteInstallation,
  measured: AdditionalRegionalSelection,
) {
  const owned = additionalScopes.get(measured);
  return owned?.journal === journal && owned.kit === kit && owned.current() ? owned : undefined;
}

/** Inspect one disjoint second candidate within the original saved Director
 * policy, after physically authenticating the already occupied first group.
 * @param journal - Original World or authenticated read-only Continue.
 * @param kit - Matching pinned v1 installation.
 * @param region - One requested coarse address, never authoring approval.
 * @param services - Existing single bounded Site compute service.
 * @param signal - Review lifetime. @returns Evidence or refusal, never a hold token.
 * The new candidate cannot be used by either the old writer or its F11 gate. */
export async function inspectAdditionalRegionalSettlement(
  journal: WorldJournal,
  kit: SiteInstallation,
  region: Cell,
  services: RegionalSelectionServices,
  signal: AbortSignal,
) {
  if (!validRegion(region)) return denied;
  const address: Cell = [...region];
  const { repeatRegionalGround: reopen } = await import("./regional-repeat-source");
  const checked = await reopen(journal, kit, services, signal);
  if (checked.kind !== "Measured") return checked;
  const { source: ground, current, policy, roster } = checked;
  const scope = await pairedRegionalScope(policy.discovery, policy.discovery, address, signal);
  if (!current()) return stale;
  if (scope.kind !== "Scoped") return scope;
  const chart = centeredSiteClaimChart(ground.source.plan);
  if (!chart) return absent;
  try {
    // Disjoint on the absolute integer-mm chart, not on rounded GPU meshes.
    // Keep even unbuilt parts of old exclusive holds occupied.
    const requested = planarTicks(
      latticeBounds(
        scope.bounds.min,
        scope.bounds.end,
        ground.source.plan.cellSize,
        chart.originMm,
      ),
      "",
    );
    if (
      ground.reservations.some(({ bounds }) => planarOverlaps(requested, planarTicks(bounds, "")))
    )
      return { kind: "Refused", reason: "OverlapsPriorReservation" } as const;
  } catch (error) {
    if (error instanceof ContractFault || error instanceof RangeError) return absent;
    throw error;
  }
  const candidate = await measureSelection(
    journal,
    kit,
    policy,
    address,
    services,
    signal,
    checked,
  );
  if (!current()) return stale;
  if (candidate.kind !== "Qualified") return candidate;
  const result: AdditionalRegionalSelection = freezeData({
    kind: "MeasuredReadOnly",
    prior: roster,
    candidate,
  });
  if (hasRegionalSequence(kit.metadata) && !journal.head().parent)
    additionalScopes.set(result, { journal, kit, current, scope, policy });
  return result;
}

/** Readout of physically qualified native stock. Not a delegated author token. */
export type QualifiedRegionalSettlement = Extract<
  Awaited<ReturnType<typeof select>>,
  { kind: "Qualified" }
>;
const choices = new WeakMap<
  QualifiedRegionalSettlement,
  {
    readonly journal: WorldJournal;
    readonly kit: SiteInstallation;
    readonly current: () => boolean;
    readonly scope: DiscoveryScope;
    readonly demand: RegionalSettlementDemand;
  }
>();

/** Internal hold-review gate; there is no public receipt registration method.
 * @param journal - Same live World. @param selected - Exact measured read object.
 * @returns Captured typed scope only when this read is still current. */
export function readCurrentRegionalSelection(
  journal: WorldJournal,
  selected: QualifiedRegionalSettlement,
) {
  const entry = choices.get(selected);
  return entry?.journal === journal && entry.current() ? entry : undefined;
}

/** @param road - Physically checked pavement in signed metres. @param lot - Checked complete native lot.
 * @param claims - Canonical disjoint lattice footprints. @returns Whether both actual positive-area
 * uses could consume distinct portions of the same future hold. The normal World coverage equation
 * needs recorded claim bounds, not fabricated claim IDs, for this detached check. */
function fitsProspectiveHold(
  road: PlanarBounds,
  lot: PlanarBounds,
  claims: readonly PlanarBounds[],
) {
  const a = planarTicks(road, "/regional/selection/road");
  const b = planarTicks(lot, "/regional/selection/lot");
  const owned = claims.map((bounds) => ({
    bounds,
    ticks: planarTicks(bounds, "/regional/selection/claim"),
  }));
  const linked = (query: typeof a) => {
    const source = owned.filter(({ ticks }) => planarOverlaps(ticks, query));
    return (
      source.length > 0 &&
      source.length <= maxContributingClaims &&
      coveredByExclusiveClaims(query, source)
    );
  };
  return !planarOverlaps(a, b) && linked(a) && linked(b);
}

/** Policy and independent signed reads are separate from the trace wrapper.
 * @param journal - The current World. @param kit - Exact providers.
 * @param policy - Bounded opt-in discovery. @param region - One coarse address.
 * @param services - Existing traced pool. @param signal - Lifetime. */
async function select(
  journal: WorldJournal,
  kit: SiteInstallation,
  policy: RegionalSelectionPolicy,
  region: Cell,
  services: RegionalSelectionServices,
  signal: AbortSignal,
  surveyed?: ReadOnlyGround,
  scoped?: ScopedNativeEdge,
) {
  signal.throwIfAborted();
  const before = journal.snapshot(),
    { head, view } = before;
  const current = () =>
    !signal.aborted &&
    journal.head() === head &&
    journal.read() === view &&
    (surveyed?.current() ?? true) &&
    (scoped?.current() ?? true);
  if (!current()) return stale;
  const anchor = { world: head.world, frame: siteFrame, catalog: head.catalog, seed: head.seed };
  const { pavementWidthMm: width, discovery } = policy;
  const demand = captureSettlementDemand(policy.demand);
  const retaining = readRetainingSelection(policy.retaining);
  if (policy.retaining !== undefined && (!retaining || !hasEmbeddedBearing(kit)))
    return unsupported;
  const profile = retaining ? retainingEdition : edition;
  if (!demand || !Number.isSafeInteger(width) || width < 2000 || width > 4000 || width % 250)
    return denied;
  const scope = scoped
    ? planRegionalDiscoveryScope(discovery, anchor, regionalSettlementCapability, scoped.edge)
    : await pairedRegionalScope(discovery, anchor, region, signal);
  if (!current()) return stale;
  if (scope.kind !== "Scoped") return scope;
  const across = scope.edge.axis === 0 ? 1 : 0;
  if (
    scoped?.transverseStation !== undefined &&
    (!Number.isSafeInteger(scoped.transverseStation) ||
      scoped.transverseStation <= scope.bounds.min[across] ||
      scoped.transverseStation >= scope.bounds.end[across] - 1)
  )
    return denied;
  // Only the matched catalogue proves a hard semantic refusal. Do this
  // before borrowing the original survey or charging the physical budget.
  if (head.catalog === kit.metadata.lock) {
    const inactive = inactiveRegionalSettlementRole(kit, demand.type);
    if (inactive) return inactive;
  }
  if (scope.maxSamples < maxScoutWork)
    return { kind: "Unresolved", reason: "BudgetExceeded" } as const;
  if (!kit.metadata.packPin(routeConnect.namespace)) return unsupported;
  const recovered =
    surveyed?.source ?? (await readRegionalSettlementSource(journal, kit, before, signal));
  if (recovered.kind !== "Source") return recovered;
  const { source, carrier, reservations } = recovered;
  if (scoped && scoped.terrain !== carrier.recipe.digest) return absent;
  const chart = centeredSiteClaimChart(source.plan);
  if (
    !chart ||
    carrier.pose.position.some((n) => n !== 0) ||
    carrier.pose.rotation.some((n, i) => n !== Number(i === 3))
  )
    return unsupported;
  if (scoped && scoped.cutMm !== chart.originMm[scope.edge.axis] + scope.edge.cut * chart.pitchMm)
    return denied;

  const seeded = await trialRegionalSettlement(
    scope,
    source,
    kit,
    carrier.recipe.digest,
    demand,
    signal,
  );
  if (!current()) return stale;
  if (seeded.kind !== "Proposed") return seeded;
  if (
    !(await verifyRegionalSettlement(
      scope,
      source,
      kit,
      carrier.recipe.digest,
      demand,
      seeded,
      signal,
    ))
  )
    return current() ? absent : stale;

  // The scout may retain at most two alternatives. Subdivide the one total
  // allowance in rank order, do not retry a failed job with a fresh grant.
  const attempted: Attempt[] = [];
  const visited = new Set<string>();
  const occupied = reservations.map(({ bounds }) => planarTicks(bounds, ""));
  const observedBytes = () => attempted.reduce((n, t) => n + t.allowance, 0);
  // Borrow common original terrain only within this exact (bounded) review.
  // Every candidate still charges and independently compares its own source
  // fingerprint. Sharing bytes does not turn an unknown into a valid mate.
  const localPages = retaining && new Map<string, Awaited<ReturnType<RegionalTerrainReader>>>();
  const incomplete = (reason: "BudgetExceeded" | "IncompleteContext") =>
    ({ kind: "Unresolved", reason, attempted, terrain: seeded.terrain }) as const;
  for (const [rank, choice] of seeded.alternatives.entries()) {
    signal.throwIfAborted();
    if (!current()) return stale;
    // A specific authorized station is a hard filter on already surveyed
    // alternatives. This bounded receiver can refuse, but never substitute.
    if (
      scoped?.transverseStation !== undefined &&
      scoped.transverseStation !== choice.entrance[across]
    )
      continue;
    const stations = regionalSettlementFootprint(scope.edge.axis, choice);
    if (!stations || stations.length !== choice.footprintStations)
      return incomplete("IncompleteContext");
    let claims;
    try {
      claims = latticeFootprint(stations, source.plan.cellSize, chart.originMm);
    } catch (error) {
      if (error instanceof ContractFault || error instanceof RangeError)
        return incomplete("IncompleteContext");
      throw error;
    }
    if (
      claims.some((bound) => {
        const ticks = planarTicks(bound, "");
        return occupied.some((other) => planarOverlaps(ticks, other));
      })
    ) {
      attempted.push({ choice: choice.id, outcome: "Occupied", allowance: 0 });
      continue;
    }
    // A footprint already rejected by an existing claim did not consume a
    // geometry allowance. Share unspent bytes across remaining ranks only.
    const allowance = Math.floor(
      (scope.maxBytes - observedBytes()) / (seeded.alternatives.length - rank),
    );
    for (const address of choice.pages) visited.add(address.join(":"));
    if (visited.size > scope.maxPages) return incomplete("BudgetExceeded");
    const proof = await canonicalHash({
      edition: profile,
      candidate: seeded.digest,
      choice: choice.id,
      width,
      ...(retaining && { retaining }),
      ...(scoped && {
        observedWindowEdge: scoped.witness,
        ...(scoped.transverseStation !== undefined && {
          transverseStation: scoped.transverseStation,
        }),
      }),
    });
    const read = await borrowGround(journal, before, recovered, services);
    if (!current()) return stale;
    const receive: RegionalTerrainReader = localPages
      ? async (cell, lifetime) => {
          lifetime.throwIfAborted();
          const address = cell.join(":");
          if (!current() || !visited.has(address)) throw Error("Unscoped regional source page");
          const cached = localPages.get(address);
          if (cached) return cached;
          const block = await read(cell, lifetime);
          lifetime.throwIfAborted();
          if (!current()) throw Error("Retired regional source page");
          localPages.set(address, block);
          return block;
        }
      : read;
    const bearing = await inspectRegionalCandidateBearing(
      kit,
      { ...recovered, current, scope, choice, chart, terrain: seeded.terrain },
      proof,
      width,
      services,
      signal,
      allowance,
      receive,
      retaining?.road,
    );
    if (!current()) return stale;
    if (bearing.kind === "NeedsEarthworks") {
      attempted.push({
        choice: choice.id,
        outcome: "NeedsEarthworks",
        allowance,
        earthworks: {
          datumM: bearing.datumM,
          lowerM: bearing.lowerM,
          upperM: bearing.upperM,
          pages: bearing.evidence.pages.length,
        },
      });
      continue; // Measured signed height disagreement, not assumed vacancy.
    }
    if (bearing.kind !== "BearingCandidate") {
      if (bearing.reason !== "Obstructed")
        return incomplete(
          bearing.reason === "BudgetExceeded" ? bearing.reason : "IncompleteContext",
        );
      attempted.push({
        choice: choice.id,
        outcome: "NoNativeMate",
        allowance,
        ...(retaining && { failedCheck: bearing.reason }),
      });
      continue;
    }
    const windowCrossing = scoped && measureWindowCrossing(bearing, scoped.cutMm, signal);
    if (scoped && !windowCrossing) {
      attempted.push({
        choice: choice.id,
        outcome: "NoNativeMate",
        allowance,
        failedCheck: "window-cut",
      });
      continue;
    }
    const lot = await measureRegionalCandidateLot(
      kit,
      bearing,
      current,
      signal,
      allowance - bearing.charge,
      retaining?.lot,
    );
    if (!current()) return stale;
    if (lot.kind !== "Measured") {
      if (
        lot.reason === "BudgetExceeded" ||
        lot.reason === "IncompleteContext" ||
        lot.reason === "SiteStock"
      )
        return incomplete(lot.reason === "BudgetExceeded" ? lot.reason : "IncompleteContext");
      const diagnostics = "diagnostics" in lot ? lot.diagnostics : undefined;
      const failure =
        diagnostics &&
        typeof diagnostics === "object" &&
        "stage" in diagnostics &&
        typeof diagnostics.stage === "string"
          ? diagnostics.stage
          : "stage" in lot && typeof lot.stage === "string"
            ? lot.stage
            : lot.reason;
      const outsidePage = failure === "outside-page" || failure === "delivery-bounds";
      attempted.push({
        choice: choice.id,
        outcome: outsidePage ? "LotOutsideDelivery" : "NoNativeMate",
        allowance,
        ...(retaining && { failedCheck: failure }),
      });
      continue;
    }
    if (retaining) {
      const { fromMm, toMm, edge } = bearing.evidence;
      const road = regionalStripBounds(fromMm, toMm, edge.axis, width);
      if (!fitsProspectiveHold(road, lot.use, claims)) {
        attempted.push({ choice: choice.id, outcome: "OutsideProspectiveHold", allowance });
        continue;
      }
    }
    // Prove the actual prepared asset as well as its footprint; a native
    // provider could return a real but unsupported indexed shape for this kit.
    const sdk = await certifyRegionalLotShape(kit, lot, proof);
    if (!current()) return stale;
    if (!sdk) {
      attempted.push({ choice: choice.id, outcome: "NoAssetEnvelope", allowance });
      continue;
    }
    const charge = bearing.charge + lot.charge + sdk.scratchBytes;
    if (charge > allowance) return incomplete("BudgetExceeded");
    // A current candidate can be sent over a review boundary; no typed arrays,
    // physical ownership handles, fake hold, or capabilities escape the scope.
    if (!bearing.frontage) return incomplete("IncompleteContext");
    attempted.push({ choice: choice.id, outcome: "Qualified", allowance });
    if (retaining && (!bearing.embedded || !lot.retaining || !bearing.lotSource))
      return incomplete("IncompleteContext");
    const venue = {
      provider: lot.row.provider,
      originMm: lot.originMm,
      use: lot.use,
      from: lot.from,
      to: lot.near.target,
      tiers: [lot.near.hash, lot.far.hash],
      digest: lot.seal,
      sdk: sdk.digest,
    };
    const measuredRoad = bearing.layouts.map(({ level, digest }) => ({ level, digest }));
    const nativeOutput =
      retaining &&
      (await regionalPairOutput({
        road: { originMm: bearing.evidence.originMm, tiers: measuredRoad, port: bearing.frontage },
        lot: {
          originMm: venue.originMm,
          use: venue.use,
          from: venue.from,
          to: venue.to,
          tiers: venue.tiers,
        },
      }));
    if (!current()) return stale;
    const receipt = {
      edition: profile,
      ...(retaining &&
        nativeOutput &&
        bearing.embedded &&
        lot.retaining &&
        bearing.lotSource && {
          retaining: {
            output: nativeOutput,
            road: bearing.embedded,
            lot: {
              limits: lot.retaining.limits,
              section: lot.retaining.section,
              sourcePage: bearing.lotSource.page,
            },
          },
        }),
      ...(scoped &&
        windowCrossing && {
          window: {
            observation: scoped.witness,
            crossing: windowCrossing,
            station: choice.entrance[across],
            ...(scoped.transverseStation !== undefined && {
              requestedStation: scoped.transverseStation,
            }),
            // Both native approach tiers were verified after measuring the complete
            // actual edge and a single complete adjoining one-page building.
            apron: regionalLotWalkEnvelope,
          },
        }),
      edge: scope.edge,
      edgeKey: seeded.edgeKey,
      source: carrier.recipe.digest,
      candidate: seeded.digest,
      choice: choice.id,
      rank,
      pavementWidthMm: width,
      plannedPlots: choice.plots.length,
      measuredVenues: 1 as const,
      frontage: bearing.frontage,
      road: measuredRoad,
      pages: bearing.evidence.pages,
      venue,
      terrain: seeded.terrain,
      attempted,
      budget: {
        qualifiedCharge: charge,
        allocatedBytes: observedBytes(),
        candidatePages: visited.size,
        stationReads: 2 * seeded.terrain.sampled,
      },
    };
    const digest = await canonicalHash(receipt);
    if (!current()) return stale;
    const qualified = freezeData({ kind: "Qualified" as const, digest, ...receipt });
    // A second fully measured body is still only an observation. Its copy
    // and its original object must both fail the exact old hold-review gate.
    if (!surveyed && !scoped) choices.set(qualified, { journal, kit, current, scope, demand });
    return qualified;
  }
  // Only actual covered source triangles with conflicting heights justify
  // an earthworks witness. Finite tested alternatives are not a city/no-city
  // decision for the rest of the world.
  const needsEarthworks =
    attempted.some((t) => t.outcome === "NeedsEarthworks") &&
    attempted.every((t) => t.outcome === "NeedsEarthworks" || t.outcome === "Occupied");
  return freezeData({
    kind: "Unresolved" as const,
    reason: needsEarthworks ? ("NeedsEarthworks" as const) : ("NoCheckedAlternative" as const),
    attempted,
    terrain: seeded.terrain,
    budget: { allocatedBytes: observedBytes(), candidatePages: visited.size },
  });
}
