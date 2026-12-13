import {
  ContractFault,
  GenerationGateway,
  canonicalJson,
  freezeData,
  type DurableId,
} from "@scenurgy/contracts";
import {
  latticeBounds,
  latticeFootprint,
  type GenerationSnapshot,
  type GenerationUnresolved,
} from "@scenurgy/generation";
import { siteRoot } from "@scenurgy/settlement-pack";
import { centeredSiteClaimChart, planSiteFrontier } from "@scenurgy/settlement-pack/frontier";
import {
  captureSettlementDemand,
  planRegionalDiscoveryScope,
  regionalSettlementCapability,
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
import { WorldFault, type WorldJournal } from "@scenurgy/world";
import {
  measuredRegionalClaim,
  regionalReservationVocabulary,
  withMeasuredRegionalClaim,
  type MeasuredRegionalClaim,
  type RegionalClaimMaterial,
} from "./regional-reservations";

const incomplete = { kind: "Unresolved", reason: "IncompleteContext" } as const;
const stale = { kind: "Unresolved", reason: "Stale" } as const;
const unsupported = { kind: "Unresolved", reason: "Unsupported" } as const;

/** Nonactivating application metadata. Host setup may opt in by linking this
 * vocabulary and an explicit review; standard generation never selects it. */
export const settlementHoldSitePack = freezeData({
  ...regionalReservationVocabulary,
  version: "2.0.0",
});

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
  }
>();

async function currentSource(
  journal: WorldJournal,
  kit: SiteInstallation,
  snapshot: GenerationSnapshot,
  signal: AbortSignal,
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
  const [owner, second] = view.byType(siteRoot, undefined, 2),
    [carrier] = inventory.assets;
  if (
    head.catalog !== kit.metadata.lock ||
    head.parent ||
    !owner ||
    owner.status !== "live" ||
    second ||
    inventory.assets.length !== 1 ||
    !carrier ||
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
  return { kind: "Source", carrier, source } as const;
}

/** Prepare one explicitly opted-in potential hold, never publish by a camera
 * or from appearance. The caller provides broad authored policy and a
 * coarse adjacent pair, not actual lot coordinates. The first verified
 * alternative is reviewable; issuing this receipt does not reserve anything. */
export async function reviewSettlementHold(
  journal: WorldJournal,
  kit: SiteInstallation,
  policy: RegionalDiscoveryPolicy,
  neighbours: DiscoveryEdgeInput,
  demand: RegionalSettlementDemand,
  commandId: DurableId,
  signal: AbortSignal,
): Promise<SettlementHoldReview | GenerationUnresolved> {
  signal.throwIfAborted();
  // The historical vocabulary deliberately remains available for replay,
  // but its zero-origin chart is not authority for any new physical hold.
  // The Site linker suffixes the declared version with its resolved
  // descriptor digest. The exact resulting lock is still checked below.
  const version = kit.metadata.packPin(settlementHoldSitePack.namespace)?.version;
  const prefix = settlementHoldSitePack.version + "-";
  if (!version?.startsWith(prefix) || !/^[a-f0-9]{64}$/u.test(version.slice(prefix.length)))
    return unsupported;
  const input = captureSettlementDemand(demand);
  if (!input) return unsupported;
  const snapshot = journal.snapshot(),
    { head, view } = snapshot;
  const scope = planRegionalDiscoveryScope(
    policy,
    { world: head.world, frame: siteFrame, catalog: head.catalog, seed: head.seed },
    regionalSettlementCapability,
    neighbours,
  );
  if (scope.kind !== "Scoped") return unsupported;
  const binding = await currentSource(journal, kit, snapshot, signal);
  if (binding.kind !== "Source") return binding;
  const { carrier, source } = binding;
  const chart = centeredSiteClaimChart(source.plan);
  if (
    !chart ||
    carrier.pose.position.some((n) => n !== 0) ||
    carrier.pose.rotation.some((n, i) => n !== Number(i === 3))
  )
    return unsupported;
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
  const [choice] = result.alternatives;
  if (!choice) return incomplete;
  const cells = regionalSettlementFootprint(scope.edge.axis, choice);
  if (!cells || cells.length !== choice.footprintStations) return incomplete;
  const pitch = source.plan.cellSize;
  const authority = siteAuthority(head, kit);
  let material: RegionalClaimMaterial;
  let reviewed: MeasuredRegionalClaim;
  try {
    material = {
      owner: carrier.owner,
      ownerType: siteRoot,
      frame: carrier.frame,
      carrierRecipe: carrier.recipe.digest,
      partition: scope.partition,
      edge: [scope.edge.axis, ...scope.edge.lower],
      envelope: latticeBounds(scope.bounds.min, scope.bounds.end, pitch, chart.originMm),
      rectangles: latticeFootprint(cells, pitch, chart.originMm),
      evidence: { scope, demand: input, candidate: result.digest, choice, chart },
    };
    reviewed = await measuredRegionalClaim(snapshot, authority, commandId, material);
  } catch (error) {
    if (error instanceof ContractFault || error instanceof RangeError) return unsupported;
    throw error;
  }
  const admitted = await new GenerationGateway(kit.metadata, authority).admit(reviewed.draft);
  signal.throwIfAborted();
  if (journal.head() !== head || journal.read() !== view) return stale;
  if (admitted.kind !== "Admitted") return unsupported;
  const approval = Object.freeze({
    kind: "Review" as const,
    command: canonicalJson(reviewed.draft),
    hash: admitted.hash,
    edge: reviewed.plan.id,
    settlementAlternative: choice.id,
  });
  reviews.set(approval, {
    journal,
    kit,
    reviewed,
    async check(before, stop) {
      const current = await currentSource(journal, kit, before, stop);
      return (
        current.kind === "Source" &&
        current.carrier.recipe.digest === material.carrierRecipe &&
        current.source.plan.cellSize === pitch &&
        current.carrier.pose === carrier.pose &&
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
  });
  return approval;
}

/** Submit the original reviewed command through the existing Site coordinator
 * and its independent prep/CAS. Copied text (or a copied review object) alone
 * cannot mint a new reservation. No road or building creation is requested. */
export async function reserveReviewedSettlement(
  journal: WorldJournal,
  review: SettlementHoldReview,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  const proof = reviews.get(review);
  if (proof?.journal !== journal) return stale;
  const { kit, reviewed, check } = proof;
  if (journal.head().catalog !== kit.metadata.lock) return stale;
  const coordinator = await siteGeneration(journal, undefined, {
    installation: kit,
    // An exact one-shot refusal must not leave an unresolved command claim
    // blocking saves. Cancellation records only the command outcome.
    finalizeUnpublishedReview: (ticket) => ticket.intent.hash === review.hash,
    compose: (base) => withMeasuredRegionalClaim(base, reviewed, review.hash, check),
  });
  try {
    return await coordinator.handle(review.command, signal, {
      ...reviewed.expected,
      hash: review.hash,
    });
  } catch (error) {
    if (
      error instanceof WorldFault &&
      (error.code === "StaleRevision" || error.code === "StaleObservation")
    )
      return stale;
    throw error;
  }
}
