import { canonicalJson, GenerationGateway, type DurableId } from "@scenurgy/contracts";
import type { GenerationExecution, GenerationSnapshot } from "@scenurgy/generation";
import { siteRoot } from "@scenurgy/settlement-pack";
import {
  siteAuthority,
  siteFrame,
  siteGeneration,
  type SiteInstallation,
} from "@scenurgy/settlement-pack/specialists";
import type { Proposal, WorldJournal } from "@scenurgy/world";
import { deploymentHost } from "../installed";
import { siteForLock } from "../site-installation";
import { nativeConnectCatalog } from "../site/native-connect.edition";
import { readIndexedRoadSite } from "./grade-replay";
import {
  nativeConnectDraft,
  nativeConnectorOwner,
  nativeConnectSitePack,
  normalizeNativeDemand,
  readNativeDemand,
  requestsNativeConnect,
  routeConnect,
} from "./native-connect-contract";
import { measureNativeConnection, type NativeConnectDemand } from "./native-connect-geometry";
import { bindNativeConnection } from "./native-connect-stock";

/** Exact v1 reader. New Standard or new native editions do not change it. */
export const nativeConnectSite = () => siteForLock(nativeConnectCatalog);

const still = (journal: WorldJournal, snap: GenerationSnapshot, signal: AbortSignal) =>
  !signal.aborted && journal.head() === snap.head && journal.read() === snap.view;
const unresolved = { kind: "Unresolved", reason: "RejectedAssignment" } as const;

async function preserveAndBuild(
  journal: WorldJournal,
  kit: SiteInstallation,
  before: GenerationSnapshot,
  intent: string,
  demand: NativeConnectDemand,
  signal: AbortSignal,
  replay?: DurableId,
) {
  const { head, view } = before;
  const current = () => still(journal, before, signal);
  const owner = nativeConnectorOwner(intent);
  if (
    !current() ||
    head.catalog !== kit.metadata.lock ||
    (head.parent && (!replay || head.parent.revision !== 2)) ||
    head.revision !== (replay ? 2 : 1) ||
    (replay && replay !== owner)
  )
    return;
  const pin = kit.metadata.packPin(routeConnect.namespace);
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
  const source = await readIndexedRoadSite(journal, kit, current, signal, true);
  if (!source || !current() || source.plan.districts?.length) return;
  const owners = new Set([terrain.owner, ...source.plan.placed.map(({ id }) => "site:" + id)]);
  if (replay) owners.add(replay);
  const observed = view.occupancy(terrain.frame, 100);
  if (
    observed.reservations.length ||
    observed.assets.length !== owners.size ||
    observed.assets.some((binding) => !owners.has(binding.owner))
  )
    return;

  const fixed = await measureNativeConnection(source, terrain, owner, demand, signal);
  if (!fixed || !current()) return;
  const result = await bindNativeConnection(head, intent, pin.digest, owner, fixed, {
    version: 1,
    source: terrain.owner,
    sourceRecipe: terrain.recipe.digest,
    demand,
    witness: fixed.fingerprint,
  });
  if (!current()) return;
  const proposal: Proposal = {
    bindings: { [routeConnect.role]: owner },
    events: [
      { kind: "Entity.Genesis", entity: { id: owner, types: [routeConnect.type] } },
      { kind: "Asset.Bind", binding: result.asset },
    ],
  };
  return { ...result, proposal, terrain, original: source.near, plan: source.plan };
}

/** Exact original wire semantics must be reconstructible for deterministic cold
 * replay. The transient admission hash is not accepted as an opaque recipe salt. */
async function replayableDemand(
  kit: SiteInstallation,
  siteHead: GenerationSnapshot["head"],
  commandId: DurableId,
  expectedHash: string,
  demand: NativeConnectDemand,
) {
  const canonical = nativeConnectDraft(siteHead, commandId, demand);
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
  const pin = kit.metadata.packPin(routeConnect.namespace);
  if (!pin) return site;
  return {
    specialist: "site:composition",
    authorize(ticket, snapshot, delivery) {
      if (!requestsNativeConnect(ticket.ir)) return site.authorize(ticket, snapshot, delivery);
      if (snapshot.head.parent || snapshot.head.revision !== 1 || !readNativeDemand(ticket.ir))
        return;
      return {
        world: snapshot.head.world,
        timeline: snapshot.head.timeline,
        continuity: ticket.ir.context.continuity,
        genesisTypes: [routeConnect.type],
        roles: [routeConnect.role],
        subjectGenesis: [],
        destroyIds: [],
        relationWrites: [],
        assetBindings: [
          {
            owner: nativeConnectorOwner(ticket.intent.hash),
            frame: siteFrame,
            provider: routeConnect.provider,
            packageDigest: pin.digest,
          },
        ],
      };
    },
    async solve(context) {
      if (!requestsNativeConnect(context.ticket.ir)) return site.solve(context);
      const demand = readNativeDemand(context.ticket.ir);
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
      if (!requestsNativeConnect(context.ticket.ir)) return site.verify(candidate, context);
      const demand = readNativeDemand(context.ticket.ir);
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
      return requestsNativeConnect(context.ticket.ir)
        ? undefined
        : site.committed?.(outcome, context);
    },
  };
}

/** Explicit ordinary deployment for newly authored opt-in worlds. Installing
 * it does not link a duplicate writer, change ordinary Standard's lock, or
 * read a historical transport receipt under new semantics. */
export const nativeConnectGeneration = deploymentHost([
  () =>
    Promise.resolve({
      id: "reviewed-native-route-deployment",
      requires: ["settlement"],
      async layouts() {
        const kit = await nativeConnectSite();
        return [
          {
            catalog: kit.metadata.lock,
            open: (journal, trace) =>
              siteGeneration(journal, undefined, {
                installation: kit,
                recordConstraints: true,
                ...trace,
                compose: (site) => specialize(journal, kit, site),
                finalizeUnpublishedReview: (ticket) => requestsNativeConnect(ticket.ir),
              }),
          },
        ];
      },
    }),
]);

/** Optional typed exact review. It proposes no mutation or claim, and can fail
 * before an approval. Send the reviewed command and snapshot through the normal
 * installed host; F11 measures again. */
export async function reviewNativeConnection(
  journal: WorldJournal,
  command: string,
  signal: AbortSignal,
) {
  const kit = await nativeConnectSite();
  const before = journal.snapshot();
  if (before.head.catalog !== kit.metadata.lock || before.head.revision !== 1) return;
  const admitted = await new GenerationGateway(kit.metadata, siteAuthority(before.head, kit)).admit(
    command,
  );
  if (admitted.kind !== "Admitted" || !still(journal, before, signal)) return;
  const demand = readNativeDemand(admitted.ir);
  if (
    !demand ||
    !(await replayableDemand(kit, before.head, admitted.ir.commandId, admitted.hash, demand))
  )
    return;
  const proof = await preserveAndBuild(journal, kit, before, admitted.hash, demand, signal);
  if (!proof || !still(journal, before, signal)) return;
  return Object.freeze({ command, ...before, hash: admitted.hash });
}

/** Recreate the exact single committed append on a cold root, with no writer
 * handle and no old provider callback. Later/foreign appends are unsupported. */
export async function restoreNativeConnection(
  journal: WorldJournal,
  owner: DurableId,
  signal: AbortSignal,
) {
  const before = journal.snapshot(),
    kit = await nativeConnectSite();
  const stored = before.view.asset(owner),
    birth = journal.birthBatch(owner);
  if (
    !stored ||
    !birth ||
    before.view.entity(owner)?.status !== "live" ||
    birth.revision !== before.head.revision ||
    birth.catalog !== nativeConnectCatalog ||
    birth.world !== before.head.world ||
    birth.timeline !== (before.head.parent?.timeline ?? before.head.timeline) ||
    birth.priorRevision !== 1 ||
    birth.outcome.bindings[routeConnect.role] !== owner ||
    stored.recipe.provider !== routeConnect.provider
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
  const data = row.demand as Record<string, unknown>,
    stations = data.stations;
  if (
    !Array.isArray(stations) ||
    stations.length !== 2 ||
    stations.some((s) => !Array.isArray(s) || s.length !== 2)
  )
    return;
  const demand = normalizeNativeDemand([
    ...(stations as readonly unknown[][]).flat(),
    data.widthMm,
    data.headroomMm,
    data.gradePermille,
  ]);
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
