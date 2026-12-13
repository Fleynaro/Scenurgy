import {
  canonicalHash,
  canonicalJson,
  freezeData,
  ContractFault,
  parseDurableId,
  parseSymbol,
  planarOverlaps,
  planarTicks,
  type DurableId,
} from "@scenurgy/contracts";
import type { GenerationSnapshot } from "@scenurgy/generation";
import { siteRoot, type Cell } from "@scenurgy/settlement-pack";
import { centeredSiteClaimChart } from "@scenurgy/settlement-pack/frontier";
import {
  captureSettlementDemand,
  discoverySide,
  regionalSettlementCapability,
  siteDiscoveryPartition,
  trialRegionalSettlement,
  verifyRegionalSettlement,
  type DiscoveryScope,
  type RegionalSettlementDemand,
} from "@scenurgy/settlement-pack/regional-discovery";
import {
  siteAuthority,
  siteFrame,
  type SiteInstallation,
  type SiteProviderPack,
} from "@scenurgy/settlement-pack/specialists";
import { WorldFault, type WorldJournal } from "@scenurgy/world";
import {
  measuredRegionalClaim,
  readRegionalReservation,
  type MeasuredRegionalClaim,
  regionalClaimAddress,
} from "../regional-reservations";
import {
  readRegionalSettlementSource,
  reviewRegionalClaimMaterial,
  settlementHoldSitePack,
  type RegionalScopedResident,
} from "../settlement-hold";
import {
  inspectPlannedSplitBearing,
  regionalStripBounds,
  type RegionalBearingServices,
} from "./regional-bearing";
import { pairedRegionalScope, type RegionalSelectionPolicy } from "./regional-selection";
import { regionalThroughSeamSitePack, type RegionalRoadHalf } from "./regional-seam";

const namespace = "regiongrant";
const version = "1.0.0";
const edition = "site:incident-road-grant/v1";
const partition = "site:incident-road-subcell/v1";
const marker = parseSymbol(namespace + ":IncidentClaim", "");
/** Retained exact physical adoption under one separately issued incident grant. */
export const neighborRoadWitnessType = parseSymbol(namespace + ":NativeTerminal", "");
const halves = ["lower", "upper"] as const;
const verifyReads = 4 * discoverySide ** 2;
const readback = parseDurableId(namespace + ":only-rebuild-claim-plan", "");
const unsupported = { kind: "Unresolved", reason: "Unsupported" } as const;
const incomplete = { kind: "Unresolved", reason: "IncompleteContext" } as const;
const stale = { kind: "Unresolved", reason: "Stale" } as const;
const incompatible = { kind: "Unresolved", reason: "RejectedAssignment" } as const;

/** Optional declaration for distinct incident grants. Uses the existing
 * generic World reservation transaction, not a new authoring opcode. */
export const regionalNeighborGrantSitePack: SiteProviderPack = freezeData({
  namespace,
  version,
  recipes: [],
  symbols: [
    {
      id: marker,
      kind: "value",
      label: "One independently authorized road half with exact shared terminal",
    },
    {
      id: neighborRoadWitnessType,
      kind: "type",
      label: "Separately authorized native incident road terminal",
    },
  ],
});

const pinned = (kit: SiteInstallation, p: SiteProviderPack) =>
  kit.metadata.packPin(p.namespace)?.version.startsWith(p.version + "-") === true;
const current = (world: WorldJournal, before: GenerationSnapshot, signal: AbortSignal) =>
  !signal.aborted && world.head() === before.head && world.read() === before.view;

interface Input {
  readonly scope: DiscoveryScope;
  readonly demand: RegionalSettlementDemand;
  readonly widthMm: number;
  readonly requested: RegionalRoadHalf;
}

/** @param journal - Exact live World. @param kit - Deliberately linked provider edition.
 * @param before - One authoritative snapshot. @param policy - Explicit broad editor intent.
 * @param region - Requested incident side (not a stock location). @param signal - Read lifetime.
 * @returns Captured independently scoped authority guards and one canonical opposite address. */
async function capture(
  journal: WorldJournal,
  kit: SiteInstallation,
  before: GenerationSnapshot,
  policy: RegionalSelectionPolicy,
  region: Cell,
  signal: AbortSignal,
): Promise<Input | undefined> {
  const { head } = before;
  if (
    head.parent ||
    head.catalog !== kit.metadata.lock ||
    !pinned(kit, regionalNeighborGrantSitePack) ||
    !pinned(kit, regionalThroughSeamSitePack) ||
    !pinned(kit, settlementHoldSitePack)
  )
    return undefined;
  const demand = captureSettlementDemand(policy.demand),
    widthMm = policy.pavementWidthMm;
  if (
    !demand ||
    !Number.isSafeInteger(widthMm) ||
    widthMm % 250 ||
    widthMm < 2000 ||
    widthMm > 4000
  )
    return undefined;
  const address: Cell = [region[0], region[1]];
  const scope = await pairedRegionalScope(
    policy.discovery,
    {
      world: head.world,
      seed: head.seed,
      catalog: head.catalog,
      frame: siteFrame,
    },
    address,
    signal,
  );
  if (
    scope.kind !== "Scoped" ||
    scope.maxSamples < verifyReads ||
    scope.capability !== regionalSettlementCapability ||
    !current(journal, before, signal)
  )
    return undefined;
  const requested =
    scope.edge.lower[0] === address[0] && scope.edge.lower[1] === address[1] ? "lower" : "upper";
  return { scope, demand, widthMm, requested };
}

/** Observe the bounded pair preparation in both review and F11 without
 * leaking per-vertex data into logs. @param journal - Current World.
 * @param kit - Producing edition. @param before - Authoritative capture.
 * @param input - Exact typed scope. @param commandId - Dispatch identity.
 * @param services - Existing pool and trace. @param signal - Lifetime.
 * @param existing - Only exact consumers of these same two real grants. */
async function plan(
  journal: WorldJournal,
  kit: SiteInstallation,
  before: GenerationSnapshot,
  input: Input,
  commandId: DurableId,
  services: RegionalBearingServices,
  signal: AbortSignal,
  existing?: readonly RegionalScopedResident[],
) {
  const { telemetry, trace } = services;
  const span = telemetry.start("site.region.incident.native", {}, telemetry.extract(trace));
  let status: "ok" | "error" = "error";
  try {
    const result = await planFootings(
      journal,
      kit,
      before,
      input,
      commandId,
      { ...services, trace: telemetry.inject(span) },
      signal,
      existing,
    );
    span.setAttribute("site.region.incident.qualified", result !== undefined);
    if (result)
      span.setAttributes({
        "site.region.incident.stations": result.stationReads,
        "site.region.incident.pageBytes": result.bytes,
      });
    telemetry.log("debug", "site.region.incident.checked", span);
    status = "ok";
    return result;
  } finally {
    telemetry.finish(span, signal.aborted ? "cancelled" : status);
  }
}

/** Build one small common *causal* native route plan, not a parent hold.
 * Both sides use the same scope/seed and stable first checked scout
 * decision; an existing matching peer grant never reranks it. A different
 * candidate or unsupported cut must be explicitly reviewed, not substituted.
 * @param journal - Original World. @param kit - Producing kit.
 * @param before - Exact source capture. @param input - Scoped normalized choice.
 * @param commandId - One eventual reviewed claim id; not a source/edge identity.
 * @param services - Same World compute pool. @param signal - Read lifetime.
 * @param existing - At most the actual committed expected same-edge beneficiaries. */
async function planFootings(
  journal: WorldJournal,
  kit: SiteInstallation,
  before: GenerationSnapshot,
  input: Input,
  commandId: DurableId,
  services: RegionalBearingServices,
  signal: AbortSignal,
  existing?: readonly RegionalScopedResident[],
) {
  const { scope, widthMm, demand } = input;
  const active = () => current(journal, before, signal);
  const original = await readRegionalSettlementSource(
    journal,
    kit,
    before,
    signal,
    existing ? { scoped: existing } : undefined,
  );
  if (original.kind !== "Source") return undefined;
  const { source, carrier } = original;
  const chart = centeredSiteClaimChart(source.plan);
  if (
    !chart ||
    carrier.pose.position.some((v) => v !== 0) ||
    carrier.pose.rotation.some((n, i) => n !== Number(i === 3))
  )
    return undefined;
  const found = await trialRegionalSettlement(
    scope,
    source,
    kit,
    carrier.recipe.digest,
    demand,
    signal,
  );
  if (
    found.kind !== "Proposed" ||
    !active() ||
    !(await verifyRegionalSettlement(
      scope,
      source,
      kit,
      carrier.recipe.digest,
      demand,
      found,
      signal,
    ))
  )
    return undefined;
  const [choice] = found.alternatives;
  if (!choice || !active()) return undefined;
  // This version fixes the partner's canonical obligation rather than
  // trying a different edge or recipe once a peer has been adopted.
  const intent = freezeData({
    edition,
    source: carrier.recipe.digest,
    scope,
    demand,
    candidate: found.digest,
    selected: choice.id,
    chart,
    widthMm,
  });
  const planDigest = await canonicalHash(intent);
  const physical = await inspectPlannedSplitBearing(
    kit,
    {
      ...original,
      current: active,
      scope,
      chart,
      choice,
      terrain: found.terrain,
    },
    planDigest,
    widthMm,
    services,
    signal,
  );
  if (!physical || !physical.seam.separatelyTerminated || !active()) return undefined;
  const { seam } = physical;
  const authority = siteAuthority(before.head, kit);
  const prepare = (half: RegionalRoadHalf) => {
    const side = seam.sides[half === "lower" ? 0 : 1];
    const { fromMm, toMm, edge } = physical[half].evidence;
    // Sub-cell reservations use the actual cut at the station centre,
    // unlike whole-cell scout rectangles. Only one open half can be spent.
    const bounds = regionalStripBounds(fromMm, toMm, edge.axis, widthMm);
    return measuredRegionalClaim(
      before,
      authority,
      input.requested === half ? commandId : readback,
      {
        owner: carrier.owner,
        ownerType: siteRoot,
        frame: carrier.frame,
        carrierRecipe: carrier.recipe.digest,
        partition,
        edge: [edge.axis, ...side.region],
        envelope: bounds,
        rectangles: [bounds],
        evidence: {
          edition,
          input: intent,
          plan: planDigest,
          cut: seam.shared,
          half,
          terminal: side.port,
        },
      },
    );
  };
  try {
    const [lower, upper] = await Promise.all([prepare("lower"), prepare("upper")]);
    if (
      !active() ||
      lower.plan.id === upper.plan.id ||
      planarOverlaps(planarTicks(lower.plan.envelope, ""), planarTicks(upper.plan.envelope, ""))
    )
      return undefined;
    return {
      lower,
      upper,
      seam,
      physical,
      choice: choice.id,
      stationReads: found.terrain.sampled * 2,
      bytes: physical.lower.evidence.pageBytes + physical.upper.evidence.pageBytes,
    };
  } catch (error) {
    if (error instanceof RangeError || error instanceof ContractFault) return undefined;
    throw error;
  }
}

/** @param journal - Exact current World. @param kit - Same installation.
 * @param claim - Reprepared single scope expected from its independent birth.
 * @returns Only the matching actual saved grant, never a placement receipt. */
async function observedGrant(
  journal: WorldJournal,
  kit: SiteInstallation,
  claim: MeasuredRegionalClaim,
) {
  const found = await readRegionalReservation(journal, claim.plan.id, kit.metadata);
  return found &&
    found.digest === claim.digest &&
    canonicalJson(found.proof) === canonicalJson(claim.plan.evidence) &&
    canonicalJson(found.claims.map((c) => c.bounds)) === canonicalJson(claim.plan.rectangles)
    ? found
    : undefined;
}

/** One side can be separately approved with no live peer. An already
 * present peer must be exactly the independently issued compatible charter.
 * No camera permit, matching AABB or old whole-cell hold qualifies here.
 * @param journal - Live World. @param kit - Exact opt-in edition.
 * @param policy - Authored regional selector. @param region - The one side's coarse address.
 * @param commandId - Explicit claim review identity. @param services - Existing Worker.
 * @param signal - Review lifetime. @returns Ordinary claim review or unresolved. */
export async function reviewNeighborRoadGrant(
  journal: WorldJournal,
  kit: SiteInstallation,
  policy: RegionalSelectionPolicy,
  region: Cell,
  commandId: DurableId,
  services: RegionalBearingServices,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  const before = journal.snapshot();
  const input = await capture(journal, kit, before, policy, region, signal);
  if (!current(journal, before, signal)) return stale;
  if (!input) return unsupported;
  const prepared = await plan(journal, kit, before, input, commandId, services, signal);
  if (!current(journal, before, signal)) return stale;
  if (!prepared) return incomplete;
  const own = prepared[input.requested];
  const commonCut = prepared.seam.shared;
  const choice = prepared.choice;
  const other = input.requested === "lower" ? prepared.upper : prepared.lower;
  if (before.view.reservation(own.plan.id)) return incompatible;
  const peer = before.view.reservation(other.plan.id);
  if (peer && !(await observedGrant(journal, kit, other))) return incompatible;
  return reviewRegionalClaimMaterial(
    journal,
    kit,
    own,
    choice,
    async (snapshot, lifetime) => {
      const replay = await plan(journal, kit, snapshot, input, commandId, services, lifetime);
      const matched =
        replay && replay[input.requested].digest === own.digest && replay.seam.shared === commonCut;
      return !!matched && (!peer || !!(await observedGrant(journal, kit, other)));
    },
    signal,
  );
}

/** @param grant - Exact one independently authored incident right.
 * @returns Its unique possible physical consumer; identity is not permission. */
function consumer(grant: DurableId) {
  return parseDurableId("regionroad:" + grant.slice("regionhold:".length), "");
}

/** @param journal - Source capture. @param kit - Producing edition.
 * @param before - Immutable journal snapshot. @param scope - Canonical incident pair.
 * @returns Known authenticated live grant records and their exact expected
 * physical consumers. Separate-grant custody can name only these two assets. */
async function issuedPair(
  journal: WorldJournal,
  kit: SiteInstallation,
  before: GenerationSnapshot,
  scope: DiscoveryScope,
) {
  const address = (half: RegionalRoadHalf) =>
    regionalClaimAddress({
      world: before.head.world,
      seed: before.head.seed,
      frame: siteFrame,
      partition,
      edge: [scope.edge.axis, ...scope.edge[half]],
    });
  const [lower, upper] = await Promise.all(halves.map(address));
  if (!lower || !upper || lower === upper) return undefined;
  const [grantedLower, grantedUpper] = await Promise.all([
    readRegionalReservation(journal, lower, kit.metadata),
    readRegionalReservation(journal, upper, kit.metadata),
  ]);
  if (
    !grantedLower ||
    !grantedUpper ||
    grantedLower.proof.edition !== edition ||
    grantedLower.proof.half !== "lower" ||
    grantedUpper.proof.edition !== edition ||
    grantedUpper.proof.half !== "upper" ||
    grantedLower.proof.cut !== grantedUpper.proof.cut
  )
    return undefined;
  const owners = { lower: consumer(lower), upper: consumer(upper) };
  const previous = {
    lower: before.view.asset(owners.lower),
    upper: before.view.asset(owners.upper),
  };
  const scoped = halves.flatMap((half) => {
    const asset = previous[half];
    return asset ? [{ asset, hold: half === "lower" ? lower : upper }] : [];
  });
  return { lower: grantedLower, upper: grantedUpper, owners, previous, scoped };
}

/** @param journal - Live or cold World. @param kit - Exact installation.
 * @param policy - Original typed narrow policy, never a grant by itself.
 * @param region - Either caller address. @param services - Same World pool.
 * @param signal - Lifetime. @returns Both independently rehabilitated claims
 * with actual measured terminal geometry, no resident ownership or writes. */
export async function readNeighborRoadGrants(
  journal: WorldJournal,
  kit: SiteInstallation,
  policy: RegionalSelectionPolicy,
  region: Cell,
  services: RegionalBearingServices,
  signal: AbortSignal,
) {
  const before = journal.snapshot();
  const input = await capture(journal, kit, before, policy, region, signal);
  if (!input) return undefined;
  const issued = await issuedPair(journal, kit, before, input.scope);
  if (!issued || !current(journal, before, signal)) return undefined;
  const prepared = await plan(
    journal,
    kit,
    before,
    input,
    readback,
    services,
    signal,
    issued.scoped,
  );
  if (
    !prepared ||
    prepared.lower.digest !== issued.lower.digest ||
    prepared.upper.digest !== issued.upper.digest ||
    prepared.seam.shared !== issued.lower.proof.cut ||
    !current(journal, before, signal)
  )
    return undefined;
  // Claim digests cover the whole independently observed plan, including
  // exact sub-cell rectangle, role and shared terminal witness.
  return { ...prepared, ...issued, requested: input.requested };
}

const dataObject = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

/** Recover the original bounded read policy from both *existing* grants,
 * never derive it from a camera address, a new demand, or their envelopes.
 * This is only input to the ordinary independent two-grant/F11 recheck.
 * @param journal - Verified root view. @param kit - Producing exact edition.
 * @param signal - Attached viewport lifetime. @returns Captured read request,
 * or no pair; the result itself is neither authorization nor a native receipt. */
export async function archivedNeighborRoadSelection(
  journal: WorldJournal,
  kit: SiteInstallation,
  signal: AbortSignal,
) {
  const before = journal.snapshot();
  if (
    before.head.parent ||
    before.head.catalog !== kit.metadata.lock ||
    !current(journal, before, signal)
  )
    return undefined;
  // This version's verified writer supports exactly one Terrain with these
  // two incident, one-rectangle grants. An extra or missing beneficiary
  // must never disappear from the reader's declared census.
  let observed;
  try {
    observed = before.view.occupancy(siteFrame, 8);
  } catch (error) {
    if (error instanceof WorldFault && error.code === "BudgetExceeded") return undefined;
    throw error;
  }
  const scopeIds = new Set(observed.reservations.map(({ obligation }) => obligation));
  if (
    scopeIds.size !== 2 ||
    observed.reservations.length !== scopeIds.size ||
    observed.assets.length !== 1 + scopeIds.size
  )
    return undefined;
  const verified = await Promise.all(
    [...scopeIds].map((id) => readRegionalReservation(journal, id, kit.metadata)),
  );
  const lower = verified.find((grant) => grant?.proof.half === "lower"),
    upper = verified.find((grant) => grant?.proof.half === "upper");
  if (
    !lower ||
    !upper ||
    lower.proof.edition !== edition ||
    upper.proof.edition !== edition ||
    typeof lower.proof.cut !== "string" ||
    upper.proof.cut !== lower.proof.cut ||
    !current(journal, before, signal)
  )
    return undefined;
  const input = lower.proof.input,
    counterpart = upper.proof.input;
  if (
    !dataObject(input) ||
    !dataObject(counterpart) ||
    input.edition !== edition ||
    canonicalJson(input) !== canonicalJson(counterpart) ||
    !dataObject(input.scope) ||
    !dataObject(input.scope.edge) ||
    !dataObject(input.demand) ||
    typeof input.widthMm !== "number"
  )
    return undefined;
  const scope = input.scope as unknown as DiscoveryScope;
  const anchor = {
    world: before.head.world,
    frame: siteFrame,
    catalog: before.head.catalog,
    seed: before.head.seed,
  };
  const policy: RegionalSelectionPolicy = {
    discovery: {
      ...anchor,
      partition: siteDiscoveryPartition,
      capability: regionalSettlementCapability,
      mode: "discover",
      regions: scope.regions,
      blocked: scope.blocked,
      maxSamples: scope.maxSamples,
      maxPages: scope.maxPages,
      maxBytes: scope.maxBytes,
    },
    demand: input.demand as unknown as RegionalSettlementDemand,
    pavementWidthMm: input.widthMm,
  };
  const [x, z] = Array.isArray(scope.edge.lower) ? scope.edge.lower : [];
  if (!Number.isSafeInteger(x) || !Number.isSafeInteger(z) || !Array.isArray(scope.edge.upper))
    return undefined;
  const region = scope.edge.lower;
  const reconciled = await pairedRegionalScope(policy.discovery, anchor, region, signal);
  return reconciled.kind === "Scoped" &&
    canonicalJson(reconciled) === canonicalJson(scope) &&
    current(journal, before, signal)
    ? { policy, region }
    : undefined;
}
