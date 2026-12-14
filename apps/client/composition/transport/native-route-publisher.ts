import {
  canonicalJson,
  GenerationGateway,
  parseDurableId,
  type DurableId,
  type GenerationDraft,
  type GenerationIR,
} from "@scenurgy/contracts";
import type {
  GenerationExecution,
  GenerationSnapshot,
  InstalledLayoutCapability,
} from "@scenurgy/generation";
import { siteRoot } from "@scenurgy/settlement-pack";
import {
  siteAuthority,
  siteFrame,
  siteGeneration,
  type SiteInstallation,
  type SiteOperation,
  type siteLayoutCapability,
} from "@scenurgy/settlement-pack/specialists";
import type {
  AssetBinding,
  Proposal,
  WorldHead,
  WorldHistoryReader,
  WorldJournal,
} from "@scenurgy/world";
import { deploymentHost } from "../installed";
import { siteForLock } from "../site-installation";
import { readIndexedRoadSite } from "./grade-replay";
import { bindNativeConnection, type MeasuredNativeRoute } from "./native-connect-stock";
import type { NativeRouteSymbols } from "./native-connect-contract";

export interface NativeRouteEdition<Demand> {
  readonly catalog: string;
  readonly deployment: string;
  readonly symbols: NativeRouteSymbols;
  readonly draft: (head: WorldHead, command: DurableId, demand: Demand) => GenerationDraft;
  readonly read: (ir: GenerationIR) => Demand | undefined;
  readonly restore: (receipt: Record<string, unknown>) => Demand | undefined;
  /** Read extra attributed water and banks from the same bounded source capture. */
  readonly wet?: true;
  /** This edition will not claim an unsupported, unreviewed write. */
  readonly onlyReviewed?: true;
  /** Optional *mandatory* first-survey custody for an enrolled district edition.
   * Even on replay its physical measurements are bound to the full live head.
   * Ordinary routes retain the original no-district gate. */
  readonly districtPrefix?: (
    journal: WorldJournal,
    before: GenerationSnapshot,
    after: readonly DurableId[],
  ) => { readonly source: WorldHistoryReader; readonly surface: AssetBinding } | undefined;
  readonly measure: (
    source: NonNullable<Awaited<ReturnType<typeof readIndexedRoadSite>>>,
    terrain: AssetBinding,
    owner: DurableId,
    demand: Demand,
    signal: AbortSignal,
  ) => Promise<MeasuredNativeRoute | undefined>;
}

/** Each edition is linked explicitly under an immutable catalog. Ordinary Site
 * admission, F11 and replay are shared; a package cannot supply a second writer. */
export function makeNativeRoutePublisher<Demand>(edition: NativeRouteEdition<Demand>) {
  const siteReader = () => siteForLock(edition.catalog);
  const symbols = edition.symbols;
  const makeOwner = (fingerprint: string) =>
    parseDurableId(symbols.namespace + ":" + fingerprint, "");
  const requests = (ir: GenerationIR) =>
    ir.constraints.some(
      ({ expression }) => expression.kind === "call" && expression.op === symbols.operation,
    );
  const still = (journal: WorldJournal, snap: GenerationSnapshot, signal: AbortSignal) =>
    !signal.aborted && journal.head() === snap.head && journal.read() === snap.view;
  const unresolved = { kind: "Unresolved", reason: "RejectedAssignment" } as const;

  async function preserveAndBuild(
    journal: WorldJournal,
    kit: SiteInstallation,
    before: GenerationSnapshot,
    intent: string,
    demand: Demand,
    signal: AbortSignal,
    replay?: DurableId,
  ) {
    const { head, view } = before;
    const current = () => still(journal, before, signal);
    const owner = makeOwner(intent);
    if (
      !current() ||
      head.catalog !== kit.metadata.lock ||
      (head.parent && (!replay || head.parent.revision !== 2)) ||
      head.revision !== (replay ? 2 : 1) ||
      (replay && replay !== owner)
    )
      return;
    const pin = kit.metadata.packPin(symbols.namespace);
    const [soil, other] = view.byType(siteRoot, undefined, 2);
    if (!pin || !soil || other || soil.status !== "live") return;
    const terrain = view.asset(soil.id);
    if (
      !terrain ||
      terrain.frame !== siteFrame ||
      terrain.recipe.catalog !== head.catalog ||
      journal.birthBatch(soil.id)?.revision !== 1
    )
      return;
    const prefix = edition.districtPrefix?.(journal, before, replay ? [replay] : []);
    if (edition.districtPrefix && prefix?.surface !== terrain) return;
    const source = await readIndexedRoadSite(
      prefix?.source ?? journal,
      kit,
      current,
      signal,
      true,
      edition.wet,
    );
    // These two domains never fall back to one another. Prefix recovery
    // must preserve verified signed plots, not merely ignore an extra owner.
    if (!source || !current() || (prefix ? !source.district : source.plan.districts?.length))
      return;
    const owners = new Set([terrain.owner, ...source.plan.placed.map(({ id }) => "site:" + id)]);
    if (replay) owners.add(replay);
    const observed = view.occupancy(terrain.frame, 100);
    if (
      observed.reservations.length ||
      observed.assets.length !== owners.size ||
      observed.assets.some((binding) => !owners.has(binding.owner))
    )
      return;

    const fixed = await edition.measure(source, terrain, owner, demand, signal);
    if (!fixed || !current()) return;
    const result = await bindNativeConnection(
      head,
      intent,
      pin.digest,
      owner,
      fixed,
      {
        version: 1,
        source: terrain.owner,
        sourceRecipe: terrain.recipe.digest,
        demand,
        witness: fixed.fingerprint,
      },
      symbols,
    );
    if (!current()) return;
    const proposal: Proposal = {
      bindings: { [symbols.role]: owner },
      events: [
        { kind: "Entity.Genesis", entity: { id: owner, types: [symbols.type] } },
        { kind: "Asset.Bind", binding: result.asset },
      ],
    };
    return {
      ...result,
      proposal,
      terrain,
      original: source.near,
      plan: source.plan,
      ...(prefix && source.district && { request: source.district.request }),
    };
  }

  /** Exact original wire semantics must be reconstructible for deterministic cold
   * replay. The transient admission hash is not accepted as an opaque recipe salt. */
  async function replayableDemand(
    kit: SiteInstallation,
    siteHead: GenerationSnapshot["head"],
    commandId: DurableId,
    expectedHash: string,
    demand: Demand,
  ) {
    const canonical = edition.draft(siteHead, commandId, demand);
    const checked = await new GenerationGateway(kit.metadata, siteAuthority(siteHead, kit)).admit(
      canonical,
    );
    return checked.kind === "Admitted" && checked.hash === expectedHash;
  }

  /** Both executions share one installed admission protocol and one atomic
   * GenerationCoordinator. Selection occurs on already admitted constraints;
   * unknown input cannot route itself to a new physical provider. */
  function specialize(
    journal: WorldJournal,
    kit: SiteInstallation,
    site: GenerationExecution,
  ): GenerationExecution {
    const pin = kit.metadata.packPin(symbols.namespace);
    if (!pin) return site;
    return {
      specialist: "site:composition",
      authorize(ticket, snapshot, delivery) {
        if (!requests(ticket.ir)) return site.authorize(ticket, snapshot, delivery);
        if (snapshot.head.parent || snapshot.head.revision !== 1 || !edition.read(ticket.ir))
          return;
        return {
          world: snapshot.head.world,
          timeline: snapshot.head.timeline,
          continuity: ticket.ir.context.continuity,
          genesisTypes: [symbols.type],
          roles: [symbols.role],
          subjectGenesis: [],
          destroyIds: [],
          relationWrites: [],
          assetBindings: [
            {
              owner: makeOwner(ticket.intent.hash),
              frame: siteFrame,
              provider: symbols.provider,
              packageDigest: pin.digest,
            },
          ],
        };
      },
      async solve(context) {
        if (!requests(context.ticket.ir)) return site.solve(context);
        const demand = edition.read(context.ticket.ir);
        if (
          !demand ||
          !(await replayableDemand(
            kit,
            context.snapshot.head,
            context.ticket.intent.commandId,
            context.ticket.intent.hash,
            demand,
          ))
        )
          return unresolved;
        const measured = await preserveAndBuild(
          journal,
          kit,
          context.snapshot,
          context.ticket.intent.hash,
          demand,
          context.signal,
        );
        return measured ? { kind: "Candidate", proposal: measured.proposal } : unresolved;
      },
      async verify(candidate, context) {
        if (!requests(context.ticket.ir)) return site.verify(candidate, context);
        const demand = edition.read(context.ticket.ir);
        if (
          !demand ||
          candidate.before !== context.snapshot.view ||
          candidate.resultingCatalog !== kit.metadata.lock
        )
          return false;
        // F11 reopens original pavement, soil and occupancy; it does not use
        // solve's copied meshes or a UI review as physical evidence.
        const independent = await preserveAndBuild(
          journal,
          kit,
          context.snapshot,
          context.ticket.intent.hash,
          demand,
          context.signal,
        );
        return (
          !!independent &&
          canonicalJson(candidate.proposal) === canonicalJson(independent.proposal) &&
          candidate.before.asset(independent.terrain.owner) ===
            candidate.after.asset(independent.terrain.owner) &&
          canonicalJson(candidate.after.asset(independent.asset.owner)) ===
            canonicalJson(independent.asset)
        );
      },
      committed(outcome, context) {
        return requests(context.ticket.ir) ? undefined : site.committed?.(outcome, context);
      },
    };
  }

  /**
   * The aggregate deployment and the Player's worker-backed original
   * survey use the same installed recipient and exact F11 policy. Selecting
   * this link never inserts it into ordinary Standard.
   */
  function layout(
    kit: SiteInstallation,
    operation?: SiteOperation,
    ports?: Parameters<typeof siteLayoutCapability>[2],
  ): InstalledLayoutCapability {
    if (kit.metadata.lock !== edition.catalog) throw Error("Wrong native Route writer edition");
    const { course, inspect } = ports ?? {};
    return {
      catalog: edition.catalog,
      open: (journal, trace) =>
        siteGeneration(journal, operation, {
          installation: kit,
          recordConstraints: true,
          ...trace,
          ...(course && { course }),
          ...(inspect && { inspect }),
          compose: (site) => specialize(journal, kit, site),
          finalizeUnpublishedReview: (ticket) => requests(ticket.ir),
          ...(edition.onlyReviewed && {
            requireGenerationReview: (ticket) => requests(ticket.ir),
          }),
        }),
    };
  }

  const generation = deploymentHost([
    () =>
      Promise.resolve({
        id: edition.deployment,
        requires: ["settlement"],
        async layouts() {
          return [layout(await siteReader())];
        },
      }),
  ]);

  /** Optional typed exact review. It proposes no mutation or claim, and can fail
   * before an approval. Send the reviewed command and snapshot through the normal
   * installed host; F11 measures again. */
  async function review(journal: WorldJournal, command: string, signal: AbortSignal) {
    const kit = await siteReader();
    const before = journal.snapshot();
    if (before.head.catalog !== kit.metadata.lock || before.head.revision !== 1) return;
    const admitted = await new GenerationGateway(
      kit.metadata,
      siteAuthority(before.head, kit),
    ).admit(command);
    if (admitted.kind !== "Admitted" || !still(journal, before, signal)) return;
    const demand = edition.read(admitted.ir);
    if (
      !demand ||
      !(await replayableDemand(kit, before.head, admitted.ir.commandId, admitted.hash, demand))
    )
      return;
    const proof = await preserveAndBuild(journal, kit, before, admitted.hash, demand, signal);
    if (!proof || !still(journal, before, signal)) return;
    return Object.freeze({ command, ...before, hash: admitted.hash, ir: admitted.ir });
  }

  /** Recreate the exact single committed append on a cold root, with no writer
   * handle and no old provider callback. Later/foreign appends are unsupported. */
  async function restore(journal: WorldJournal, owner: DurableId, signal: AbortSignal) {
    const before = journal.snapshot(),
      kit = await siteReader();
    const stored = before.view.asset(owner),
      birth = journal.birthBatch(owner);
    if (
      !stored ||
      !birth ||
      before.view.entity(owner)?.status !== "live" ||
      birth.revision !== before.head.revision ||
      birth.catalog !== edition.catalog ||
      birth.world !== before.head.world ||
      birth.timeline !== (before.head.parent?.timeline ?? before.head.timeline) ||
      birth.priorRevision !== 1 ||
      birth.outcome.bindings[symbols.role] !== owner ||
      stored.recipe.provider !== symbols.provider
    )
      return;
    const built = stored.recipe.construction;
    const row = "routeConnect" in built ? built.routeConnect : undefined;
    if (
      !row ||
      typeof row !== "object" ||
      !("version" in row) ||
      row.version !== 1 ||
      !("demand" in row) ||
      !row.demand ||
      typeof row.demand !== "object"
    )
      return;
    const demand = edition.restore(row.demand as Record<string, unknown>);
    // Continue runs in a child timeline; the canonical request was approved
    // on the parent timeline. Never reinterpret it as a request in the reader.
    const base = {
      ...before.head,
      world: birth.world,
      timeline: birth.timeline,
      revision: birth.priorRevision,
    };
    if (
      !demand ||
      !(await replayableDemand(kit, base, birth.outcome.commandId, birth.outcome.hash, demand))
    )
      return;
    const proof = await preserveAndBuild(
      journal,
      kit,
      before,
      birth.outcome.hash,
      demand,
      signal,
      owner,
    );
    if (
      proof &&
      still(journal, before, signal) &&
      canonicalJson(proof.asset) === canonicalJson(stored) &&
      canonicalJson(proof.proposal.events) === canonicalJson(birth.events) &&
      canonicalJson(proof.proposal.bindings) === canonicalJson(birth.outcome.bindings)
    )
      return proof;
    return undefined;
  }
  return { siteReader, generation, layout, review, restore };
}
