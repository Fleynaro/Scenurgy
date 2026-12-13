import {
  ContractFault,
  GenerationGateway,
  canonicalJson,
  freezeData,
  type DurableId,
  type PlanarBounds,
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
import { WorldFault, type AssetBinding, type WorldJournal } from "@scenurgy/world";
import {
  measuredRegionalClaim,
  readRegionalReservation,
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
  replay?: {
    readonly asset: AssetBinding;
    readonly hold: DurableId;
    readonly companion?: AssetBinding;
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
  const prior = replay ? [replay.asset, ...(replay.companion ? [replay.companion] : [])] : [];
  // A joined cold read may see its actual two separately owned consumers.
  // Core World already enforces exclusive nonoverlapping reserved-use
  // footprints. Every extra binding must be returned by that exact current
  // projection and tied to the same hold, never a fictitious absence.
  if (
    replay &&
    (new Set(prior).size !== prior.length ||
      prior.some((asset) => {
        const used = view.reservationUse(asset.owner);
        return (
          view.asset(asset.owner) !== asset ||
          view.entity(asset.owner)?.status !== "live" ||
          asset.frame !== siteFrame ||
          asset.recipe.catalog !== head.catalog ||
          !used ||
          used.obligation !== replay.hold ||
          used.recipe !== asset.recipe.digest
        );
      }))
  )
    return incomplete;
  if (
    head.catalog !== kit.metadata.lock ||
    head.parent ||
    !owner ||
    owner.status !== "live" ||
    second ||
    inventory.assets.length !== 1 + prior.length ||
    !carrier ||
    inventory.assets.some((asset) => asset !== carrier && !prior.includes(asset)) ||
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
  return { kind: "Source", carrier, source, request: restored.request } as const;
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
  if (!centeredHoldEdition(kit)) return unsupported;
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

/** The saved authoring proof is data, not a trusted placement input. Rebuild
 * the two-region decision from the independently recovered carrier and use
 * the live exact claim records only after matching their complete geometry. */
export async function reopenHeldSettlement(
  journal: WorldJournal,
  kit: SiteInstallation,
  hold: DurableId,
  signal: AbortSignal,
  restored?: AssetBinding,
  companion?: AssetBinding,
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
  const binding = await currentSource(
    journal,
    kit,
    snapshot,
    signal,
    restored && { asset: restored, hold, ...(companion && { companion }) },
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
  const [choice] = trial.alternatives;
  if (!choice || canonicalJson(choice) !== canonicalJson(proof.choice ?? null)) return incomplete;
  const cells = regionalSettlementFootprint(scope.edge.axis, choice);
  if (!cells || cells.length !== choice.footprintStations) return incomplete;
  let expected: readonly PlanarBounds[];
  try {
    expected = latticeFootprint(cells, source.plan.cellSize, chart.originMm);
  } catch (error) {
    if (error instanceof ContractFault || error instanceof RangeError) return incomplete;
    throw error;
  }
  if (
    canonicalJson(expected) !== canonicalJson(saved.claims.map((c) => c.bounds)) ||
    saved.claims.some((c) => c.owner !== carrier.owner || c.frame !== carrier.frame)
  )
    return incomplete;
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
    current,
  } as const;
}
