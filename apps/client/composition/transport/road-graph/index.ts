import {
  canonicalHash,
  canonicalJson,
  GenerationGateway,
  parseDurableId,
  type DurableId,
  type GenerationIR,
} from "@scenurgy/contracts";
import type {
  GenerationExecution,
  GenerationSnapshot,
  InstalledLayoutCapability,
  InstalledLayoutRegistry,
} from "@scenurgy/generation";
import { siteRoot } from "@scenurgy/settlement-pack";
import {
  siteAuthority,
  siteFrame,
  siteGeneration,
  type SiteInstallation,
} from "@scenurgy/settlement-pack/specialists";
import type { EventBatch, Proposal, WorldHead, WorldJournal } from "@scenurgy/world";
import { deploymentHost } from "../../installed";
import { roadGraphCatalog } from "../../site/native-road-graph.edition";
import { siteForLock } from "../../site-installation";
import { nativeCurve } from "../curve-connector/contract";
import { readIndexedRoadSite } from "../grade-replay";
import { nativePortal } from "../retained-portals/contract";
import { isCurrent } from "../retained-portals/custody";
import {
  graphRoleOwner,
  readRoadGraph,
  requestsRoadGraph,
  roadGraph,
  roadGraphDraft,
} from "./contract";
import { planRoadGraph } from "./plan";

type Review = NonNullable<Parameters<InstalledLayoutRegistry["handle"]>[3]>;
export const nativeRoadGraphSite = () => siteForLock(roadGraphCatalog);

/** @param journal - Closed ordinary Site. @param kit - Its exact opt-in edition.
 * @param snap - Snapshot before solve, F11 or cold read. @param base - Original command base.
 * @param ir - Admitted portable graph. @param intent - Original hash. @param signal - Attempt fence.
 * @param archive - Only an independently authenticated joint birth is an allowed cold addition.
 * @returns An entire candidate with pure stocks and a canonical replay witness, or no graph. */
async function prepare(
  journal: WorldJournal,
  kit: SiteInstallation,
  snap: GenerationSnapshot,
  base: WorldHead,
  ir: GenerationIR,
  intent: string,
  signal: AbortSignal,
  archive?: EventBatch,
) {
  const graph = readRoadGraph(ir);
  const { head, view } = snap;
  const current = () => isCurrent(journal, snap, signal);
  const [root, extra] = view.byType(siteRoot, undefined, 2);
  const terrain = root && view.asset(root.id);
  if (
    !graph ||
    !root ||
    extra ||
    root.status !== "live" ||
    !terrain ||
    terrain.frame !== siteFrame ||
    terrain.recipe.catalog !== head.catalog ||
    head.catalog !== roadGraphCatalog ||
    journal.birthBatch(terrain.owner)?.revision !== 1 ||
    (!archive ? head.revision !== 1 || !!head.parent : head.revision !== 2)
  )
    return;

  const draft = roadGraphDraft(base, ir.commandId, graph);
  const admission = await new GenerationGateway(kit.metadata, siteAuthority(base, kit)).admit(
    draft,
  );
  if (admission.kind !== "Admitted" || admission.hash !== intent || !current()) return;
  const source = await readIndexedRoadSite(journal, kit, current, signal, true, true);
  if (!source || !current() || source.plan.districts?.length) return;
  const baseOwners = [
    terrain.owner,
    ...source.plan.placed.map(({ id }) => parseDurableId("site:" + id, "")),
  ];
  const known = new Set(baseOwners);
  if (archive)
    for (const { id } of graph.roles) {
      const owner = graphRoleOwner(intent, id);
      if (journal.birthBatch(owner) !== archive || view.entity(owner)?.status !== "live") return;
      known.add(owner);
    }
  const observed = view.occupancy(terrain.frame, 100);
  if (
    observed.reservations.length ||
    observed.assets.length !== known.size ||
    observed.assets.some(({ owner }) => !known.has(owner))
  )
    return;

  const result = await planRoadGraph(graph, source, terrain, kit, head, intent, signal, current);
  if (result.kind !== "Ready") return result;
  if (!current()) return;
  const events: Proposal["events"][number][] = [];
  const bindings: Record<string, DurableId> = {};
  for (const { id } of graph.roles) {
    const row = result.values.get(id);
    const outputs = row?.kind === "elevated" ? row.deck.proposal : row?.proof.proposal;
    if (!outputs) return;
    bindings[id] = graphRoleOwner(intent, id);
    events.push(...outputs.events);
  }
  // Keep one exact graph source for cold replay, not one arbitrary serializer per provider.
  // The Site's asset, existing relations and geometry stay untouched.
  const data = { original: draft };
  events.push({
    kind: "Constraint.Append",
    constraint: {
      schemaVersion: 1,
      owner: terrain.owner,
      type: roadGraph.evidence,
      catalog: head.catalog,
      revision: 2,
      intent,
      data,
      digest: await canonicalHash(data),
    },
  });
  const proposal: Proposal = { bindings, events };
  return current()
    ? { kind: "Ready" as const, proposal, geometry: result.values, terrain, source, baseOwners }
    : undefined;
}

/** @param journal - The existing World writer. @param kit - Same valid edition.
 * @param base - Unrelated ordinary Site operations. @returns One joint publication boundary. */
function withGraph(
  journal: WorldJournal,
  kit: SiteInstallation,
  base: GenerationExecution,
): GenerationExecution {
  const deck = kit.metadata.packPin(nativePortal.namespace),
    curve = kit.metadata.packPin(nativeCurve.namespace);
  if (!deck || !curve || kit.metadata.lock !== roadGraphCatalog) throw Error("Unlinked graph");
  return {
    specialist: "site:composition",
    authorize(ticket, snapshot, delivery) {
      if (!requestsRoadGraph(ticket.ir)) return base.authorize(ticket, snapshot, delivery);
      const { head, view } = snapshot,
        graph = readRoadGraph(ticket.ir);
      const [root, extra] = view.byType(siteRoot, undefined, 2);
      if (
        !graph ||
        !root ||
        extra ||
        head.parent ||
        head.catalog !== roadGraphCatalog ||
        head.revision !== 1
      )
        return;
      return {
        world: head.world,
        timeline: head.timeline,
        continuity: ticket.ir.context.continuity,
        roles: graph.roles.map(({ id }) => id),
        genesisTypes: [nativePortal.type, nativeCurve.type],
        subjectGenesis: [],
        destroyIds: [],
        relationWrites: [],
        constraintWrites: [{ owner: root.id, type: roadGraph.evidence }],
        assetBindings: graph.roles.map(({ id, kind }) => ({
          owner: graphRoleOwner(ticket.intent.hash, id),
          frame: siteFrame,
          provider: kind === "elevated" ? nativePortal.provider : nativeCurve.provider,
          packageDigest: kind === "elevated" ? deck.digest : curve.digest,
        })),
      };
    },
    async solve(ctx) {
      if (!requestsRoadGraph(ctx.ticket.ir)) return base.solve(ctx);
      const proof = await prepare(
        journal,
        kit,
        ctx.snapshot,
        ctx.snapshot.head,
        ctx.ticket.ir,
        ctx.ticket.intent.hash,
        ctx.signal,
      );
      return proof?.kind === "Ready"
        ? { kind: "Candidate", proposal: proof.proposal }
        : (proof ?? { kind: "Unresolved", reason: "RejectedAssignment" });
    },
    async verify(candidate, ctx) {
      if (!requestsRoadGraph(ctx.ticket.ir)) return base.verify(candidate, ctx);
      if (candidate.before !== ctx.snapshot.view || candidate.resultingCatalog !== roadGraphCatalog)
        return false;
      const measured = await prepare(
        journal,
        kit,
        ctx.snapshot,
        ctx.snapshot.head,
        ctx.ticket.ir,
        ctx.ticket.intent.hash,
        ctx.signal,
      );
      if (measured?.kind !== "Ready") return measured ?? false;
      return (
        canonicalJson(candidate.proposal) === canonicalJson(measured.proposal) &&
        measured.baseOwners.every(
          (key) => candidate.before.asset(key) === candidate.after.asset(key),
        ) &&
        measured.proposal.events.every(
          (event) =>
            event.kind !== "Asset.Bind" ||
            canonicalJson(candidate.after.asset(event.binding.owner)) ===
              canonicalJson(event.binding),
        )
      );
    },
    committed(outcome, ctx) {
      if (!requestsRoadGraph(ctx.ticket.ir)) return base.committed?.(outcome, ctx);
    },
  };
}

/** @param kit - Exact opt-in deployment. @returns Ordinary Site layout with this graph contribution. */
function layout(kit: SiteInstallation): InstalledLayoutCapability {
  return {
    catalog: roadGraphCatalog,
    open: (journal, trace) =>
      siteGeneration(journal, undefined, {
        installation: kit,
        recordConstraints: true,
        ...trace,
        compose: (base) => withGraph(journal, kit, base),
        requireGenerationReview: ({ ir }) => requestsRoadGraph(ir),
        finalizeUnpublishedReview: ({ ir }) => requestsRoadGraph(ir),
      }),
  };
}

export const nativeRoadGraphGeneration = deploymentHost([
  () =>
    Promise.resolve({
      id: "reviewed-native-road-graph",
      requires: ["settlement"],
      async layouts() {
        return [layout(await nativeRoadGraphSite())];
      },
    }),
]);

/** @param journal - The exact ordinary Site. @param command - Portable graph spec.
 * @param signal - Caller lifetime. @returns Complete scoped review, or no write. */
export async function reviewRoadGraph(
  journal: WorldJournal,
  command: string,
  signal: AbortSignal,
): Promise<Review | undefined> {
  const snap = journal.snapshot();
  if (snap.head.catalog !== roadGraphCatalog || snap.head.parent || snap.head.revision !== 1)
    return undefined;
  const kit = await nativeRoadGraphSite();
  const admitted = await new GenerationGateway(kit.metadata, siteAuthority(snap.head, kit)).admit(
    command,
  );
  if (admitted.kind !== "Admitted" || !requestsRoadGraph(admitted.ir)) return undefined;
  const proof = await prepare(journal, kit, snap, snap.head, admitted.ir, admitted.hash, signal);
  return proof?.kind === "Ready" && isCurrent(journal, snap, signal)
    ? { ...snap, hash: admitted.hash }
    : undefined;
}

/** @param journal - Root save or read-only Continue under the exact opt-in pin.
 * @param signal - Current read lifetime. @returns Physically reverified complete prepared network. */
export async function restoreRoadGraph(journal: WorldJournal, signal: AbortSignal) {
  const snap = journal.snapshot(),
    { head, view } = snap;
  const born = journal.batchAtRevision(2);
  if (
    head.catalog !== roadGraphCatalog ||
    head.revision !== 2 ||
    !born ||
    born.catalog !== roadGraphCatalog ||
    born.world !== head.world ||
    born.priorRevision !== 1 ||
    (head.parent && head.parent.revision !== head.revision)
  )
    return;
  const witnesses = born.events.flatMap((e) =>
    e.kind === "Constraint.Append" && e.constraint.type === roadGraph.evidence
      ? [e.constraint]
      : [],
  );
  const [witness, other] = witnesses;
  const record =
    born.timeline === head.timeline
      ? journal.receipt(born.outcome.commandId)
      : journal.inheritedReceipt(born.timeline, born.outcome.commandId);
  if (
    !witness ||
    other ||
    witness.intent !== born.outcome.hash ||
    witness.digest !== (await canonicalHash(witness.data)) ||
    record?.kind !== "Committed" ||
    !record.admission ||
    record.firstSequence !== born.firstSequence ||
    record.cursor > head.commandCursor ||
    canonicalJson(record.outcome) !== canonicalJson(born.outcome) ||
    !isCurrent(journal, snap, signal)
  )
    return;

  const kit = await nativeRoadGraphSite();
  const base = { ...head, timeline: born.timeline, revision: 1 };
  const raw = await new GenerationGateway(kit.metadata, siteAuthority(base, kit)).admit(
    witness.data.original,
  );
  if (raw.kind !== "Admitted" || raw.hash !== born.outcome.hash) return;
  const checked = await prepare(journal, kit, snap, base, raw.ir, raw.hash, signal, born);
  return checked?.kind === "Ready" &&
    canonicalJson(checked.proposal.events) === canonicalJson(born.events) &&
    canonicalJson(checked.proposal.bindings) === canonicalJson(born.outcome.bindings) &&
    checked.proposal.events.every(
      (event) =>
        event.kind !== "Asset.Bind" ||
        canonicalJson(view.asset(event.binding.owner)) === canonicalJson(event.binding),
    )
    ? checked
    : undefined;
}
