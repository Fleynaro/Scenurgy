import {
  ContractFault,
  GenerationGateway,
  canonicalJson,
  freezeData,
  parseSymbol,
  planarOverlaps,
  planarTicks,
  type DurableId,
  type PlanarBounds,
} from "@scenurgy/contracts";
import {
  latticeBounds,
  latticeFootprint,
  type GenerationSnapshot,
  type GenerationUnresolved,
} from "@scenurgy/generation";
import { siteRoot, type Cell } from "@scenurgy/settlement-pack";
import { centeredSiteClaimChart, planSiteFrontier } from "@scenurgy/settlement-pack/frontier";
import {
  captureSettlementDemand,
  planRegionalDiscoveryScope,
  regionalSettlementCapability,
  siteDiscoveryPartition,
  regionalSettlementFootprint,
  trialRegionalSettlement,
  verifyRegionalSettlement,
  type DiscoveryEdgeInput,
  type RegionalDiscoveryPolicy,
  type RegionalSettlementDemand,
} from "@scenurgy/settlement-pack/regional-discovery";
import {
  restoreSite,
  siteAuthority,
  siteFrame,
  siteGeneration,
  type SiteInstallation,
} from "@scenurgy/settlement-pack/specialists";
import {
  WorldFault,
  type AssetBinding,
  type WorldHistoryReader,
  type WorldJournal,
} from "@scenurgy/world";
import type {
  QualifiedRegionalSettlement,
  RegionalSelectionServices,
} from "./site/regional-selection";
import type { RegionalBearingServices } from "./site/regional-bearing";
import type { ReverifiedRegionalPrior } from "./site/regional-sequence-history";
import {
  hasRegionalSequence,
  parseRegionalPrior,
  type RegionalPrior,
  type ReceiveVerifiedRegionalPrior,
} from "./site/regional-sequence-contract";
import {
  measuredRegionalClaim,
  readRegionalReservation,
  regionalReservationVocabulary,
  withMeasuredRegionalClaim,
  type MeasuredRegionalClaim,
  type RegionalClaimMaterial,
} from "./regional-reservations";
import { hasEmbeddedBearing } from "./site/regional-grade";
import {
  readRetainedRegionalPairProfile,
  type RetainedRegionalPairProfile,
} from "./site/regional-pair-profile";

import {
  hasScopedReleaseWriter,
  hasScopedRepeatWrite,
  readScopedWindowHoldWitness,
  type ScopedWindowHoldWitness,
} from "./site/regional-window-write-contract";
import { matchScopedWindowHold } from "./site/regional-window-hold";
import type { ReviewedRepeat, VerifiedScopedRepeatPrior } from "./site/regional-repeat-write-proof";
import type { ScopedWindowReleaseApproval } from "./site/regional-window-write";

const scopedWindowAdmission = Symbol("scoped-window-admission");
const incomplete = { kind: "Unresolved", reason: "IncompleteContext" } as const;
const stale = { kind: "Unresolved", reason: "Stale" } as const;
const unsupported = { kind: "Unresolved", reason: "Unsupported" } as const;

/** Nonactivating application metadata. Host setup may opt in by linking this
 * vocabulary and an explicit review; standard generation never selects it. */
export const settlementHoldSitePack = freezeData({
  ...regionalReservationVocabulary,
  version: "2.0.0",
});

/** Dormant catalog marker for a held choice taken by the measured regional
 * selector. No new World operation or physical write grant is registered. */
export const measuredChoiceHoldSitePack = freezeData({
  namespace: "regionselect",
  version: "1.0.0",
  recipes: [],
  symbols: [
    {
      id: parseSymbol("regionselect:CheckedAlternative", ""),
      kind: "value" as const,
      label: "Candidate chosen by a detached measured regional policy",
    },
  ],
});

const selectedHoldVersion = "site:measured-hold-choice/v1";
const selectedRaisedHoldVersion = "site:measured-raised-hold-choice/v1";
/** Only an actual qualified in-memory receipt can prepare this reference.
 * Historical membership is then independently checked at held readback. */
interface MeasuredChoiceReference {
  readonly trial: string;
  readonly choice: string;
  readonly qualification: string;
}
type MeasuredHoldChoice = MeasuredChoiceReference &
  (
    | { readonly edition: typeof selectedHoldVersion }
    | {
        readonly edition: typeof selectedRaisedHoldVersion;
        readonly retaining: RetainedRegionalPairProfile;
      }
  );

/** Preserve the historic flat choice bytes exactly; the new matching
 * numeric profile scopes but never writes the two proposed owners. */
function referenceMeasuredHoldChoice(
  trial: string,
  choice: string,
  qualification: string,
  retaining?: RetainedRegionalPairProfile,
): MeasuredHoldChoice {
  return freezeData(
    retaining
      ? { edition: selectedRaisedHoldVersion, trial, choice, qualification, retaining }
      : { edition: selectedHoldVersion, trial, choice, qualification },
  );
}

/** Unknown archive data is checked before its selected index may be interpreted.
 * @param value - Candidate reference. @param kit - Pin enabling this data version. */
function validMeasuredChoice(value: unknown, kit: SiteInstallation): value is MeasuredHoldChoice {
  if (value === null || typeof value !== "object") return false;
  const ref = value as Partial<MeasuredChoiceReference> & {
    edition?: unknown;
    retaining?: unknown;
  };
  const version = kit.metadata.packPin(measuredChoiceHoldSitePack.namespace)?.version;
  if (
    version?.startsWith(measuredChoiceHoldSitePack.version + "-") !== true ||
    typeof ref.choice !== "string" ||
    !/^r_[a-f0-9]{16}_[0-9]{1,2}$/u.test(ref.choice) ||
    typeof ref.trial !== "string" ||
    !/^[a-f0-9]{64}$/u.test(ref.trial) ||
    typeof ref.qualification !== "string" ||
    !/^[a-f0-9]{64}$/u.test(ref.qualification)
  )
    return false;
  return ref.edition === selectedHoldVersion
    ? ref.retaining === undefined
    : ref.edition === selectedRaisedHoldVersion &&
        hasEmbeddedBearing(kit) &&
        readRetainedRegionalPairProfile(ref.retaining) !== undefined;
}

/** Review-only view of one reserved-not-built possibility. Facts and the
 * captured exact source verification remain inside the host. */
export interface SettlementHoldReview {
  readonly kind: "Review";
  readonly command: string;
  readonly hash: string;
  readonly edge: DurableId;
  readonly settlementAlternative: string;
}
const reviews = new WeakMap<
  SettlementHoldReview,
  {
    readonly journal: WorldJournal;
    readonly kit: SiteInstallation;
    readonly reviewed: MeasuredRegionalClaim;
    readonly check: (snapshot: GenerationSnapshot, signal: AbortSignal) => Promise<boolean>;
    readonly residents: readonly RegionalScopedResident[];
    readonly verifiedScopedPrior: boolean;
  }
>();

/** Known, exact previously owned bodies from distinct typed grants, not a
 * bypass for other occupied space. The caller also independently reopens
 * their original authorized geometry before making new claims. */
export interface RegionalScopedResident {
  readonly asset: AssetBinding;
  readonly hold: DurableId;
}

/** Recover the exact original terrain carrier with a capped occupancy census.
 * @param journal - Live World whose observation is being checked.
 * @param kit - Exact installed provider edition. @param snapshot - Read fence.
 * @param signal - Read lifetime. @param replay - Up to two exact already retained
 * same-hold bodies or explicitly scoped sibling grant consumers.
 * @returns Authenticated source and complete bounded reservations or an unresolved result. */
export async function readRegionalSettlementSource(
  journal: WorldHistoryReader,
  kit: SiteInstallation,
  snapshot: GenerationSnapshot,
  signal: AbortSignal,
  replay?:
    | {
        readonly asset: AssetBinding;
        readonly hold: DurableId;
        readonly companion?: AssetBinding;
      }
    | { readonly scoped: readonly RegionalScopedResident[] }
    | {
        readonly chain: ReverifiedRegionalPrior;
        /** Authentic current born pair, present only during actual replay. */
        readonly latest: readonly RegionalScopedResident[];
      }
    | {
        readonly repeated: VerifiedScopedRepeatPrior;
        readonly latest: readonly RegionalScopedResident[];
      },
) {
  const { head, view } = snapshot;
  const current = () => !signal.aborted && journal.head() === head && journal.read() === view;
  if (!current()) return stale;
  let inventory: ReturnType<typeof view.occupancy>;
  try {
    inventory = view.occupancy(siteFrame, 100);
  } catch (error) {
    if (error instanceof WorldFault && error.code === "BudgetExceeded") return incomplete;
    throw error;
  }
  const [owner, second] = view.byType(siteRoot, undefined, 2);
  const carrier = owner && view.asset(owner.id);
  let prior: readonly RegionalScopedResident[],
    cap = 2;
  if (replay && "chain" in replay) {
    const { priorResidents } = await import("./site/regional-sequence-history");
    const first = priorResidents(journal, kit, snapshot, replay.chain);
    if (
      !first ||
      (replay.latest.length !== 0 && replay.latest.length !== 2) ||
      replay.latest.some(({ hold }) => hold === replay.chain.link.hold)
    )
      return incomplete;
    if (!current()) return stale;
    prior = [...first, ...replay.latest];
    cap = 4;
  } else if (replay && "repeated" in replay) {
    const { scopedRepeatResidents } = await import("./site/regional-repeat-write-proof");
    const first = scopedRepeatResidents(journal, kit, snapshot, replay.repeated);
    if (
      !first ||
      (replay.latest.length !== 0 && replay.latest.length !== 2) ||
      replay.latest.some(({ hold }) => first.some((r) => r.hold === hold))
    )
      return incomplete;
    if (!current()) return stale;
    prior = [...first, ...replay.latest];
    cap = 4;
  } else {
    prior = !replay
      ? []
      : "scoped" in replay
        ? replay.scoped
        : [
            { asset: replay.asset, hold: replay.hold },
            ...(replay.companion ? [{ asset: replay.companion, hold: replay.hold }] : []),
          ];
  }
  // Each extra resident must be an exact named current projected binding
  // whose own still-live physical reservation comes from this very carrier.
  // A cap or a missing receipt never means that any other area is vacant.
  const assets = prior.map((r) => r.asset);
  if (
    assets.length > cap ||
    new Set(assets).size !== assets.length ||
    prior.some(({ asset, hold }) => {
      const used = view.reservationUse(asset.owner),
        claim = view.reservation(hold);
      return (
        view.asset(asset.owner) !== asset ||
        view.entity(asset.owner)?.status !== "live" ||
        asset.frame !== siteFrame ||
        asset.recipe.catalog !== head.catalog ||
        !claim ||
        claim.owner !== carrier?.owner ||
        claim.obligation !== hold ||
        claim.frame !== siteFrame ||
        claim.catalog !== head.catalog ||
        !used ||
        used.obligation !== hold ||
        used.recipe !== asset.recipe.digest
      );
    })
  )
    return incomplete;
  if (
    head.catalog !== kit.metadata.lock ||
    head.parent ||
    !owner ||
    owner.status !== "live" ||
    second ||
    inventory.assets.length !== 1 + assets.length ||
    !carrier ||
    inventory.assets.some((asset) => asset !== carrier && !assets.includes(asset)) ||
    carrier.owner !== owner.id ||
    carrier.recipe.catalog !== head.catalog
  )
    return incomplete;
  let restored: Awaited<ReturnType<typeof restoreSite>>;
  try {
    restored = await restoreSite(journal, undefined, kit);
  } catch {
    // A carrier whose eligible history cannot be reopened is not known
    // vacant. Never turn incomplete source evidence into a hold.
    signal.throwIfAborted();
    return current() ? incomplete : stale;
  }
  signal.throwIfAborted();
  if (!current()) return stale;
  const source = planSiteFrontier(restored.request, restored.plan, kit.stock, kit);
  if (source.kind !== "Planned") return incomplete;
  // Reservations were not used to guess the shape of the source. Their
  // exact overlap is checked in the same atomic admission as this proposal.
  return {
    kind: "Source",
    carrier,
    source,
    request: restored.request,
    continuation: restored.continuation,
    continuationPolicies: restored.continuationPolicies,
    reservations: inventory.reservations,
  } as const;
}

function centeredHoldEdition(kit: SiteInstallation): boolean {
  const version = kit.metadata.packPin(settlementHoldSitePack.namespace)?.version;
  const prefix = settlementHoldSitePack.version + "-";
  return (
    version?.startsWith(prefix) === true && /^[a-f0-9]{64}$/u.test(version.slice(prefix.length))
  );
}

/** Prepare one explicitly opted-in potential hold, never publish by a camera
 * or from appearance. The caller provides broad authored policy and a
 * coarse adjacent pair, not actual lot coordinates. The first verified
 * alternative is reviewable; issuing this receipt does not reserve anything. */
export function reviewSettlementHold(
  journal: WorldJournal,
  kit: SiteInstallation,
  policy: RegionalDiscoveryPolicy,
  neighbours: DiscoveryEdgeInput,
  demand: RegionalSettlementDemand,
  commandId: DurableId,
  signal: AbortSignal,
) {
  return prepareHoldReview(journal, kit, policy, neighbours, demand, commandId, signal);
}

/** Offer the exact engine-selected candidate to the ordinary reservation
 * review. Caller still needs separate authorization to act on that review.
 * @param journal - Same live World. @param selected - Original read receipt (not copied JSON).
 * @param commandId - Requested normal generation identity. @param signal - Review lifetime.
 * @returns Ordinary review or stale; never a write, road or dwelling asset. */
export async function reviewSelectedSettlementHold(
  journal: WorldJournal,
  selected: QualifiedRegionalSettlement,
  commandId: DurableId,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  // Existing historical readers need not load native qualification and its Worker
  // dependencies. The live adapter cannot fabricate a receipt on their behalf.
  const { readCurrentRegionalSelection } = await import("./site/regional-selection");
  signal.throwIfAborted();
  const entry = readCurrentRegionalSelection(journal, selected);
  if (!entry) return stale;
  const { kit, scope, demand } = entry;
  const retaining =
    selected.retaining &&
    readRetainedRegionalPairProfile({
      widthMm: selected.pavementWidthMm,
      output: selected.retaining.output,
      road: selected.retaining.road.limits,
      lot: selected.retaining.lot.limits,
    });
  if (selected.retaining && !retaining) return unsupported;
  const reference = referenceMeasuredHoldChoice(
    selected.candidate,
    selected.choice,
    selected.digest,
    retaining,
  );
  if (!validMeasuredChoice(reference, kit)) return unsupported;
  const review = await prepareHoldReview(
    journal,
    kit,
    {
      ...scope.origin,
      partition: siteDiscoveryPartition,
      capability: scope.capability,
      mode: "discover",
      regions: scope.regions,
      blocked: scope.blocked,
      maxSamples: scope.maxSamples,
      maxPages: scope.maxPages,
      maxBytes: scope.maxBytes,
    },
    [scope.edge.lower, scope.edge.upper],
    demand,
    commandId,
    signal,
    reference,
  );
  return entry.current() ? review : stale;
}

/** The fresh scoped-write edition never accepts the old detached brands.
 * Its own trusted host must supply one exact live reviewed author envelope. */
export async function reviewScopedWindowHold(
  journal: WorldJournal,
  kit: SiteInstallation,
  approval: ScopedWindowReleaseApproval,
  commandId: DurableId,
  signal: AbortSignal,
) {
  const { readScopedWindowApproval } = await import("./site/regional-window-write");
  signal.throwIfAborted();
  const check = readScopedWindowApproval(journal, kit, approval);
  if (!check || commandId !== check.witness.command + ":reserve") return stale;
  const { native, witness, policy, edge, repeat, services } = check;
  const retaining =
    native.retaining &&
    readRetainedRegionalPairProfile({
      widthMm: native.pavementWidthMm,
      output: native.retaining.output,
      road: native.retaining.road.limits,
      lot: native.retaining.lot.limits,
    });
  if (
    !retaining ||
    native.venue.provider !== witness.provider ||
    native.window?.station !== witness.transverseStation ||
    native.window.requestedStation !== witness.transverseStation
  )
    return unsupported;
  return prepareHoldReview(
    journal,
    kit,
    policy.discovery,
    edge,
    policy.demand,
    commandId,
    signal,
    referenceMeasuredHoldChoice(native.candidate, native.choice, native.digest, retaining),
    undefined,
    witness,
    repeat && { review: repeat, services },
  );
}

/** Fresh explicit second-region review. No detached candidate supplied by
 * the caller can be promoted, and this review cannot commit a claim or a body. */
export async function reviewSequentialSettlementHold(
  journal: WorldJournal,
  kit: SiteInstallation,
  address: Cell,
  commandId: DurableId,
  services: RegionalSelectionServices,
  signal: AbortSignal,
) {
  if (
    !hasRegionalSequence(kit.metadata) ||
    journal.head().catalog !== kit.metadata.lock ||
    journal.head().parent ||
    journal.head().revision !== 3
  )
    return unsupported;
  const [
    { inspectAdditionalRegionalSettlement, readAdditionalSelectionScope },
    { priorLinkFromPair },
  ] = await Promise.all([
    import("./site/regional-selection"),
    import("./site/regional-sequence-history"),
  ]);
  const measured = await inspectAdditionalRegionalSettlement(
    journal,
    kit,
    address,
    services,
    signal,
  );
  if (measured.kind !== "MeasuredReadOnly") return measured;
  const context = readAdditionalSelectionScope(journal, kit, measured);
  const { candidate } = measured;
  if (!context || !candidate.retaining) return incomplete;
  const retaining = readRetainedRegionalPairProfile({
    widthMm: candidate.pavementWidthMm,
    output: candidate.retaining.output,
    road: candidate.retaining.road.limits,
    lot: candidate.retaining.lot.limits,
  });
  if (!retaining) return incomplete;
  const active = await prepareHoldReview(
    journal,
    kit,
    context.policy.discovery,
    [context.scope.edge.lower, context.scope.edge.upper],
    context.policy.demand,
    commandId,
    signal,
    referenceMeasuredHoldChoice(candidate.candidate, candidate.choice, candidate.digest, retaining),
    { link: priorLinkFromPair(measured.prior), services },
  );
  if (!context.current()) return stale;
  return active.kind === "Review"
    ? Object.freeze({
        kind: "SequentialReview" as const,
        reserve: active,
        edge: context.scope.edge,
        qualification: candidate.digest,
        placement: freezeData({
          focus: candidate.retaining.lot.sourcePage,
          provider: candidate.venue.provider,
          planned: candidate.plannedPlots,
          measured: candidate.measuredVenues,
        }),
      })
    : active;
}

interface SequentialHoldSource {
  readonly link: RegionalPrior;
  readonly services: RegionalBearingServices;
}

/** Prepare the identical reservation protocol for historical first-choice and
 * explicitly opted-in measured choice readers under their own pinned interpretations. */
async function prepareHoldReview(
  journal: WorldJournal,
  kit: SiteInstallation,
  policy: RegionalDiscoveryPolicy,
  neighbours: DiscoveryEdgeInput,
  demand: RegionalSettlementDemand,
  commandId: DurableId,
  signal: AbortSignal,
  selected?: MeasuredHoldChoice,
  sequence?: SequentialHoldSource,
  window?: ScopedWindowHoldWitness,
  repeated?: { readonly review: ReviewedRepeat; readonly services: RegionalBearingServices },
): Promise<SettlementHoldReview | GenerationUnresolved> {
  signal.throwIfAborted();
  // The historical vocabulary deliberately remains available for replay,
  // but its zero-origin chart is not authority for any new physical hold.
  // The Site linker suffixes the declared version with its resolved
  // descriptor digest. The exact resulting lock is still checked below.
  if (!centeredHoldEdition(kit)) return unsupported;
  if (
    hasScopedReleaseWriter(kit.metadata) !== (window !== undefined) ||
    hasScopedRepeatWrite(kit.metadata) !== (repeated !== undefined) ||
    (repeated &&
      (!repeated.review.current() ||
        canonicalJson(repeated.review.witness) !== canonicalJson(window?.repeat ?? null)))
  )
    return unsupported;
  const input = captureSettlementDemand(demand);
  if (!input) return unsupported;
  const retaining = selected && "retaining" in selected ? selected.retaining : undefined;
  const snapshot = journal.snapshot(),
    { head } = snapshot;
  const scope = planRegionalDiscoveryScope(
    policy,
    { world: head.world, frame: siteFrame, catalog: head.catalog, seed: head.seed },
    regionalSettlementCapability,
    neighbours,
  );
  if (scope.kind !== "Scoped") return unsupported;
  const confirm =
    sequence && (await import("./site/regional-sequence-history")).verifyRegionalPrior;
  const first =
    sequence && (await confirm?.(journal, kit, snapshot, sequence.link, sequence.services, signal));
  if (sequence && !first) return incomplete;
  const binding = await readRegionalSettlementSource(
    journal,
    kit,
    snapshot,
    signal,
    first ? { chain: first, latest: [] } : repeated && { scoped: repeated.review.residents },
  );
  if (binding.kind !== "Source") return binding;
  const { carrier, source } = binding;
  const chart = centeredSiteClaimChart(source.plan);
  if (
    !chart ||
    carrier.pose.position.some((n) => n !== 0) ||
    carrier.pose.rotation.some((n, i) => n !== Number(i === 3))
  )
    return unsupported;
  if (
    window &&
    (!retaining ||
      !(await matchScopedWindowHold(
        window,
        source,
        carrier.recipe.digest,
        binding.continuationPolicies,
        scope,
        input,
        retaining,
        signal,
      )))
  )
    return incomplete;
  const result = await trialRegionalSettlement(
    scope,
    source,
    kit,
    carrier.recipe.digest,
    input,
    signal,
  );
  if (result.kind !== "Proposed")
    return result.kind === "Unresolved" && result.reason === "BudgetExceeded"
      ? { kind: "Unresolved", reason: "BudgetExceeded" }
      : incomplete;
  if (
    !(await verifyRegionalSettlement(
      scope,
      source,
      kit,
      carrier.recipe.digest,
      input,
      result,
      signal,
    ))
  )
    return incomplete;
  if (selected && result.digest !== selected.trial) return incomplete;
  const choice = selected
    ? result.alternatives.find((candidate) => candidate.id === selected.choice)
    : result.alternatives[0];
  if (
    !choice ||
    (window && choice.entrance[scope.edge.axis === 0 ? 1 : 0] !== window.transverseStation)
  )
    return incomplete;
  const cells = regionalSettlementFootprint(scope.edge.axis, choice);
  if (!cells || cells.length !== choice.footprintStations) return incomplete;
  const pitch = source.plan.cellSize;
  const authority = siteAuthority(head, kit);
  let material: RegionalClaimMaterial;
  let reviewed: MeasuredRegionalClaim;
  try {
    const envelope = latticeBounds(scope.bounds.min, scope.bounds.end, pitch, chart.originMm);
    if (
      first &&
      binding.reservations.some(({ bounds }) =>
        planarOverlaps(planarTicks(envelope, ""), planarTicks(bounds, "")),
      )
    )
      return incomplete;
    material = {
      owner: carrier.owner,
      ownerType: siteRoot,
      frame: carrier.frame,
      carrierRecipe: carrier.recipe.digest,
      partition: scope.partition,
      edge: [scope.edge.axis, ...scope.edge.lower],
      envelope,
      rectangles: latticeFootprint(cells, pitch, chart.originMm),
      evidence: {
        scope,
        demand: input,
        candidate: result.digest,
        choice,
        chart,
        ...(selected && { selected }),
        ...(first && { sequentialPrior: first.link }),
        ...(window && { scopedWindowRelease: window }),
      },
    };
    reviewed = await measuredRegionalClaim(snapshot, authority, commandId, material);
  } catch (error) {
    if (error instanceof ContractFault || error instanceof RangeError) return unsupported;
    throw error;
  }
  return reviewRegionalClaimMaterial(
    journal,
    kit,
    reviewed,
    choice.id,
    async (before, stop) => {
      const proof =
        sequence && (await confirm?.(journal, kit, before, sequence.link, sequence.services, stop));
      if (sequence && !proof) return false;
      // Recheck actual prior Road/Buildings against the current immutable
      // prefix before issuing a new hold; a review's earlier read is not F11.
      const rechecked =
        repeated &&
        (await (
          await import("./site/regional-repeat-write-proof")
        ).reviewScopedRepeatBudget(
          journal,
          kit,
          neighbours,
          {
            discovery: policy,
            demand,
            pavementWidthMm: retaining?.widthMm ?? 0,
            ...(retaining && { retaining: { road: retaining.road, lot: retaining.lot } }),
          },
          repeated.services,
          stop,
        ));
      if (
        repeated &&
        (!rechecked ||
          rechecked.kind !== "ReviewedRepeat" ||
          !rechecked.current() ||
          canonicalJson(rechecked.witness) !== canonicalJson(repeated.review.witness))
      )
        return false;
      const current = await readRegionalSettlementSource(
        journal,
        kit,
        before,
        stop,
        proof
          ? { chain: proof, latest: [] }
          : rechecked?.kind === "ReviewedRepeat"
            ? { scoped: rechecked.residents }
            : undefined,
      );
      return (
        current.kind === "Source" &&
        current.carrier.recipe.digest === material.carrierRecipe &&
        current.source.plan.cellSize === pitch &&
        current.carrier.pose === carrier.pose &&
        (!window ||
          (retaining !== undefined &&
            (await matchScopedWindowHold(
              window,
              current.source,
              material.carrierRecipe,
              current.continuationPolicies,
              scope,
              input,
              retaining,
              stop,
            )))) &&
        canonicalJson(centeredSiteClaimChart(current.source.plan) ?? null) ===
          canonicalJson(chart) &&
        (await verifyRegionalSettlement(
          scope,
          current.source,
          kit,
          material.carrierRecipe,
          input,
          result,
          stop,
        ))
      );
    },
    signal,
    first,
    window && scopedWindowAdmission,
    repeated?.review.residents,
  );
}

/** Use the same sealed regional claim review with a distinct explicitly
 * measured claim profile. The physical verifier comes only from installed
 * application code and must establish the exact captured footprint at F11.
 * @param journal - Exact live World. @param kit - Producing installation.
 * @param reviewed - Bounded prepared generic claim. @param choice - Descriptive canonical member.
 * @param check - Independent original geometry recheck. @param signal - Lifetime. */
export async function reviewRegionalClaimMaterial(
  journal: WorldJournal,
  kit: SiteInstallation,
  reviewed: MeasuredRegionalClaim,
  choice: string,
  check: (snapshot: GenerationSnapshot, signal: AbortSignal) => Promise<boolean>,
  signal: AbortSignal,
  prior?: ReverifiedRegionalPrior,
  scopedAdmission?: typeof scopedWindowAdmission,
  scopedPrior?: readonly RegionalScopedResident[],
): Promise<SettlementHoldReview | GenerationUnresolved> {
  if (hasScopedReleaseWriter(kit.metadata) && scopedAdmission !== scopedWindowAdmission)
    return unsupported;
  const { head, view } = reviewed.expected;
  let residents: readonly RegionalScopedResident[] = [];
  if (prior || reviewed.plan.evidence.sequentialPrior !== undefined) {
    if (
      !prior ||
      !hasRegionalSequence(kit.metadata) ||
      canonicalJson(prior.link) !== canonicalJson(reviewed.plan.evidence.sequentialPrior ?? null)
    )
      return unsupported;
    const scoped = (await import("./site/regional-sequence-history")).priorResidents(
      journal,
      kit,
      reviewed.expected,
      prior,
    );
    if (!scoped) return incomplete;
    residents = scoped;
  }
  if (scopedPrior) {
    const witness = readScopedWindowHoldWitness(reviewed.plan.evidence.scopedWindowRelease);
    const previous = witness?.repeat?.prior;
    if (
      !hasScopedRepeatWrite(kit.metadata) ||
      scopedAdmission !== scopedWindowAdmission ||
      prior ||
      !witness?.repeat ||
      (previous
        ? scopedPrior.length !== 2 ||
          new Set(scopedPrior.map(({ asset }) => asset.owner)).size !== 2 ||
          scopedPrior.some(
            ({ asset, hold }) =>
              hold !== previous.hold ||
              (asset.owner !== previous.road && asset.owner !== previous.dwelling),
          )
        : scopedPrior.length !== 0)
    )
      return unsupported;
    residents = scopedPrior;
  }
  const authority = siteAuthority(head, kit);
  const admitted = await new GenerationGateway(kit.metadata, authority).admit(reviewed.draft);
  signal.throwIfAborted();
  if (journal.head() !== head || journal.read() !== view) return stale;
  if (admitted.kind !== "Admitted") return unsupported;
  const approval = Object.freeze({
    kind: "Review" as const,
    command: canonicalJson(reviewed.draft),
    hash: admitted.hash,
    edge: reviewed.plan.id,
    settlementAlternative: choice,
  });
  reviews.set(approval, {
    journal,
    kit,
    reviewed,
    check,
    residents,
    verifiedScopedPrior: scopedPrior !== undefined,
  });
  return approval;
}

/** Submit the original reviewed command through the existing Site coordinator
 * and its independent prep/CAS. Copied text (or a copied review object) alone
 * cannot mint a new reservation. No road or building creation is requested.
 * @param journal - Originally reviewed writer. @param review - Branded hold request.
 * @param signal - Active command lifetime.
 * @param permitted - Optional host-only effect-time condition, such as a still-open
 * viewport over the exact reviewed region. It may only narrow this approval. */
export async function reserveReviewedSettlement(
  journal: WorldJournal,
  review: SettlementHoldReview,
  signal: AbortSignal,
  permitted: () => boolean = () => true,
) {
  signal.throwIfAborted();
  const proof = reviews.get(review);
  if (proof?.journal !== journal || !permitted()) return stale;
  const { kit, reviewed, check, residents, verifiedScopedPrior } = proof;
  if (journal.head().catalog !== kit.metadata.lock) return stale;
  const coordinator = await siteGeneration(journal, undefined, {
    installation: kit,
    // An exact one-shot refusal must not leave an unresolved command claim
    // blocking saves. Cancellation records only the command outcome.
    finalizeUnpublishedReview: (ticket) => ticket.intent.hash === review.hash,
    compose: (base) =>
      withMeasuredRegionalClaim(
        base,
        reviewed,
        review.hash,
        async (snapshot, lifetime) =>
          permitted() && (await check(snapshot, lifetime)) && permitted(),
        residents,
        verifiedScopedPrior,
      ),
  });
  try {
    if (!permitted()) return stale;
    return await coordinator.handle(review.command, signal, {
      ...reviewed.expected,
      hash: review.hash,
    });
  } catch (error) {
    if (!permitted()) return stale;
    if (
      error instanceof WorldFault &&
      (error.code === "StaleRevision" || error.code === "StaleObservation")
    )
      return stale;
    throw error;
  }
}

/** The saved authoring proof is data, not a trusted placement input. Rebuild
 * the two-region decision from the independently recovered carrier and use
 * the live exact claim records only after matching their complete geometry. */
export async function reopenHeldSettlement(
  journal: WorldHistoryReader,
  kit: SiteInstallation,
  hold: DurableId,
  signal: AbortSignal,
  restored?: AssetBinding,
  companion?: AssetBinding,
  services?: RegionalBearingServices,
  receiveVerifiedPrior?: ReceiveVerifiedRegionalPrior,
) {
  signal.throwIfAborted();
  if (!centeredHoldEdition(kit)) return unsupported;
  const snapshot = journal.snapshot();
  const { head, view } = snapshot;
  const current = () => !signal.aborted && journal.head() === head && journal.read() === view;
  const saved = await readRegionalReservation(journal, hold, kit.metadata);
  signal.throwIfAborted();
  if (!current()) return stale;
  if (!saved) return incomplete;
  const proof = saved.proof;
  const object = (v: unknown): v is Record<string, unknown> =>
    !!v && typeof v === "object" && !Array.isArray(v);
  if (
    !object(proof) ||
    !object(proof.scope) ||
    !object(proof.scope.edge) ||
    !object(proof.demand) ||
    (proof.demand.style !== undefined && !object(proof.demand.style))
  )
    return unsupported;
  const window = readScopedWindowHoldWitness(proof.scopedWindowRelease);
  if (
    (hasScopedReleaseWriter(kit.metadata) ? !window : proof.scopedWindowRelease !== undefined) ||
    hasScopedRepeatWrite(kit.metadata) !== (window?.repeat !== undefined)
  )
    return unsupported;
  const committedRevision = saved.claims[0]?.verifiedRevision;
  const heldBatch =
    committedRevision === undefined ? undefined : journal.batchAtRevision(committedRevision);
  if (window) {
    const batch = heldBatch;
    const receipt = batch && journal.receipt(batch.outcome.commandId);
    const stamp = window.source;
    if (
      !batch ||
      receipt?.kind !== "Committed" ||
      stamp.world !== head.world ||
      stamp.timeline !== head.timeline ||
      stamp.catalog !== head.catalog ||
      stamp.seed !== head.seed ||
      batch.priorRevision !== stamp.revision ||
      batch.writerEpoch !== stamp.writerEpoch ||
      batch.firstSequence !== stamp.nextSequence ||
      receipt.cursor !== stamp.commandCursor + 1 ||
      batch.outcome.commandId !== window.command + ":reserve"
    )
      return incomplete;
  }
  const { scope: prior, demand } = proof;
  const edge = prior.edge as Record<string, unknown>;
  // Scope and demand each pass the same normalizer as the original review.
  // No location parameter is supplied by the new reader or the camera.
  const input = captureSettlementDemand(demand as unknown as RegionalSettlementDemand);
  if (!input) return unsupported;
  const anchor = { world: head.world, frame: siteFrame, catalog: head.catalog, seed: head.seed };
  const policy: RegionalDiscoveryPolicy = {
    ...anchor,
    partition: siteDiscoveryPartition,
    capability: regionalSettlementCapability,
    mode: "discover",
    regions: prior.regions as RegionalDiscoveryPolicy["regions"],
    blocked: prior.blocked as RegionalDiscoveryPolicy["blocked"],
    maxSamples: prior.maxSamples as number,
    maxPages: prior.maxPages as number,
    maxBytes: prior.maxBytes as number,
  };
  const scope = planRegionalDiscoveryScope(policy, anchor, regionalSettlementCapability, [
    edge.lower,
    edge.upper,
  ] as unknown as DiscoveryEdgeInput);
  if (scope.kind !== "Scoped" || canonicalJson(scope) !== canonicalJson(prior)) return incomplete;
  const previous = parseRegionalPrior(proof.sequentialPrior);
  if (
    proof.sequentialPrior !== undefined &&
    (!previous || !services || !hasRegionalSequence(kit.metadata))
  )
    return unsupported;
  // Only a complete cold co-birth reader can retain the native prior of
  // this *same* measurement. Live planning/F11 always independently read it.
  if (receiveVerifiedPrior && (!previous || !restored || !companion)) return unsupported;
  const history = previous && (await import("./site/regional-sequence-history"));
  const earlier: ReverifiedRegionalPrior | undefined =
    previous && services && history
      ? await history.verifyRegionalPrior(
          journal,
          kit,
          snapshot,
          previous,
          services,
          signal,
          !!receiveVerifiedPrior,
        )
      : undefined;
  if (previous && !earlier) return incomplete;
  const repeatProof =
    window?.repeat?.prior && heldBatch && services
      ? await (
          await import("./site/regional-repeat-write-proof")
        ).verifyScopedRepeatPrior(
          journal,
          kit,
          snapshot,
          heldBatch,
          window,
          scope,
          services,
          signal,
        )
      : undefined;
  if (window?.repeat?.prior && !repeatProof) return incomplete;
  const latest = restored
    ? [{ asset: restored, hold }, ...(companion ? [{ asset: companion, hold }] : [])]
    : [];
  const binding = await readRegionalSettlementSource(
    journal,
    kit,
    snapshot,
    signal,
    earlier
      ? { chain: earlier, latest }
      : repeatProof
        ? { repeated: repeatProof, latest }
        : restored && { asset: restored, hold, ...(companion && { companion }) },
  );
  if (binding.kind !== "Source") return binding;
  const { source, carrier } = binding;
  const chart = centeredSiteClaimChart(source.plan);
  if (
    !chart ||
    canonicalJson(chart) !== canonicalJson(proof.chart ?? null) ||
    carrier.pose.position.some((n) => n !== 0) ||
    carrier.pose.rotation.some((n, i) => n !== Number(i === 3))
  )
    return incomplete;
  const trial = await trialRegionalSettlement(
    scope,
    source,
    kit,
    carrier.recipe.digest,
    input,
    signal,
  );
  if (!current()) return stale;
  if (trial.kind !== "Proposed" || trial.digest !== proof.candidate) return incomplete;
  const selected = validMeasuredChoice(proof.selected, kit) ? proof.selected : undefined;
  if (proof.selected !== undefined && (!selected || trial.digest !== selected.trial))
    return incomplete;
  // A later arrival or a different occupancy spectrum must not move a
  // previously retained hold. Re-prove the frozen alternative and footprints,
  // rather than re-ranking against potentially newer remote holdings.
  const choice = selected
    ? trial.alternatives.find((candidate) => candidate.id === selected.choice)
    : trial.alternatives[0];
  if (!choice || canonicalJson(choice) !== canonicalJson(proof.choice ?? null)) return incomplete;
  if (
    window &&
    (!selected ||
      !("retaining" in selected) ||
      choice.entrance[scope.edge.axis === 0 ? 1 : 0] !== window.transverseStation ||
      !(await matchScopedWindowHold(
        window,
        source,
        carrier.recipe.digest,
        binding.continuationPolicies,
        scope,
        input,
        selected.retaining,
        signal,
      )))
  )
    return incomplete;
  if (!current()) return stale;
  const cells = regionalSettlementFootprint(scope.edge.axis, choice);
  if (!cells || cells.length !== choice.footprintStations) return incomplete;
  let expected: readonly PlanarBounds[];
  try {
    expected = latticeFootprint(cells, source.plan.cellSize, chart.originMm);
  } catch (error) {
    if (error instanceof ContractFault || error instanceof RangeError) return incomplete;
    throw error;
  }
  if (earlier) {
    const wanted = planarTicks(
      latticeBounds(scope.bounds.min, scope.bounds.end, source.plan.cellSize, chart.originMm),
      "",
    );
    if (
      binding.reservations.some(
        ({ obligation, bounds }) =>
          obligation !== hold && planarOverlaps(wanted, planarTicks(bounds, "")),
      )
    )
      return incomplete;
  }
  if (
    canonicalJson(expected) !== canonicalJson(saved.claims.map((c) => c.bounds)) ||
    saved.claims.some((c) => c.owner !== carrier.owner || c.frame !== carrier.frame)
  )
    return incomplete;
  if (receiveVerifiedPrior) {
    const handoff = earlier && history?.carryRegionalPrior(earlier);
    if (!handoff) return incomplete;
    receiveVerifiedPrior(handoff);
  }
  // A revived record has the same bytes, not the same in-memory lifetime.
  // Its new read lease still fences this exact live revision.
  return {
    ...binding,
    chart,
    choice,
    scope,
    terrain: trial.terrain,
    hold: saved.edge,
    claims: saved.claims,
    digest: saved.digest,
    ...(selected &&
      "retaining" in selected && {
        pairedSelection: {
          qualification: selected.qualification,
          profile: selected.retaining,
          revision: saved.claims[0]?.verifiedRevision,
          ...(window && { provider: window.provider }),
        },
      }),
    current,
  } as const;
}
